-- Requests are visible only through the scoped Support/Admin and Auth Edge Function.
CREATE TABLE lab_support.email_change_keys (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 secret text NOT NULL CHECK (length(secret)=64)
);
INSERT INTO lab_support.email_change_keys(secret) VALUES (encode(extensions.gen_random_bytes(32),'hex'));

CREATE TABLE lab_support.email_change_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('self','support')),
 status text NOT NULL CHECK (status IN ('aguardando_codigo','pendente_troca_email','autorizada','concluida','expirada')),
 old_email text NOT NULL,
 new_email text NOT NULL,
 requested_ip inet,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 submitted_name text,
 submitted_data bytea,
 cpf_last_two text,
 mobile_last_four text,
 code_hash bytea,
 expires_at timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 authorized_until timestamptz,
 completed_at timestamptz
);
CREATE INDEX email_change_reader ON lab_support.email_change_requests(user_id,requested_at DESC);
CREATE INDEX email_change_queue ON lab_support.email_change_requests(status,requested_at);
CREATE UNIQUE INDEX email_change_one_authorized ON lab_support.email_change_requests(user_id) WHERE status='autorizada';

CREATE TABLE lab_support.email_change_audit (
 request_id uuid PRIMARY KEY,
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 kind text NOT NULL,
 old_fingerprint bytea NOT NULL,
 new_fingerprint bytea NOT NULL,
 revoked_sessions integer NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE lab_support.email_change_mail (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL REFERENCES lab_support.email_change_requests(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('security_alert','password_reset')),
 recipient text NOT NULL,
 encrypted_link bytea,
 lease uuid,
 lease_until timestamptz,
 sent_at timestamptz,
 UNIQUE(request_id,kind)
);
ALTER TABLE lab_support.email_change_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_support.email_change_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_support.email_change_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_support.email_change_mail ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON lab_support.email_change_keys,lab_support.email_change_requests,lab_support.email_change_audit,lab_support.email_change_mail
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION lab_support.email_change_staff(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM auth.users u WHERE u.id=p_user AND u.deleted_at IS NULL
  AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=statement_timestamp())
  AND u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb)
$$;

