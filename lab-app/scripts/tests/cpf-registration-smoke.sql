BEGIN;
DO $$
DECLARE
 v_cpf constant text:='52998224725';
 v_existing_cpf constant text:='11144477735';
 v_user constant uuid:='c9100000-0000-4000-8000-000000000001';
 v_existing constant uuid:='c9100000-0000-4000-8000-000000000002';
 v_duplicate constant uuid:='c9100000-0000-4000-8000-000000000003';
 v_email constant text:='cpf-primary@example.test';
 v_second_email constant text:='cpf-duplicate@example.test';
 v_phone constant text:='+5544999999999';
 v_existing_phone constant text:='+5544999999998';
 v_claim uuid;
 v_old_claim uuid;
BEGIN
 IF has_function_privilege('anon','public.lab_cpf_lookup_email(text)','EXECUTE') OR
    has_function_privilege('authenticated','public.lab_access_link_user(uuid,text,text)','EXECUTE') OR
    has_schema_privilege('authenticated','lab_cpf_private','USAGE') THEN
  RAISE EXCEPTION 'CPF operations must stay private';
 END IF;

 BEGIN
  INSERT INTO auth.users(id,email) VALUES(v_duplicate,v_second_email);
  RAISE EXCEPTION 'Unconfirmed signup must require a CPF claim';
 EXCEPTION WHEN check_violation THEN NULL;
 END;

 v_claim:=public.lab_cpf_prepare_signup(v_cpf,v_email,v_phone);
 IF v_claim IS NULL OR public.lab_cpf_prepare_signup(v_cpf,v_email,v_phone) IS DISTINCT FROM v_claim THEN
  RAISE EXCEPTION 'A pending registration must allow a retry for the same email';
 END IF;
 IF public.lab_cpf_prepare_signup(v_cpf,v_second_email,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'A second email must not reserve the same CPF';
 END IF;

 -- Model a claim already issued by the previous version before the unique rule.
 INSERT INTO lab_cpf_private.signup_claims(email,fingerprint,phone,expires_at)
 VALUES(v_second_email,lab_cpf_private.fingerprint('cpf',v_cpf),v_phone,statement_timestamp()+interval '1 hour')
 RETURNING token INTO v_old_claim;
 INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES(v_user,v_email,jsonb_build_object('lab_cpf_signup_token',v_claim));

 IF public.lab_cpf_lookup_email(v_cpf) IS NOT NULL OR public.lab_access_email_hint(v_cpf,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'CPF password login must wait for email confirmation';
 END IF;
 BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data)
  VALUES(v_duplicate,v_second_email,jsonb_build_object('lab_cpf_signup_token',v_old_claim));
  RAISE EXCEPTION 'A duplicate CPF must abort Auth creation';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM auth.users WHERE id=v_duplicate) THEN
  RAISE EXCEPTION 'No duplicate Auth user may survive the rejected registration';
 END IF;
 IF public.lab_cpf_prepare_signup(v_cpf,v_second_email,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'A CPF assigned to an unconfirmed account must stay reserved';
 END IF;

 UPDATE auth.users SET email_confirmed_at=now() WHERE id=v_user;
 IF public.lab_cpf_lookup_email(v_cpf) IS DISTINCT FROM v_email OR
    public.lab_access_email_hint(v_cpf,v_phone) IS DISTINCT FROM v_email OR NOT EXISTS(
  SELECT 1 FROM public.lab_member_profiles WHERE user_id=v_user AND phone=v_phone
 ) THEN RAISE EXCEPTION 'Email and CPF must resolve to the same confirmed account'; END IF;

 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at) VALUES(v_duplicate,v_second_email,now());
  RAISE EXCEPTION 'A confirmed email alone must not bypass the CPF requirement';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 -- Use the normal Auth insert, then model an older account without a CPF
 -- link by removing only this fixture's signup data inside the rollback.
 v_claim:=public.lab_cpf_prepare_signup(v_existing_cpf,'cpf-legacy@example.test',v_existing_phone);
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 VALUES(v_existing,'cpf-legacy@example.test',now(),jsonb_build_object('lab_cpf_signup_token',v_claim));
 DELETE FROM lab_cpf_private.identities WHERE user_id=v_existing;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expected a CPF identity from fixture signup'; END IF;
 DELETE FROM public.lab_member_profiles WHERE user_id=v_existing;
 UPDATE auth.users SET raw_user_meta_data=raw_user_meta_data-'lab_cpf_signup_token' WHERE id=v_existing;
 IF public.lab_access_link_user(v_existing,v_cpf,v_existing_phone) THEN RAISE EXCEPTION 'Linking must not transfer a CPF'; END IF;
 IF public.lab_access_link_user(v_existing,v_existing_cpf,v_phone) THEN RAISE EXCEPTION 'Linking must not transfer a phone alias'; END IF;
 IF NOT public.lab_access_link_user(v_existing,v_existing_cpf,v_existing_phone) THEN RAISE EXCEPTION 'Existing account must accept its CPF'; END IF;
 IF NOT public.lab_access_link_user(v_existing,v_existing_cpf,v_existing_phone) THEN RAISE EXCEPTION 'Linking the same CPF must be idempotent'; END IF;
 PERFORM set_config('request.jwt.claim.sub',v_existing::text,true);
 IF NOT public.lab_access_is_linked() OR public.lab_cpf_lookup_email(v_existing_cpf) IS DISTINCT FROM 'cpf-legacy@example.test' THEN
  RAISE EXCEPTION 'Linking CPF must preserve the original account';
 END IF;
