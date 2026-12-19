CREATE OR REPLACE FUNCTION public.lab_access_verify_contact(p_challenge uuid,p_code text)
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
 -- Reply about the verified email only, irrespective of who owns the submitted CPF.
 IF EXISTS (
  SELECT FROM auth.users u WHERE lower(u.email)=v_row.email AND u.deleted_at IS NULL
 ) THEN RETURN jsonb_build_object('outcome','existing'); END IF;
 v_token:=gen_random_uuid();
 UPDATE lab_cpf_private.contact_challenges SET registration_token=v_token WHERE id=p_challenge;
 RETURN jsonb_build_object('outcome','registration','registrationToken',v_token);
END;
$$;

CREATE OR REPLACE FUNCTION public.lab_access_prepare_verified_signup(p_registration uuid,p_cpf text,p_email text,p_phone text)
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
 -- Also cover proofs issued before this change or before another signup finished.
 IF EXISTS (SELECT FROM auth.users u WHERE lower(u.email)=v_row.email AND u.deleted_at IS NULL) THEN
  RETURN NULL;
 END IF;
 v_token:=public.lab_cpf_prepare_signup(p_cpf,p_email,p_phone);
 IF v_token IS NOT NULL THEN
  UPDATE lab_cpf_private.contact_challenges SET registration_token=NULL WHERE id=v_row.id;
 END IF;
 RETURN v_token;
END;
$$;
