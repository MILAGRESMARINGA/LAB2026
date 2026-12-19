CREATE TABLE lab_cpf_private.email_ownership (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 fingerprint bytea NOT NULL UNIQUE
);
ALTER TABLE lab_cpf_private.email_ownership ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lab_cpf_private.email_ownership FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION lab_cpf_private.sync_email_ownership()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.email IS NULL OR NEW.deleted_at IS NOT NULL THEN
  DELETE FROM lab_cpf_private.email_ownership WHERE user_id=NEW.id;
 ELSE
  INSERT INTO lab_cpf_private.email_ownership(user_id,fingerprint)
  VALUES(NEW.id,lab_cpf_private.fingerprint('account-email',lower(NEW.email)))
  ON CONFLICT (user_id) DO UPDATE SET fingerprint=excluded.fingerprint;
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION lab_cpf_private.sync_email_ownership() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER lab_sync_email_ownership AFTER INSERT OR UPDATE OF email,deleted_at ON auth.users
 FOR EACH ROW EXECUTE FUNCTION lab_cpf_private.sync_email_ownership();
INSERT INTO lab_cpf_private.email_ownership(user_id,fingerprint)
 SELECT id,lab_cpf_private.fingerprint('account-email',lower(email)) FROM auth.users
 WHERE email IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE lab_cpf_private.contact_challenges
 ADD COLUMN purpose text NOT NULL DEFAULT 'signup' CHECK (purpose IN ('signup','recovery')),
 ADD COLUMN recovery_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
 ADD CONSTRAINT contact_challenges_purpose_shape_check CHECK (
  (purpose='signup' AND recovery_user_id IS NULL) OR
  (purpose='recovery' AND recovery_user_id IS NOT NULL AND registration_token IS NULL)
 );

CREATE TABLE lab_cpf_private.access_ip_limits (
 scope text NOT NULL,
 ip_fingerprint bytea NOT NULL,
 window_end timestamptz NOT NULL,
 attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 5),
 PRIMARY KEY (scope,ip_fingerprint)
);
CREATE INDEX lab_access_ip_limits_expiration ON lab_cpf_private.access_ip_limits(window_end);
ALTER TABLE lab_cpf_private.access_ip_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lab_cpf_private.access_ip_limits FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.lab_access_consume_ip(p_scope text,p_source inet)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_time timestamptz:=clock_timestamp();
 v_attempts integer;
BEGIN
 IF p_scope IS NULL OR p_scope NOT IN ('cpf_lookup','send_code','login','email_hint') THEN
  RETURN false;
 END IF;
 DELETE FROM lab_cpf_private.access_ip_limits WHERE window_end<v_time-interval '1 day';
 INSERT INTO lab_cpf_private.access_ip_limits AS b(scope,ip_fingerprint,window_end,attempts)
 VALUES(p_scope,lab_cpf_private.fingerprint('access-ip',coalesce(host(p_source),'unknown')),v_time+interval '10 minutes',1)
 ON CONFLICT (scope,ip_fingerprint) DO UPDATE
 SET window_end=CASE WHEN b.window_end<=v_time THEN excluded.window_end ELSE b.window_end END,
     attempts=CASE WHEN b.window_end<=v_time THEN 1 ELSE b.attempts+1 END
 WHERE b.window_end<=v_time OR b.attempts<5
 RETURNING attempts INTO v_attempts;
 RETURN v_attempts IS NOT NULL;
END;
$$;

CREATE FUNCTION public.lab_access_cpf_exists(p_cpf text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT FROM lab_cpf_private.identities
  WHERE fingerprint=lab_cpf_private.fingerprint('cpf',p_cpf))
$$;

CREATE FUNCTION lab_cpf_private.signup_conflict(p_cpf bytea,p_email text)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE
  WHEN EXISTS (SELECT FROM lab_cpf_private.identities WHERE fingerprint=p_cpf) THEN 'existing_cpf'
  WHEN EXISTS (SELECT FROM lab_cpf_private.email_ownership
   WHERE fingerprint=lab_cpf_private.fingerprint('account-email',p_email)) THEN 'existing_email'
 END
$$;

