BEGIN;
DO $$
DECLARE
 reader constant uuid:='fa720000-0000-4000-8000-000000000001';
 reviewer constant uuid:='fa720000-0000-4000-8000-000000000002';
 base_email constant text:='reader-stage-b@example.test';
 new_email constant text:='after-stage-b@example.test';
 recovery_email constant text:='recovered-stage-b@example.test';
 staff_email constant text:='reviewer-stage-b@example.test';
 cpf constant text:='52998224725';
 mobile constant text:='+5544999999999';
 ticket uuid;
 response jsonb;
 guard smallint;
BEGIN
 IF NOT public.lab_email_change_ready() THEN RAISE EXCEPTION 'Enable the Auth write guard before accepting email changes'; END IF;
 IF has_function_privilege('anon','public.lab_email_change_lost(text,text,text,text,inet)','execute') OR
    has_function_privilege('authenticated','public.lab_email_change_authorize(uuid,uuid,text,boolean)','execute') OR
    has_table_privilege('authenticated','lab_support.email_change_requests','select')
 THEN RAISE EXCEPTION 'Email change writes and evidence must stay private'; END IF;
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
  (reader,base_email,now(),jsonb_build_object('lab_cpf_signup_token',public.lab_cpf_prepare_signup(cpf,base_email,mobile)));
 INSERT INTO auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) VALUES
  (reviewer,staff_email,now(),'{"labgame_orchestrator_admin":true}'::jsonb,
   jsonb_build_object('lab_cpf_signup_token',public.lab_cpf_prepare_signup('11144477735',staff_email,'+5544999999998')));
 BEGIN
  UPDATE auth.users SET email=new_email WHERE id=reader;
  RAISE EXCEPTION 'Direct provider write should require verified authorization';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  UPDATE auth.users SET email_change=new_email WHERE id=reader;
  RAISE EXCEPTION 'Direct provider must not create an alternate change challenge';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 FOR guard IN 1..5 LOOP
  IF NOT public.lab_email_change_limit('email_change','192.0.2.51') THEN RAISE EXCEPTION 'The first five operations must be allowed'; END IF;
 END LOOP;
 IF public.lab_email_change_limit('email_change','192.0.2.51') OR
    NOT public.lab_email_change_limit('email_change','192.0.2.52')
 THEN RAISE EXCEPTION 'IP limit must be isolated'; END IF;
 IF public.lab_email_change_start(reader,staff_email,'012345',NULL)->>'outcome'<>'occupied'
 THEN RAISE EXCEPTION 'Existing email must be blocked before a challenge'; END IF;
 ticket:=(public.lab_email_change_start(reader,new_email,'012345',NULL)->>'id')::uuid;
 FOR guard IN 1..3 LOOP
  response:=public.lab_email_change_authorize(ticket,reader,'222222',false);
  IF response->>'outcome' IS DISTINCT FROM (CASE WHEN guard=3 THEN 'exhausted' ELSE 'wrong' END)
  THEN RAISE EXCEPTION 'Expected invalidation on third error'; END IF;
 END LOOP;
 IF public.lab_email_change_authorize(ticket,reader,'012345',false)->>'outcome'<>'exhausted'
 THEN RAISE EXCEPTION 'Invalidated code cannot be accepted'; END IF;
 ticket:=(public.lab_email_change_start(reader,new_email,'012345',NULL)->>'id')::uuid;
 IF ticket IS NULL THEN RAISE EXCEPTION 'Allow a new code after invalidation'; END IF;
 UPDATE lab_support.email_change_requests SET expires_at=clock_timestamp()-interval '1 second' WHERE id=ticket;
 IF public.lab_email_change_authorize(ticket,reader,'012345',false)->>'outcome' IS DISTINCT FROM 'expired'
 THEN RAISE EXCEPTION 'Expired code cannot be accepted'; END IF;
 ticket:=(public.lab_email_change_start(reader,new_email,'012345',NULL)->>'id')::uuid;
 IF public.lab_email_change_authorize(ticket,reviewer,'012345',false)->>'outcome'<>'missing'
    OR public.lab_email_change_authorize(ticket,reader,'012345',false)->>'outcome'<>'authorized'
    OR public.lab_email_change_authorize(ticket,reader,'012345',false)->>'outcome'<>'expired'
 THEN RAISE EXCEPTION 'Email code must belong to its requester and be single use'; END IF;
 UPDATE auth.users SET email=new_email WHERE id=reader;
 IF public.lab_cpf_lookup_email(cpf) IS DISTINCT FROM new_email OR NOT EXISTS (
  SELECT FROM lab_support.email_change_mail WHERE request_id=ticket AND kind='security_alert' AND recipient=base_email
 ) OR NOT EXISTS(SELECT FROM lab_support.email_change_audit WHERE request_id=ticket AND actor_id=reader)
 THEN RAISE EXCEPTION 'Confirmed change must update login, audit and enqueue the old-address alert'; END IF;

 IF public.lab_email_change_lost(cpf,'+5544999999997','Leitora Teste',recovery_email,'192.0.2.51')->>'outcome'<>'invalid' OR
    public.lab_email_change_lost(cpf,mobile,'Leitora Teste',recovery_email,'192.0.2.51')->>'outcome'<>'submitted'
 THEN RAISE EXCEPTION 'Lost email must match both account identifiers'; END IF;
 SELECT id INTO STRICT ticket FROM lab_support.email_change_requests WHERE user_id=reader AND status='pendente_troca_email';
 IF public.lab_email_change_list(reader) IS NOT NULL OR jsonb_array_length(public.lab_email_change_list(reviewer))<>1 OR
    public.lab_email_change_authorize(ticket,reader,NULL,true)->>'outcome'<>'forbidden' OR
    public.lab_email_change_authorize(ticket,reviewer,NULL,false)->>'outcome'<>'forbidden' OR
    public.lab_cpf_lookup_email(cpf) IS DISTINCT FROM new_email
 THEN RAISE EXCEPTION 'Support requests must stay pending and private before review'; END IF;
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at) VALUES(gen_random_uuid(),reader,now(),now());
 IF public.lab_email_change_authorize(ticket,reviewer,NULL,true)->>'outcome'<>'authorized'
 THEN RAISE EXCEPTION 'Support reviewer should be able to approve'; END IF;
 UPDATE auth.users SET email=recovery_email WHERE id=reader;
 IF public.lab_cpf_lookup_email(cpf) IS DISTINCT FROM recovery_email OR
    EXISTS(SELECT FROM auth.sessions WHERE user_id=reader) OR NOT EXISTS (
     SELECT FROM lab_support.email_change_audit WHERE request_id=ticket AND actor_id=reviewer AND revoked_sessions=1
    ) OR NOT EXISTS(SELECT FROM lab_support.email_change_mail WHERE request_id=ticket AND kind='password_reset' AND recipient=recovery_email)
 THEN RAISE EXCEPTION 'Approval must revoke sessions and enqueue recovery for the new email'; END IF;
END;
$$;
ROLLBACK;
