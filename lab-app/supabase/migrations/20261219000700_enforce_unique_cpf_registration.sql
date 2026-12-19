-- Serialize reservations, account creation and linking for the same private fingerprint.
CREATE FUNCTION lab_cpf_private.lock_identity(p_fingerprint bytea)
RETURNS void LANGUAGE sql SET search_path='' AS $$
 SELECT pg_advisory_xact_lock(hashtextextended(encode(p_fingerprint,'hex'),0))
$$;
REVOKE ALL ON FUNCTION lab_cpf_private.lock_identity(bytea) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.lab_cpf_prepare_signup(p_cpf text,p_email text,p_phone text)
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
 IF EXISTS (SELECT 1 FROM lab_cpf_private.identities WHERE fingerprint=v_hash) OR EXISTS (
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

CREATE OR REPLACE FUNCTION lab_cpf_private.finish_signup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_token text:=new.raw_user_meta_data->>'lab_cpf_signup_token';
 v_claim lab_cpf_private.signup_claims%ROWTYPE;
BEGIN
 IF new.email IS NULL THEN RETURN new; END IF;
 IF TG_OP='INSERT' AND new.email_confirmed_at IS NOT NULL AND v_token IS NULL THEN
  -- Preserve trusted administrative provisioning. Public email signup must require confirmation in Auth.
  RETURN new;
 END IF;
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
  INSERT INTO lab_cpf_private.identities(user_id,fingerprint) VALUES(new.id,v_claim.fingerprint);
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
 -- Older pending signups can confirm email without taking a CPF owned by another account.
 INSERT INTO lab_cpf_private.identities(user_id,fingerprint) VALUES(new.id,v_claim.fingerprint) ON CONFLICT DO NOTHING;
 INSERT INTO public.lab_member_profiles(user_id,phone) VALUES(new.id,v_claim.phone)
 ON CONFLICT(user_id) DO UPDATE SET phone=excluded.phone WHERE lab_member_profiles.phone IS NULL;
 RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.lab_cpf_link_user(p_user_id uuid,p_cpf text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_hash bytea;
BEGIN
 IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' OR NOT EXISTS (
   SELECT FROM auth.users WHERE id=p_user_id AND email_confirmed_at IS NOT NULL AND deleted_at IS NULL
 ) THEN RETURN false; END IF;
 v_hash:=lab_cpf_private.fingerprint('cpf',p_cpf);
 PERFORM lab_cpf_private.lock_identity(v_hash);
 IF EXISTS(SELECT 1 FROM lab_cpf_private.signup_claims
           WHERE fingerprint=v_hash AND user_id IS NOT NULL AND user_id<>p_user_id AND expires_at>statement_timestamp())
 THEN RETURN false; END IF;
 INSERT INTO lab_cpf_private.identities(user_id,fingerprint) VALUES(p_user_id,v_hash) ON CONFLICT DO NOTHING;
 RETURN EXISTS(SELECT FROM lab_cpf_private.identities WHERE user_id=p_user_id AND fingerprint=v_hash);
END;
$$;