CREATE FUNCTION lab_cpf_private.open_code(
 p_purpose text,p_cpf bytea,p_email text,p_code text,p_recovery_user_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
 v_id uuid:=gen_random_uuid();
 v_now timestamptz:=clock_timestamp();
BEGIN
 PERFORM lab_cpf_private.lock_identity(lab_cpf_private.fingerprint('contact-email',p_email));
 v_now:=clock_timestamp();
 IF EXISTS (
  SELECT FROM lab_cpf_private.contact_challenges WHERE email=p_email AND purpose=p_purpose
   AND valid_until>v_now AND code_fingerprint IS NOT NULL AND attempts<3
 ) OR (
  SELECT count(*) FROM lab_cpf_private.contact_challenges
  WHERE email=p_email AND requested_at>v_now-interval '10 minutes'
 )>=5 THEN RETURN NULL; END IF;
 DELETE FROM lab_cpf_private.contact_challenges WHERE requested_at<v_now-interval '30 minutes';
 INSERT INTO lab_cpf_private.contact_challenges(
  id,cpf_fingerprint,email,code_fingerprint,requested_at,valid_until,purpose,recovery_user_id
 )
 VALUES(v_id,p_cpf,p_email,lab_cpf_private.fingerprint('contact-code',v_id::text || ':' || p_code),
        v_now,v_now+interval '60 seconds',p_purpose,p_recovery_user_id);
 RETURN v_id;
END;
$$;

CREATE FUNCTION public.lab_access_open_signup(p_cpf text,p_email text,p_code text,p_source inet)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_cpf bytea:=lab_cpf_private.fingerprint('cpf',p_cpf);
 v_email text:=lower(p_email);
 v_conflict text;
 v_challenge uuid;
BEGIN
 IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' OR p_email IS NULL OR length(p_email)>254 OR
    p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
    p_code IS NULL OR p_code !~ '^[0-9]{8}$'
 THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 IF NOT public.lab_cpf_consume_attempt('prepare_registration',p_cpf,p_source) THEN
  RETURN jsonb_build_object('outcome','limited');
 END IF;
 PERFORM lab_cpf_private.lock_identity(v_cpf);
 v_conflict:=lab_cpf_private.signup_conflict(v_cpf,v_email);
 IF v_conflict IS NOT NULL THEN RETURN jsonb_build_object('outcome',v_conflict); END IF;
 v_challenge:=lab_cpf_private.open_code('signup',v_cpf,v_email,p_code);
 IF v_challenge IS NULL THEN RETURN jsonb_build_object('outcome','limited'); END IF;
 RETURN jsonb_build_object('outcome','started','challenge',v_challenge);
END;
$$;

-- Installed clients still use this service-side signature during rollout.
CREATE OR REPLACE FUNCTION public.lab_access_start_contact(p_cpf text,p_email text,p_code text,p_source inet)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN public.lab_access_consume_ip('send_code',p_source)
  THEN (public.lab_access_open_signup(p_cpf,p_email,p_code,p_source)->>'challenge')::uuid END
$$;

CREATE FUNCTION public.lab_access_open_recovery(p_cpf text,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_cpf bytea:=lab_cpf_private.fingerprint('cpf',p_cpf);
 v_user record;
 v_challenge uuid;
BEGIN
 IF p_code IS NULL OR p_code !~ '^[0-9]{8}$' THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 SELECT u.id,lower(u.email) AS email INTO v_user FROM auth.users u
 JOIN lab_cpf_private.identities i ON i.user_id=u.id
 WHERE i.fingerprint=v_cpf AND u.email IS NOT NULL AND u.deleted_at IS NULL
  AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp());
 IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
 v_challenge:=lab_cpf_private.open_code('recovery',v_cpf,v_user.email,p_code,v_user.id);
 IF v_challenge IS NULL THEN RETURN jsonb_build_object('outcome','limited'); END IF;
 RETURN jsonb_build_object('outcome','started','challenge',v_challenge,'email',v_user.email);
END;
$$;

CREATE FUNCTION public.lab_access_email_hint(p_cpf text,p_phone text)
RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT u.email FROM auth.users u JOIN lab_cpf_private.identities i ON i.user_id=u.id
 WHERE i.fingerprint=lab_cpf_private.fingerprint('cpf',p_cpf)
  AND i.phone_fingerprint=lab_cpf_private.fingerprint('phone',p_phone)
  AND u.email IS NOT NULL AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
  AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
$$;

CREATE FUNCTION public.lab_access_check_code(p_purpose text,p_challenge uuid,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_row lab_cpf_private.contact_challenges%ROWTYPE;
 v_token uuid;
 v_conflict text;
BEGIN
 SELECT * INTO v_row FROM lab_cpf_private.contact_challenges
  WHERE id=p_challenge AND purpose=p_purpose FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('outcome','expired'); END IF;
 IF v_row.attempts>=3 THEN RETURN jsonb_build_object('outcome','exhausted'); END IF;
 IF v_row.code_fingerprint IS NULL OR v_row.valid_until<=clock_timestamp() THEN
  RETURN jsonb_build_object('outcome','expired');
 END IF;
 IF v_row.code_fingerprint IS DISTINCT FROM
    lab_cpf_private.fingerprint('contact-code',p_challenge::text || ':' || coalesce(p_code,'')) THEN
  UPDATE lab_cpf_private.contact_challenges SET attempts=attempts+1,
   code_fingerprint=CASE WHEN attempts+1>=3 THEN NULL ELSE code_fingerprint END WHERE id=p_challenge;
  IF v_row.attempts+1>=3 THEN RETURN jsonb_build_object('outcome','exhausted'); END IF;
  RETURN jsonb_build_object('outcome','invalid');
 END IF;

 UPDATE lab_cpf_private.contact_challenges SET code_fingerprint=NULL,verified_at=clock_timestamp() WHERE id=p_challenge;
 IF p_purpose='recovery' THEN
  IF EXISTS (
   SELECT FROM auth.users u JOIN lab_cpf_private.identities i ON i.user_id=u.id
   WHERE u.id=v_row.recovery_user_id AND lower(u.email)=v_row.email AND i.fingerprint=v_row.cpf_fingerprint
    AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
    AND (u.banned_until IS NULL OR u.banned_until<=clock_timestamp())
  ) THEN RETURN jsonb_build_object('outcome','recovery','email',v_row.email,'userId',v_row.recovery_user_id); END IF;
  RETURN jsonb_build_object('outcome','expired');
 END IF;
 v_conflict:=lab_cpf_private.signup_conflict(v_row.cpf_fingerprint,v_row.email);
 IF v_conflict IS NOT NULL THEN RETURN jsonb_build_object('outcome',v_conflict); END IF;
 v_token:=gen_random_uuid();
 UPDATE lab_cpf_private.contact_challenges SET registration_token=v_token WHERE id=p_challenge;
 RETURN jsonb_build_object('outcome','registration','registrationToken',v_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.lab_access_verify_contact(p_challenge uuid,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_result jsonb:=public.lab_access_check_code('signup',p_challenge,p_code);
BEGIN
 IF v_result->>'outcome'='registration' THEN RETURN v_result; END IF;
 IF v_result->>'outcome'='existing_email' THEN RETURN jsonb_build_object('outcome','existing'); END IF;
 RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.lab_access_prepare_verified_signup(p_registration uuid,p_cpf text,p_email text,p_phone text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_row lab_cpf_private.contact_challenges%ROWTYPE;
 v_token uuid;
BEGIN
 SELECT * INTO v_row FROM lab_cpf_private.contact_challenges
  WHERE registration_token=p_registration AND purpose='signup' FOR UPDATE;
 IF NOT FOUND OR v_row.verified_at IS NULL OR v_row.verified_at+interval '15 minutes'<=clock_timestamp() OR
    v_row.email IS DISTINCT FROM lower(p_email) OR
    v_row.cpf_fingerprint IS DISTINCT FROM lab_cpf_private.fingerprint('cpf',p_cpf) OR
    lab_cpf_private.signup_conflict(v_row.cpf_fingerprint,v_row.email) IS NOT NULL
 THEN RETURN NULL; END IF;
 v_token:=public.lab_cpf_prepare_signup(p_cpf,p_email,p_phone);
 IF v_token IS NOT NULL THEN
  UPDATE lab_cpf_private.contact_challenges SET registration_token=NULL WHERE id=v_row.id;
 END IF;
 RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION lab_cpf_private.signup_conflict(bytea,text),
 lab_cpf_private.open_code(text,bytea,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lab_access_consume_ip(text,inet),public.lab_access_cpf_exists(text),
 public.lab_access_open_signup(text,text,text,inet),public.lab_access_open_recovery(text,text),
 public.lab_access_email_hint(text,text),public.lab_access_check_code(text,uuid,text)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_access_consume_ip(text,inet),public.lab_access_cpf_exists(text),
 public.lab_access_open_signup(text,text,text,inet),public.lab_access_open_recovery(text,text),
 public.lab_access_email_hint(text,text),public.lab_access_check_code(text,uuid,text)
 TO service_role;
