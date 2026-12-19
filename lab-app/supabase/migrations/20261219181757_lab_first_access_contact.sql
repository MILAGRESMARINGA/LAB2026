CREATE TABLE lab_cpf_private.contact_challenges (
 id uuid PRIMARY KEY,
 cpf_fingerprint bytea NOT NULL,
 email text NOT NULL,
 code_fingerprint bytea,
 requested_at timestamptz NOT NULL,
 valid_until timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
 verified_at timestamptz,
 registration_token uuid UNIQUE
);
CREATE INDEX lab_contact_email_recent ON lab_cpf_private.contact_challenges(email,requested_at DESC);
CREATE INDEX lab_contact_requested_at ON lab_cpf_private.contact_challenges(requested_at);
ALTER TABLE lab_cpf_private.contact_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lab_cpf_private.contact_challenges FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.lab_access_start_contact(p_cpf text,p_email text,p_code text,p_source inet)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_id uuid:=gen_random_uuid();
 v_now timestamptz;
 v_cpf bytea;
BEGIN
 IF p_cpf IS NULL OR p_cpf !~ '^[0-9]{11}$' OR p_email IS NULL OR length(p_email)>254 OR
    p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
    p_code IS NULL OR p_code !~ '^[0-9]{8}$' THEN RETURN NULL; END IF;
 IF NOT public.lab_cpf_consume_attempt('prepare_registration',p_cpf,p_source) THEN RETURN NULL; END IF;

 p_email:=lower(p_email);
 v_cpf:=lab_cpf_private.fingerprint('cpf',p_cpf);
 PERFORM lab_cpf_private.lock_identity(lab_cpf_private.fingerprint('contact-email',p_email));
 v_now:=clock_timestamp();
 IF EXISTS (
  SELECT FROM lab_cpf_private.contact_challenges
  WHERE email=p_email AND requested_at>v_now-interval '60 seconds'
 ) OR (
  SELECT count(*) FROM lab_cpf_private.contact_challenges
  WHERE email=p_email AND requested_at>v_now-interval '10 minutes'
 )>=5 THEN RETURN NULL; END IF;

 DELETE FROM lab_cpf_private.contact_challenges WHERE requested_at<v_now-interval '30 minutes';
 INSERT INTO lab_cpf_private.contact_challenges(id,cpf_fingerprint,email,code_fingerprint,requested_at,valid_until)
 VALUES(v_id,v_cpf,p_email,lab_cpf_private.fingerprint('contact-code',v_id::text || ':' || p_code),v_now,v_now+interval '60 seconds');
 RETURN v_id;
END;
$$;

CREATE FUNCTION public.lab_access_verify_contact(p_challenge uuid,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_row lab_cpf_private.contact_challenges%ROWTYPE;
 v_token uuid;
BEGIN
 SELECT * INTO v_row FROM lab_cpf_private.contact_challenges WHERE id=p_challenge FOR UPDATE;
 IF NOT FOUND OR v_row.code_fingerprint IS NULL OR v_row.valid_until<=clock_timestamp() OR v_row.attempts>=5 THEN
  RETURN NULL;
 END IF;
 IF v_row.code_fingerprint IS DISTINCT FROM
    lab_cpf_private.fingerprint('contact-code',p_challenge::text || ':' || p_code) THEN
  UPDATE lab_cpf_private.contact_challenges SET attempts=attempts+1 WHERE id=p_challenge;
  RETURN NULL;
 END IF;

 UPDATE lab_cpf_private.contact_challenges SET code_fingerprint=NULL,verified_at=clock_timestamp() WHERE id=p_challenge;
 IF EXISTS (
  SELECT FROM lab_cpf_private.identities i JOIN auth.users u ON u.id=i.user_id
  WHERE i.fingerprint=v_row.cpf_fingerprint AND lower(u.email)=v_row.email AND u.deleted_at IS NULL
 ) THEN RETURN jsonb_build_object('outcome','existing'); END IF;
 v_token:=gen_random_uuid();
 UPDATE lab_cpf_private.contact_challenges SET registration_token=v_token WHERE id=p_challenge;
 RETURN jsonb_build_object('outcome','registration','registrationToken',v_token);
END;
$$;

CREATE FUNCTION public.lab_access_prepare_verified_signup(p_registration uuid,p_cpf text,p_email text,p_phone text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_row lab_cpf_private.contact_challenges%ROWTYPE;
 v_token uuid;
BEGIN
 SELECT * INTO v_row FROM lab_cpf_private.contact_challenges WHERE registration_token=p_registration FOR UPDATE;
 IF NOT FOUND OR v_row.verified_at IS NULL OR v_row.verified_at+interval '15 minutes'<=clock_timestamp() OR
    v_row.email IS DISTINCT FROM lower(p_email) OR
    v_row.cpf_fingerprint IS DISTINCT FROM lab_cpf_private.fingerprint('cpf',p_cpf)
 THEN RETURN NULL; END IF;
 v_token:=public.lab_cpf_prepare_signup(p_cpf,p_email,p_phone);
 IF v_token IS NOT NULL THEN
  UPDATE lab_cpf_private.contact_challenges SET registration_token=NULL WHERE id=v_row.id;
 END IF;
 RETURN v_token;
END;
$$;

REVOKE ALL ON FUNCTION public.lab_access_start_contact(text,text,text,inet),
 public.lab_access_verify_contact(uuid,text),public.lab_access_prepare_verified_signup(uuid,text,text,text)
 FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_access_start_contact(text,text,text,inet),
 public.lab_access_verify_contact(uuid,text),public.lab_access_prepare_verified_signup(uuid,text,text,text) TO service_role;