CREATE FUNCTION lab_support.email_change_valid_address(p_email text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT coalesce(length(p_email)<=254 AND length(split_part(p_email,'@',1))<=64
  AND p_email=lower(p_email)
  AND p_email ~ '^[a-z0-9!#$%&''*+/=?^_{}|~-]+(\.[a-z0-9!#$%&''*+/=?^_{}|~-]+)*@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9]([a-z0-9-]{0,57}[a-z0-9])?)$',false)
$$;
CREATE FUNCTION lab_support.email_change_occupied(p_email text,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM lab_cpf_private.email_ownership WHERE user_id<>p_user
  AND fingerprint=lab_cpf_private.fingerprint('account-email',p_email))
$$;

-- Independent scopes on the same rate-limit store used by LABGAME access.
CREATE FUNCTION public.lab_email_change_limit(p_scope text,p_source inet)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 t timestamptz:=clock_timestamp();
 n integer;
BEGIN
 IF p_scope NOT IN ('email_change','email_change_lost','email_change_review') OR p_scope IS NULL THEN RETURN false; END IF;
 INSERT INTO lab_cpf_private.access_ip_limits AS b(scope,ip_fingerprint,window_end,attempts)
 VALUES(p_scope,lab_cpf_private.fingerprint('access-ip',coalesce(host(p_source),'unknown')),t+interval '10 minutes',1)
 ON CONFLICT (scope,ip_fingerprint) DO UPDATE
 SET window_end=CASE WHEN b.window_end<=t THEN excluded.window_end ELSE b.window_end END,
     attempts=CASE WHEN b.window_end<=t THEN 1 ELSE b.attempts+1 END
 WHERE b.window_end<=t OR b.attempts<5
 RETURNING attempts INTO n;
 RETURN n IS NOT NULL;
END;
$$;

CREATE FUNCTION public.lab_email_change_start(p_user uuid,p_email text,p_code text,p_source inet)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 original text;
 request_id uuid:=gen_random_uuid();
 t timestamptz:=clock_timestamp();
BEGIN
 IF NOT lab_support.email_change_valid_address(p_email) OR p_code IS NULL OR p_code !~ '^[0-9]{6}$'
 THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 PERFORM lab_cpf_private.lock_identity(lab_cpf_private.fingerprint('email-change-user',p_user::text));
 t:=clock_timestamp();
 SELECT lower(u.email) INTO original FROM auth.users u WHERE u.id=p_user AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL;
 IF original IS NULL OR original=p_email THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 IF lab_support.email_change_occupied(p_email,p_user) THEN RETURN jsonb_build_object('outcome','occupied'); END IF;
 IF EXISTS(SELECT FROM lab_support.email_change_requests WHERE user_id=p_user AND
   ((status='aguardando_codigo' AND code_hash IS NOT NULL AND expires_at>t) OR (status='autorizada' AND authorized_until>t)))
 THEN RETURN jsonb_build_object('outcome','pending'); END IF;
 INSERT INTO lab_support.email_change_requests(id,user_id,kind,status,old_email,new_email,requested_ip,code_hash,expires_at)
 VALUES(request_id,p_user,'self','aguardando_codigo',original,p_email,p_source,
   lab_cpf_private.fingerprint('email-change-otp',request_id::text||':'||p_code),t+interval '60 seconds');
 RETURN jsonb_build_object('outcome','started','id',request_id);
END;
$$;

CREATE FUNCTION public.lab_email_change_lost(p_cpf text,p_mobile text,p_name text,p_email text,p_source inet)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 target uuid;
 original text;
 key text;
BEGIN
 IF NOT lab_support.email_change_valid_address(p_email) OR p_name IS NULL OR char_length(p_name) NOT BETWEEN 3 AND 120
 THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 SELECT u.id,lower(u.email) INTO target,original
 FROM lab_cpf_private.identities i JOIN auth.users u ON u.id=i.user_id
 WHERE i.fingerprint=lab_cpf_private.fingerprint('cpf',p_cpf)
  AND i.phone_fingerprint=lab_cpf_private.fingerprint('phone',p_mobile)
  AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL;
 IF target IS NULL OR original IS NULL OR original=p_email THEN RETURN jsonb_build_object('outcome','invalid'); END IF;
 IF lab_support.email_change_occupied(p_email,target) THEN RETURN jsonb_build_object('outcome','occupied'); END IF;
 PERFORM lab_cpf_private.lock_identity(lab_cpf_private.fingerprint('email-change-user',target::text));
 IF EXISTS(SELECT FROM lab_support.email_change_requests WHERE user_id=target AND new_email=p_email AND kind='support'
   AND (status='pendente_troca_email' OR (status='autorizada' AND authorized_until>clock_timestamp())))
 THEN RETURN jsonb_build_object('outcome','submitted'); END IF;
 SELECT secret INTO STRICT key FROM lab_support.email_change_keys WHERE singleton;
 INSERT INTO lab_support.email_change_requests(user_id,kind,status,old_email,new_email,requested_ip,
   submitted_name,submitted_data,cpf_last_two,mobile_last_four)
 VALUES(target,'support','pendente_troca_email',original,p_email,p_source,p_name,
  extensions.pgp_sym_encrypt(jsonb_build_object('cpf',p_cpf,'mobile',p_mobile,'name',p_name,'new_email',p_email)::text,key,'cipher-algo=aes256'),
  right(p_cpf,2),right(p_mobile,4));
 RETURN jsonb_build_object('outcome','submitted');
END;
$$;

CREATE FUNCTION public.lab_email_change_list(p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT lab_support.email_change_staff(p_actor) THEN RETURN NULL; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(q)) FROM (
  SELECT r.id,r.status,r.submitted_name,r.new_email,r.cpf_last_two,r.mobile_last_four,r.requested_at,
   p.full_name AS registered_name,
   EXISTS(SELECT FROM lab_support.email_change_mail m WHERE m.request_id=r.id AND m.sent_at IS NULL) AS waiting_mail
  FROM lab_support.email_change_requests r LEFT JOIN public.lab_member_profiles p ON p.user_id=r.user_id
  WHERE r.kind='support' AND (r.status IN ('pendente_troca_email','autorizada') OR
    (r.status='concluida' AND EXISTS(SELECT FROM lab_support.email_change_mail m WHERE m.request_id=r.id AND m.sent_at IS NULL)))
  ORDER BY r.requested_at,r.id LIMIT 40
 ) q),'[]'::jsonb);
