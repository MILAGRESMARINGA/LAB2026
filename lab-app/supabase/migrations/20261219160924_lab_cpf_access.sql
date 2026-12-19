-- CPF is a sign-in identifier. Email confirmation and password validation stay in Auth.
-- Raw CPF is never stored. The random HMAC key and identity tables are outside the Data API.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA IF NOT EXISTS lab_cpf_private;
REVOKE ALL ON SCHEMA lab_cpf_private FROM PUBLIC, anon, authenticated;

CREATE TABLE lab_cpf_private.hmac_key (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 secret bytea NOT NULL CHECK (octet_length(secret) = 32)
);
INSERT INTO lab_cpf_private.hmac_key(secret) VALUES (extensions.gen_random_bytes(32));

CREATE TABLE lab_cpf_private.identities (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 fingerprint bytea NOT NULL UNIQUE,
 phone_fingerprint bytea UNIQUE
);
CREATE TABLE lab_cpf_private.signup_claims (
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text NOT NULL,
 fingerprint bytea NOT NULL,
 phone text NOT NULL,
 expires_at timestamptz NOT NULL,
 user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE INDEX lab_cpf_claims_expiration ON lab_cpf_private.signup_claims(expires_at);

CREATE TABLE lab_cpf_private.request_limits (
 window_at timestamptz NOT NULL,
 bucket bytea NOT NULL,
 attempts integer NOT NULL CHECK (attempts > 0),
 PRIMARY KEY(window_at,bucket)
);

ALTER TABLE lab_cpf_private.hmac_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_cpf_private.identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_cpf_private.signup_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_cpf_private.request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA lab_cpf_private FROM PUBLIC, anon, authenticated;

CREATE FUNCTION lab_cpf_private.fingerprint(p_namespace text,p_value text)
RETURNS bytea LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT extensions.hmac(convert_to(p_namespace || ':' || p_value,'UTF8'),secret,'sha256')
 FROM lab_cpf_private.hmac_key WHERE singleton
$$;

CREATE FUNCTION public.lab_cpf_consume_attempt(p_scope text,p_cpf text,p_source inet)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_now timestamptz:=statement_timestamp();
 v_window timestamptz:=date_bin(interval '10 minutes',v_now,'2000-01-01 00:00:00+00'::timestamptz);
 v_scope text:=p_scope || ':';
 v_count integer;
 v_bucket bytea;
 v_buckets bytea[];
 v_limits integer[]:=ARRAY[180,36,8];
BEGIN
 IF p_scope IS NULL OR p_scope NOT IN ('login','prepare_registration','link') OR
    p_cpf IS NULL OR
    (p_scope='login' AND (length(p_cpf)>260 OR p_cpf !~ '^(cpf|phone|email):.+$')) OR
    (p_scope<>'login' AND p_cpf !~ '^[0-9]{11}$')
 THEN RETURN false; END IF;
 DELETE FROM lab_cpf_private.request_limits WHERE window_at < v_window - interval '10 minutes';
 -- Fixed order gives consistent row locking. The global and CPF limits do not depend on
 -- the proxy IP header and remain effective if a request has no trustworthy source.
 v_buckets:=ARRAY[
  lab_cpf_private.fingerprint(v_scope || 'global','all'),
  lab_cpf_private.fingerprint(v_scope || 'source',coalesce(host(p_source),'unverified')),
  lab_cpf_private.fingerprint(v_scope || 'identifier',p_cpf)
 ];
 FOR i IN 1..3 LOOP
  v_bucket:=v_buckets[i];
  INSERT INTO lab_cpf_private.request_limits(window_at,bucket,attempts) VALUES(v_window,v_bucket,1)
  ON CONFLICT(window_at,bucket) DO UPDATE SET attempts=lab_cpf_private.request_limits.attempts+1
   WHERE lab_cpf_private.request_limits.attempts<v_limits[i]
  RETURNING attempts INTO v_count;
  IF v_count IS NULL THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END;
$$;

CREATE FUNCTION public.lab_cpf_lookup_email(p_cpf text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT u.email FROM lab_cpf_private.identities i JOIN auth.users u ON u.id=i.user_id
 WHERE p_cpf ~ '^[0-9]{11}$'
   AND i.fingerprint=lab_cpf_private.fingerprint('cpf',p_cpf)
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
$$;

CREATE FUNCTION public.lab_cpf_linked(p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(
   SELECT FROM lab_cpf_private.identities WHERE user_id=p_user_id
 )
$$;

-- Serialize reservations, account creation and linking for the same private fingerprint.
CREATE FUNCTION lab_cpf_private.lock_identity(p_fingerprint bytea)
RETURNS void LANGUAGE sql SET search_path='' AS $$
 SELECT pg_advisory_xact_lock(hashtextextended(encode(p_fingerprint,'hex'),0))
$$;
REVOKE ALL ON FUNCTION lab_cpf_private.lock_identity(bytea) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.lab_cpf_prepare_signup(p_cpf text,p_email text,p_phone text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_hash bytea;
 v_email text:=lower(p_email);
 v_token uuid;
BEGIN
 IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' OR p_email IS NULL OR length(p_email)>254 OR
    p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
    p_phone IS NULL OR p_phone !~ '^\+55[0-9]{10,11}$' THEN RETURN NULL; END IF;
 DELETE FROM lab_cpf_private.signup_claims WHERE expires_at<=statement_timestamp();
 v_hash:=lab_cpf_private.fingerprint('cpf',p_cpf);
 PERFORM lab_cpf_private.lock_identity(v_hash);
 IF EXISTS (
  SELECT 1 FROM lab_cpf_private.identities
  WHERE fingerprint=v_hash OR phone_fingerprint=lab_cpf_private.fingerprint('phone',p_phone)
 ) OR EXISTS (
  SELECT 1 FROM lab_cpf_private.signup_claims
  WHERE fingerprint=v_hash AND expires_at>statement_timestamp() AND (email<>v_email OR user_id IS NOT NULL)
 ) THEN RETURN NULL; END IF;

 SELECT token INTO v_token FROM lab_cpf_private.signup_claims
 WHERE fingerprint=v_hash AND email=v_email AND user_id IS NULL AND expires_at>statement_timestamp()
 ORDER BY expires_at DESC LIMIT 1;
 IF FOUND THEN
  UPDATE lab_cpf_private.signup_claims SET phone=p_phone WHERE token=v_token;
  RETURN v_token;
 END IF;
 INSERT INTO lab_cpf_private.signup_claims(email,fingerprint,phone,expires_at)
 VALUES(v_email,v_hash,p_phone,statement_timestamp()+interval '15 minutes') RETURNING token INTO v_token;
 RETURN v_token;
END;
$$;

CREATE FUNCTION lab_cpf_private.finish_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_token text:=new.raw_user_meta_data->>'lab_cpf_signup_token';
 v_claim lab_cpf_private.signup_claims%ROWTYPE;
BEGIN
 IF TG_OP='INSERT' AND (new.is_anonymous IS TRUE OR new.phone IS NOT NULL AND new.email IS NULL) THEN
  RAISE EXCEPTION 'CPF registration required' USING ERRCODE='23514';
 END IF;
 IF new.email IS NULL THEN RETURN new; END IF;
 IF v_token IS NULL OR v_token !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  IF TG_OP='INSERT' THEN RAISE EXCEPTION 'CPF registration required' USING ERRCODE='23514'; END IF;
  RETURN new;
 END IF;

 IF TG_OP='INSERT' THEN
  SELECT * INTO v_claim FROM lab_cpf_private.signup_claims
  WHERE token=v_token::uuid AND email=lower(new.email) AND user_id IS NULL AND expires_at>statement_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid CPF registration' USING ERRCODE='23514'; END IF;
  PERFORM lab_cpf_private.lock_identity(v_claim.fingerprint);
  UPDATE lab_cpf_private.signup_claims SET user_id=new.id,expires_at=statement_timestamp()+interval '3 days'
  WHERE token=v_claim.token AND user_id IS NULL AND expires_at>statement_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid CPF registration' USING ERRCODE='23514'; END IF;
  IF EXISTS (
   SELECT 1 FROM lab_cpf_private.signup_claims
   WHERE fingerprint=v_claim.fingerprint AND user_id IS NOT NULL AND user_id<>new.id AND expires_at>statement_timestamp()
  ) THEN RAISE EXCEPTION 'CPF registration already reserved' USING ERRCODE='23505'; END IF;
  -- The unique fingerprint constraint aborts Auth creation if another account owns it.
  INSERT INTO lab_cpf_private.identities(user_id,fingerprint,phone_fingerprint)
  VALUES(new.id,v_claim.fingerprint,lab_cpf_private.fingerprint('phone',v_claim.phone));
 ELSIF old.email_confirmed_at IS NOT NULL THEN
  RETURN new;
 END IF;

 IF new.email_confirmed_at IS NULL THEN RETURN new; END IF;
 SELECT * INTO v_claim FROM lab_cpf_private.signup_claims
 WHERE token=v_token::uuid AND email=lower(new.email) AND user_id=new.id AND expires_at>statement_timestamp();
 IF NOT FOUND THEN RETURN new; END IF;
 PERFORM lab_cpf_private.lock_identity(v_claim.fingerprint);
 DELETE FROM lab_cpf_private.signup_claims WHERE token=v_claim.token AND user_id=new.id RETURNING * INTO v_claim;
 IF NOT FOUND THEN RETURN new; END IF;
 -- Keep the identity already reserved for this account during creation.
 INSERT INTO lab_cpf_private.identities(user_id,fingerprint,phone_fingerprint)
 VALUES(new.id,v_claim.fingerprint,lab_cpf_private.fingerprint('phone',v_claim.phone)) ON CONFLICT DO NOTHING;
 INSERT INTO public.lab_member_profiles(user_id,phone) VALUES(new.id,v_claim.phone)
 ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone WHERE lab_member_profiles.phone IS NULL;
 RETURN new;
END;
$$;

REVOKE ALL ON FUNCTION lab_cpf_private.finish_signup() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER lab_cpf_finish_signup
 AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
 FOR EACH ROW EXECUTE FUNCTION lab_cpf_private.finish_signup();

CREATE FUNCTION public.lab_access_is_linked()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM lab_cpf_private.identities WHERE user_id=(SELECT auth.uid()))
$$;
REVOKE ALL ON FUNCTION public.lab_access_is_linked() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_access_is_linked() TO authenticated;

CREATE FUNCTION public.lab_access_consume_login(p_kind text,p_value text,p_source inet)
RETURNS boolean LANGUAGE sql SET search_path='' AS $$
 SELECT public.lab_cpf_consume_attempt('login',p_kind || ':' || p_value,p_source)
$$;

CREATE FUNCTION public.lab_access_lookup_phone(p_phone text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT u.email FROM lab_cpf_private.identities i JOIN auth.users u ON u.id=i.user_id
 WHERE p_phone ~ '^\+55[0-9]{10,11}$'
   AND i.phone_fingerprint=lab_cpf_private.fingerprint('phone',p_phone)
   AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
$$;

CREATE FUNCTION public.lab_access_link_user(p_user_id uuid,p_cpf text,p_phone text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_cpf bytea;
 v_phone bytea;
BEGIN
 IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' OR
    p_phone IS NULL OR p_phone !~ '^\+55[0-9]{10,11}$' OR NOT EXISTS (
   SELECT FROM auth.users WHERE id=p_user_id AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL
 ) THEN RETURN false; END IF;
 v_cpf:=lab_cpf_private.fingerprint('cpf',p_cpf);
 v_phone:=lab_cpf_private.fingerprint('phone',p_phone);
 PERFORM lab_cpf_private.lock_identity(v_cpf);
 IF EXISTS (
  SELECT FROM lab_cpf_private.signup_claims
  WHERE fingerprint=v_cpf AND user_id IS NOT NULL AND user_id<>p_user_id AND expires_at>statement_timestamp()
 ) THEN RETURN false; END IF;
 INSERT INTO lab_cpf_private.identities(user_id,fingerprint,phone_fingerprint)
 VALUES(p_user_id,v_cpf,v_phone) ON CONFLICT DO NOTHING;
 RETURN EXISTS (
  SELECT FROM lab_cpf_private.identities
  WHERE user_id=p_user_id AND fingerprint=v_cpf AND phone_fingerprint=v_phone
 );
END;
$$;

REVOKE ALL ON FUNCTION public.lab_cpf_consume_attempt(text,text,inet),public.lab_cpf_prepare_signup(text,text,text),
 public.lab_cpf_lookup_email(text),public.lab_cpf_linked(uuid),public.lab_access_consume_login(text,text,inet),
 public.lab_access_lookup_phone(text),public.lab_access_link_user(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_cpf_consume_attempt(text,text,inet),public.lab_cpf_prepare_signup(text,text,text),
 public.lab_cpf_lookup_email(text),public.lab_cpf_linked(uuid),public.lab_access_consume_login(text,text,inet),
 public.lab_access_lookup_phone(text),public.lab_access_link_user(uuid,text,text) TO service_role;
