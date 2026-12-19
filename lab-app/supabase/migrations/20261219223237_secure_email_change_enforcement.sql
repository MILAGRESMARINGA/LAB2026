-- A native Auth update is accepted only for the exact address authorized above.
-- The audit, notification queue and session revocation share Auth's transaction.
CREATE FUNCTION lab_support.enforce_email_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 r lab_support.email_change_requests%ROWTYPE;
 revoked integer:=0;
BEGIN
 IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
 IF NEW.email IS NOT DISTINCT FROM OLD.email THEN
  IF NEW.email_change IS DISTINCT FROM OLD.email_change AND coalesce(NEW.email_change,'')<>'' THEN
   RAISE EXCEPTION 'Use the approved LABGAME email change flow' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO r FROM lab_support.email_change_requests
 WHERE user_id=OLD.id AND old_email=lower(OLD.email) AND new_email=lower(NEW.email)
  AND status='autorizada' AND authorized_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND OR (r.kind='support' AND NOT lab_support.email_change_staff(r.approved_by)) THEN
  RAISE EXCEPTION 'Email change requires LABGAME authorization' USING ERRCODE='42501';
 END IF;
 IF r.kind='support' THEN
  DELETE FROM auth.sessions WHERE user_id=OLD.id;
  GET DIAGNOSTICS revoked=ROW_COUNT;
  DELETE FROM auth.refresh_tokens WHERE user_id::text=OLD.id::text;
 END IF;
 UPDATE lab_support.email_change_requests SET status='concluida',completed_at=clock_timestamp(),authorized_until=NULL
 WHERE id=r.id;
 INSERT INTO lab_support.email_change_audit(request_id,user_id,actor_id,kind,old_fingerprint,new_fingerprint,revoked_sessions)
 VALUES(r.id,r.user_id,r.approved_by,r.kind,lab_cpf_private.fingerprint('account-email',r.old_email),
  lab_cpf_private.fingerprint('account-email',r.new_email),revoked);
 INSERT INTO lab_support.email_change_mail(request_id,kind,recipient) VALUES(r.id,'security_alert',r.old_email);
 IF r.kind='support' THEN
  INSERT INTO lab_support.email_change_mail(request_id,kind,recipient) VALUES(r.id,'password_reset',r.new_email);
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER lab_enforce_email_change BEFORE UPDATE OF email,email_change ON auth.users
 FOR EACH ROW EXECUTE FUNCTION lab_support.enforce_email_change();

REVOKE ALL ON FUNCTION lab_support.enforce_email_change() FROM PUBLIC,anon,authenticated;

-- Enable the Edge Function only while the Auth write guard is active.
CREATE FUNCTION public.lab_email_change_ready()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM pg_catalog.pg_trigger
  WHERE tgrelid='auth.users'::regclass AND tgname='lab_enforce_email_change' AND tgenabled IN ('O','A'));
$$;
REVOKE ALL ON FUNCTION public.lab_email_change_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lab_email_change_ready() TO service_role;