END;
$$;

DO $$
DECLARE
 v_known constant text:='52998224725';
 v_fresh constant text:='12345678909';
 v_email constant text:='cpf-primary@example.test';
 v_other_email constant text:='other-contact@example.test';
 v_fresh_email constant text:='fresh-contact@example.test';
 v_phone constant text:='+5544999999997';
 v_otp constant text:='82345678';
 v_ip constant inet:='198.51.100.1';
 v_id uuid;
 v_token uuid;
 v_claim uuid;
 v_result jsonb;
 v_attempt integer;
 v_scope text;
BEGIN
 IF to_regprocedure('public.lab_access_start_contact(text,text,text,inet)') IS NOT NULL OR
    to_regprocedure('public.lab_access_verify_contact(uuid,text)') IS NOT NULL OR
    to_regprocedure('public.lab_access_lookup_phone(text)') IS NOT NULL OR
    to_regprocedure('public.lab_cpf_linked(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'Superseded access RPCs must be removed';
 END IF;
 IF has_function_privilege('anon','public.lab_access_open_signup(text,text,text,inet)','EXECUTE') OR
    has_function_privilege('authenticated','public.lab_access_check_code(text,uuid,text)','EXECUTE') OR
    has_function_privilege('anon','public.lab_access_email_hint(text,text)','EXECUTE') OR
    has_function_privilege('anon','public.lab_access_prepare_verified_signup(uuid,text,text,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Contact verification must remain service-only';
 END IF;

 IF NOT public.lab_access_cpf_exists(v_known) OR public.lab_access_cpf_exists(v_fresh) THEN
  RAISE EXCEPTION 'CPF lookup must distinguish linked and available CPFs';
 END IF;
 IF public.lab_access_open_signup(v_known,v_other_email,v_otp,v_ip) IS DISTINCT FROM '{"outcome":"existing_cpf"}'::jsonb OR
    public.lab_access_open_signup(v_fresh,upper(v_email),v_otp,v_ip) IS DISTINCT FROM '{"outcome":"existing_email"}'::jsonb OR
    EXISTS (SELECT FROM lab_cpf_private.contact_challenges WHERE purpose='signup' AND email IN (v_other_email,v_email)) THEN
  RAISE EXCEPTION 'An occupied CPF or email must block challenge creation';
 END IF;

 FOREACH v_scope IN ARRAY ARRAY['cpf_lookup','send_code','login','email_hint'] LOOP
  FOR v_attempt IN 1..5 LOOP
   IF NOT public.lab_access_consume_ip(v_scope,v_ip) THEN
    RAISE EXCEPTION 'The first five operations per scope and IP must be allowed';
   END IF;
  END LOOP;
  IF public.lab_access_consume_ip(v_scope,v_ip) OR NOT public.lab_access_consume_ip(v_scope,'198.51.100.2') THEN
   RAISE EXCEPTION 'A sixth operation must block only the matching scope and IP';
  END IF;
 END LOOP;

 IF public.lab_access_email_hint(v_known,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'An unrelated phone cannot locate an account email';
 END IF;
 v_result:=public.lab_access_open_recovery(v_known,v_otp);
 IF v_result->>'outcome' IS DISTINCT FROM 'started' OR v_result->>'email' IS DISTINCT FROM v_email THEN
  RAISE EXCEPTION 'Recovery must use the confirmed email linked to the CPF';
 END IF;
 v_id:=(v_result->>'challenge')::uuid;
 IF public.lab_access_check_code('signup',v_id,v_otp) IS DISTINCT FROM '{"outcome":"expired"}'::jsonb THEN
  RAISE EXCEPTION 'A recovery code cannot be used for registration';
 END IF;
 FOR v_attempt IN 1..3 LOOP
  v_result:=public.lab_access_check_code('recovery',v_id,'00000000');
  IF v_result->>'outcome' IS DISTINCT FROM (CASE WHEN v_attempt<3 THEN 'invalid' ELSE 'exhausted' END) THEN
   RAISE EXCEPTION 'Three wrong codes must invalidate the challenge';
  END IF;
 END LOOP;
 IF public.lab_access_check_code('recovery',v_id,v_otp) IS DISTINCT FROM '{"outcome":"exhausted"}'::jsonb THEN
  RAISE EXCEPTION 'A spent recovery code cannot be used';
 END IF;

 v_result:=public.lab_access_open_signup(v_fresh,v_fresh_email,v_otp,v_ip);
 v_id:=(v_result->>'challenge')::uuid;
 IF v_result->>'outcome' IS DISTINCT FROM 'started' OR NOT EXISTS (
   SELECT FROM lab_cpf_private.contact_challenges
   WHERE id=v_id AND valid_until-requested_at=interval '60 seconds' AND code_fingerprint IS NOT NULL
 ) THEN RAISE EXCEPTION 'A registration code must expire after exactly 60 seconds'; END IF;
 IF public.lab_access_open_signup(v_fresh,v_fresh_email,v_otp,v_ip) IS DISTINCT FROM '{"outcome":"limited"}'::jsonb THEN
  RAISE EXCEPTION 'A live code must suppress another signup email';
 END IF;
 UPDATE lab_cpf_private.contact_challenges
 SET valid_until=clock_timestamp()-interval '1 second' WHERE id=v_id;
 IF public.lab_access_check_code('signup',v_id,v_otp) IS DISTINCT FROM '{"outcome":"expired"}'::jsonb THEN
  RAISE EXCEPTION 'Expired code must be rejected';
 END IF;
 v_id:=(public.lab_access_open_signup(v_fresh,v_fresh_email,v_otp,v_ip)->>'challenge')::uuid;
 v_result:=public.lab_access_check_code('signup',v_id,v_otp);
 v_token:=(v_result->>'registrationToken')::uuid;
 IF v_token IS NULL OR v_token=v_id OR v_result->>'outcome' IS DISTINCT FROM 'registration' OR
    public.lab_access_prepare_verified_signup(v_token,v_fresh,v_other_email,v_phone) IS NOT NULL OR
    public.lab_access_prepare_verified_signup(v_token,v_known,v_fresh_email,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'Verified registration token must be bound to the approved CPF and email';
 END IF;
 v_claim:=public.lab_access_prepare_verified_signup(v_token,v_fresh,v_fresh_email,v_phone);
 IF v_claim IS NULL OR public.lab_access_prepare_verified_signup(v_token,v_fresh,v_fresh_email,v_phone) IS NOT NULL THEN
  RAISE EXCEPTION 'Only one signup claim may be obtained for the verified contact';
 END IF;
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data)
 VALUES(gen_random_uuid(),v_fresh_email,now(),jsonb_build_object('lab_cpf_signup_token',v_claim));
 IF public.lab_cpf_lookup_email(v_fresh) IS DISTINCT FROM v_fresh_email THEN
  RAISE EXCEPTION 'Verified signup must bind the approved email to the account CPF';
 END IF;
END;
$$;
ROLLBACK;