END;
$$;

CREATE FUNCTION public.lab_email_change_authorize(p_id uuid,p_actor uuid,p_code text,p_reviewed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 r lab_support.email_change_requests%ROWTYPE;
 target uuid;
 t timestamptz:=clock_timestamp();
BEGIN
 SELECT user_id INTO target FROM lab_support.email_change_requests WHERE id=p_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
 PERFORM lab_cpf_private.lock_identity(lab_cpf_private.fingerprint('email-change-user',target::text));
 SELECT * INTO r FROM lab_support.email_change_requests WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('outcome','missing'); END IF;
 t:=clock_timestamp();
 IF r.kind='support' THEN
  IF NOT lab_support.email_change_staff(p_actor) OR p_reviewed IS DISTINCT FROM true OR p_actor=r.user_id
  THEN RETURN jsonb_build_object('outcome','forbidden'); END IF;
  IF r.status='concluida' THEN RETURN jsonb_build_object('outcome','completed'); END IF;
  IF r.status NOT IN ('pendente_troca_email','autorizada') THEN RETURN jsonb_build_object('outcome','expired'); END IF;
 ELSE
  IF p_actor IS DISTINCT FROM r.user_id THEN RETURN jsonb_build_object('outcome','missing'); END IF;
  IF r.status='concluida' THEN RETURN jsonb_build_object('outcome','completed'); END IF;
  IF r.attempts>=3 THEN RETURN jsonb_build_object('outcome','exhausted'); END IF;
  IF r.status<>'aguardando_codigo' OR r.expires_at<=t OR r.code_hash IS NULL THEN
   RETURN jsonb_build_object('outcome','expired');
  END IF;
  IF r.code_hash IS DISTINCT FROM lab_cpf_private.fingerprint('email-change-otp',p_id::text||':'||coalesce(p_code,'')) THEN
   UPDATE lab_support.email_change_requests SET attempts=attempts+1,
    code_hash=CASE WHEN attempts+1>=3 THEN NULL ELSE code_hash END WHERE id=p_id;
   RETURN jsonb_build_object('outcome',CASE WHEN r.attempts+1>=3 THEN 'exhausted' ELSE 'wrong' END);
  END IF;
 END IF;
 IF NOT EXISTS(SELECT FROM auth.users WHERE id=r.user_id AND deleted_at IS NULL AND lower(email)=r.old_email)
   OR lab_support.email_change_occupied(r.new_email,r.user_id)
 THEN RETURN jsonb_build_object('outcome','occupied'); END IF;
 UPDATE lab_support.email_change_requests SET status=CASE WHEN kind='support' THEN 'pendente_troca_email' ELSE 'expirada' END,
  authorized_until=NULL WHERE user_id=r.user_id AND id<>r.id AND status='autorizada' AND authorized_until<=t;
 IF EXISTS(SELECT FROM lab_support.email_change_requests WHERE user_id=r.user_id AND id<>r.id AND status='autorizada')
 THEN RETURN jsonb_build_object('outcome','pending'); END IF;
 UPDATE lab_support.email_change_requests SET status='autorizada',code_hash=NULL,
  approved_by=p_actor,authorized_until=t+interval '2 minutes' WHERE id=p_id;
 RETURN jsonb_build_object('outcome','authorized','user_id',r.user_id,'email',r.new_email,'kind',r.kind);
END;
$$;

CREATE FUNCTION public.lab_email_change_claim_mail(p_id uuid,p_actor uuid,p_kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 r lab_support.email_change_requests%ROWTYPE;
 job lab_support.email_change_mail%ROWTYPE;
 key text;
BEGIN
 SELECT * INTO r FROM lab_support.email_change_requests WHERE id=p_id AND status='concluida';
 IF NOT FOUND OR (r.kind='self' AND p_actor IS DISTINCT FROM r.user_id) OR
   (r.kind='support' AND NOT lab_support.email_change_staff(p_actor)) THEN
  RETURN jsonb_build_object('outcome','forbidden');
 END IF;
 UPDATE lab_support.email_change_mail SET lease=gen_random_uuid(),lease_until=clock_timestamp()+interval '30 seconds'
 WHERE request_id=p_id AND kind=p_kind AND sent_at IS NULL
  AND (lease_until IS NULL OR lease_until<=clock_timestamp()) RETURNING * INTO job;
 IF NOT FOUND THEN
  RETURN jsonb_build_object('outcome',CASE WHEN EXISTS(SELECT FROM lab_support.email_change_mail
   WHERE request_id=p_id AND kind=p_kind AND sent_at IS NULL) THEN 'busy' ELSE 'done' END);
 END IF;
 SELECT secret INTO STRICT key FROM lab_support.email_change_keys WHERE singleton;
 RETURN jsonb_build_object('outcome','claimed','id',job.id,'lease',job.lease,'email',job.recipient,'user_id',r.user_id,
  'link',CASE WHEN job.encrypted_link IS NOT NULL THEN extensions.pgp_sym_decrypt(job.encrypted_link,key) END);
END;
$$;

CREATE FUNCTION public.lab_email_change_save_link(p_id uuid,p_lease uuid,p_link text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE key text;
BEGIN
 SELECT secret INTO STRICT key FROM lab_support.email_change_keys WHERE singleton;
 UPDATE lab_support.email_change_mail SET encrypted_link=extensions.pgp_sym_encrypt(p_link,key,'cipher-algo=aes256')
 WHERE id=p_id AND lease=p_lease AND kind='password_reset' AND sent_at IS NULL AND encrypted_link IS NULL;
 RETURN FOUND;
END;
$$;
CREATE FUNCTION public.lab_email_change_finish_mail(p_id uuid,p_lease uuid,p_sent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE lab_support.email_change_mail SET sent_at=CASE WHEN p_sent THEN clock_timestamp() ELSE NULL END,
  encrypted_link=CASE WHEN p_sent THEN NULL ELSE encrypted_link END,lease=NULL,lease_until=NULL
 WHERE id=p_id AND lease=p_lease AND sent_at IS NULL;
 RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION lab_support.email_change_staff(uuid),lab_support.email_change_valid_address(text),
 lab_support.email_change_occupied(text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.lab_email_change_limit(text,inet),public.lab_email_change_start(uuid,text,text,inet),
 public.lab_email_change_lost(text,text,text,text,inet),public.lab_email_change_list(uuid),
 public.lab_email_change_authorize(uuid,uuid,text,boolean),public.lab_email_change_claim_mail(uuid,uuid,text),
 public.lab_email_change_save_link(uuid,uuid,text),public.lab_email_change_finish_mail(uuid,uuid,boolean)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lab_email_change_limit(text,inet),public.lab_email_change_start(uuid,text,text,inet),
 public.lab_email_change_lost(text,text,text,text,inet),public.lab_email_change_list(uuid),
 public.lab_email_change_authorize(uuid,uuid,text,boolean),public.lab_email_change_claim_mail(uuid,uuid,text),
 public.lab_email_change_save_link(uuid,uuid,text),public.lab_email_change_finish_mail(uuid,uuid,boolean) TO service_role;

CREATE FUNCTION public.lab_whatsapp_invite_limit(p_actor uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 t timestamptz:=clock_timestamp();
 n integer;
BEGIN
 IF p_actor IS NULL THEN RETURN false; END IF;
 INSERT INTO lab_cpf_private.access_ip_limits AS b(scope,ip_fingerprint,window_end,attempts)
 VALUES('whatsapp_invite',lab_cpf_private.fingerprint('whatsapp-invite-user',p_actor::text),t+interval '10 minutes',1)
 ON CONFLICT(scope,ip_fingerprint) DO UPDATE
 SET window_end=CASE WHEN b.window_end<=t THEN excluded.window_end ELSE b.window_end END,
     attempts=CASE WHEN b.window_end<=t THEN 1 ELSE b.attempts+1 END
 WHERE b.window_end<=t OR b.attempts<5 RETURNING attempts INTO n;
 RETURN n IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.lab_whatsapp_invite_limit(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lab_whatsapp_invite_limit(uuid) TO service_role;
