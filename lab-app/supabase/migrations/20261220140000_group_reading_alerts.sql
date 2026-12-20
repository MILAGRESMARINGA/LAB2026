alter table public.reading_groups
 add column church_label text check (church_label is null or
  (char_length(church_label) between 2 and 100 and church_label !~ '[@[:cntrl:]]'));

create table lab_cup.group_app_alerts (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.reading_groups(id) on delete cascade,
 sender_id uuid references auth.users(id) on delete set null,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 sent_day date not null,
 dismissed_at timestamptz,
 push_claimed_at timestamptz,
 push_sent_at timestamptz,
 unique(recipient_id,sent_day)
);
create index group_app_alerts_days on lab_cup.group_app_alerts(sent_day);
alter table lab_cup.group_app_alerts enable row level security;
revoke all on lab_cup.group_app_alerts from public,anon,authenticated;

create table lab_cup.group_push_devices (
 endpoint text primary key,
 reader_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null references auth.sessions(id) on delete cascade,
 p256dh text not null,
 auth_key text not null,
 updated_at timestamptz not null default now()
);
create index group_push_devices_reader on lab_cup.group_push_devices(reader_id,updated_at desc);
alter table lab_cup.group_push_devices enable row level security;
revoke all on lab_cup.group_push_devices from public,anon,authenticated;

-- A fixed Vault entry for Web Push. Only the public half is returned to a browser.
create function lab_cup.group_push_config()
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if to_regclass('vault.decrypted_secrets') is not null then
  execute 'select decrypted_secret::jsonb from vault.decrypted_secrets where name=$1'
   into result using 'labgame_group_push_vapid';
 end if;
 return result;
end
$$;
revoke all on function lab_cup.group_push_config() from public,anon,authenticated;

create function lab_cup.group_detail_roster(p_group uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with readers as materialized (
  select * from jsonb_to_recordset(lab_cup.group_reading_dashboard(p_group,true)->'members')
   as m(id uuid,name text,role text,read_today boolean,days integer)
 ), latest as (
  select distinct on (r.id) r.id as reader_id,v.id as run_id
  from readers r join public.lab_v2_runs v on v.user_id=r.id
  order by r.id,v.started_at desc,v.id desc
 ), today_readers as (
  select user_id from lab_cup.reading_trail_totals(array(select id from readers),lab_cup.today()) where days>0
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'role',r.role,'read_today',r.read_today or tr.user_id is not null,
  'days',r.days,'mine',r.id=auth.uid(),'lives',3-coalesce(w.used_lives,0),
  'xp',coalesce(s.total_xp,0)
   +greatest(0,10*(select count(*) from public.lab_v2_chapter_checks x where x.run_id=v.run_id)
     -(select coalesce(sum(x.late_penalty),0) from public.lab_v2_stages x where x.run_id=v.run_id))
   +(select coalesce(sum(x.awarded_xp),0) from public.lab_v2_study_rewards x where x.run_id=v.run_id)
   +(select coalesce(sum(x.awarded_xp),0) from public.lab_v2_video_rewards x where x.run_id=v.run_id)
   +(select coalesce(sum(x.bonus_xp),0) from public.lab_v2_cycle_awards x where x.run_id=v.run_id)
 ) order by case r.role when 'Líder' then 0 when 'Colíder' then 1 else 2 end,lower(r.name),r.id),'[]'::jsonb)
 from readers r left join latest v on v.reader_id=r.id left join today_readers tr on tr.user_id=r.id
 left join public.lab_game_stats s on s.user_id=r.id
 left join public.lab_v2_monthly_lives w on w.user_id=r.id and w.month_start=lab_cup.start_day('month')
$$;
revoke all on function lab_cup.group_detail_roster(uuid) from public,anon,authenticated;

create function lab_cup.group_mobile_action(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
 grp uuid:=(p_data->>'group')::uuid;
 recipient uuid:=(p_data->>'reader')::uuid;
 ticket uuid;
 session_key uuid;
 church_name text;
 result jsonb;
 phone text;
 endpoint_in text:=p_data->>'endpoint';
 today date:=lab_cup.today();
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 case p_action
 when 'groups_list' then
  select jsonb_build_object('groups',coalesce(jsonb_agg(item||jsonb_build_object(
   'kind',coalesce(g.group_kind,case when item->>'church' is null then 'independent' else 'church' end),
   'church',coalesce(item->>'church',g.church_label),
   'formed',r.members>=3,'member_count',r.members,'official',coalesce((stats.report->>'official')::boolean,false),
   'week',case when (item->>'can_invite')::boolean then stats.report->'week' end
  ) order by ord),'[]'::jsonb),'church',(
   select c.name from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
   where m.user_id=me)) into result
  from jsonb_array_elements(lab_cup.reading_group_directory_for_member()) with ordinality d(item,ord)
  join public.reading_groups g on g.id=(item->>'id')::uuid
  cross join lateral (select count(*) members from lab_cup.group_performance_roster(g.id)) r
  cross join lateral (select lab_cup.group_reading_dashboard(g.id,(item->>'can_invite')::boolean) report offset 0) stats
  where (item->>'is_member')::boolean or (item->>'can_invite')::boolean;
  return result;
 when 'group_wizard_create' then
  if p_data->>'kind' is null or p_data->>'request' is null then raise exception 'Escolha o tipo de grupo.'; end if;
  if p_data->>'kind'='church' then
   church_name:=nullif(btrim(regexp_replace(coalesce(p_data->>'church_name',''),'[[:space:]]+',' ','g')),'');
   if church_name is not null and (char_length(church_name) not between 2 and 100 or church_name~'[@[:cntrl:]]') then
    raise exception 'Confira o nome da igreja.';
   end if;
  end if;
  result:=lab_cup.create_group_with_hierarchy(p_data-'hierarchy');
  if church_name is not null and (p_data->>'linked')::boolean is false then
   update public.reading_groups set church_label=church_name
    where id=(result->>'id')::uuid and owner_id=me and church_label is null;
  end if;
  return result;
 when 'group_roster' then
  if not exists(select from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
    where m.group_id=grp and m.user_id=me and g.archived_at is null)
    and not exists(select from lab_cup.group_access(grp) where owner_access) then
   raise exception 'Somente integrantes podem abrir esta lista.';
  end if;
  return lab_cup.group_detail_roster(grp);
 when 'group_alert_inbox' then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'group',g.name)),'[]'::jsonb) into result
  from lab_cup.group_app_alerts a join public.reading_groups g on g.id=a.group_id and g.archived_at is null
  join public.reading_group_members m on (m.group_id,m.user_id)=(a.group_id,me)
  where a.recipient_id=me and a.sent_day=today and a.dismissed_at is null and a.push_sent_at is null
   and (a.push_claimed_at is null or a.push_claimed_at<now()-interval '10 seconds');
  return result;
 when 'group_alert_dismiss' then
  update lab_cup.group_app_alerts set dismissed_at=now()
   where id=(p_data->>'alert')::uuid and recipient_id=me and dismissed_at is null;
  return '{"ok":true}'::jsonb;
 when 'group_push_key' then
  return jsonb_build_object('key',lab_cup.group_push_config()->>'publicKey');
 when 'group_push_status' then
  return jsonb_build_object('enabled',exists(select from lab_cup.group_push_devices
   where reader_id=me and endpoint=endpoint_in and session_id=(auth.jwt()->>'session_id')::uuid));
 when 'group_push_subscribe' then
  session_key:=(auth.jwt()->>'session_id')::uuid;
  if not exists(select from auth.sessions s where s.id=session_key and s.user_id=me
    and (s.not_after is null or s.not_after>now())) then raise exception 'Entre novamente para ativar o push.'; end if;
  if char_length(coalesce(endpoint_in,''))>1900
   or coalesce(endpoint_in,'') !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/[!-~]+$'
   or coalesce(p_data->>'p256dh','') !~ '^[A-Za-z0-9_-]{87}$'
   or coalesce(p_data->>'auth','') !~ '^[A-Za-z0-9_-]{22}$' then
   raise exception 'Este dispositivo não aceitou a inscrição.';
  end if;
  insert into lab_cup.group_push_devices(endpoint,reader_id,session_id,p256dh,auth_key)
   values(endpoint_in,me,session_key,p_data->>'p256dh',p_data->>'auth')
   on conflict(endpoint) do update set reader_id=excluded.reader_id,session_id=excluded.session_id,
   p256dh=excluded.p256dh,auth_key=excluded.auth_key,updated_at=now();
  return '{"ok":true}'::jsonb;
 when 'group_push_unsubscribe' then
  delete from lab_cup.group_push_devices where reader_id=me and endpoint=endpoint_in;
  return '{"ok":true}'::jsonb;
 when 'group_whatsapp','group_alert_send' then
  if recipient is null or recipient=me or not lab_cup.group_reader_available(recipient)
    or not exists(select from lab_cup.group_access(grp) where owner_access)
    or not exists(select from public.reading_group_members where (group_id,user_id)=(grp,recipient)) then
   raise exception 'Somente a liderança pode lembrar integrantes deste grupo.';
  end if;
  if p_action='group_whatsapp' then
   select regexp_replace(coalesce(p.phone,''),'[^0-9]','','g') into phone
   from public.lab_member_profiles p where p.user_id=recipient;
   if length(phone) in (10,11) then phone:='55'||phone; end if;
   if coalesce(phone,'') !~ '^55[1-9][0-9][0-9]{8,9}$' then raise exception 'Este participante não tem celular cadastrado.'; end if;
   return jsonb_build_object('phone',phone);
  end if;
  delete from lab_cup.group_app_alerts where sent_day<today-30;
  insert into lab_cup.group_app_alerts(group_id,sender_id,recipient_id,sent_day)
   values(grp,me,recipient,today) on conflict(recipient_id,sent_day) do nothing returning id into ticket;
  return jsonb_build_object('id',ticket,'sent',ticket is not null);
 else raise exception 'Ação indisponível.';
 end case;
end
$$;
revoke all on function lab_cup.group_mobile_action(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.group_mobile_action(text,jsonb) to authenticated;

-- The authenticated browser receives only a receipt. Delivery credentials and
-- subscriptions are returned exclusively to the Edge Function's service role.
create function public.lab_group_push_claim(p_alert uuid,p_sender uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt lab_cup.group_app_alerts%rowtype;
 config jsonb;
begin
 config:=lab_cup.group_push_config();
 if config is null then return null; end if;
 update lab_cup.group_app_alerts a set push_claimed_at=now()
  where a.id=p_alert and a.sender_id=p_sender and a.sent_day=lab_cup.today() and a.push_claimed_at is null
   and lab_cup.group_reader_available(a.recipient_id)
   and exists(select from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
    where (m.group_id,m.user_id)=(a.group_id,a.recipient_id) and g.archived_at is null)
  returning a.* into receipt;
 if not found then return null; end if;
 return jsonb_build_object('config',config,'devices',coalesce((
  select jsonb_agg(to_jsonb(d)) from (
   select d.endpoint,d.p256dh,d.auth_key from lab_cup.group_push_devices d
   join auth.sessions s on (s.id,s.user_id)=(d.session_id,d.reader_id)
   where d.reader_id=receipt.recipient_id and (s.not_after is null or s.not_after>now())
   order by d.updated_at desc limit 5
  ) d),'[]'::jsonb));
end
$$;
revoke all on function public.lab_group_push_claim(uuid,uuid) from public,anon,authenticated;
grant execute on function public.lab_group_push_claim(uuid,uuid) to service_role;

create function public.lab_group_push_ack(p_alert uuid,p_sender uuid)
returns void language sql security definer set search_path='' as $$
 update lab_cup.group_app_alerts set push_sent_at=now()
 where id=p_alert and sender_id=p_sender and push_claimed_at is not null and push_sent_at is null
$$;
revoke all on function public.lab_group_push_ack(uuid,uuid) from public,anon,authenticated;
grant execute on function public.lab_group_push_ack(uuid,uuid) to service_role;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action in ('groups_list','group_wizard_create','group_roster','group_whatsapp','group_alert_send','group_alert_inbox',
    'group_alert_dismiss','group_push_key','group_push_status','group_push_subscribe','group_push_unsubscribe')
   then lab_cup.group_mobile_action(p_action,p_data)
  when p_action in ('groups_home','group_create','group_report','group_share_link','group_revoke_link','group_rename','group_transfer','group_delete')
   then lab_cup.group_workspace_action(p_action,p_data)
  when p_action in ('my_groups','dashboard','save_group_hierarchy','set_group_coleader','remove_group_reader')
   then lab_cup.group_dashboard_action(p_action,p_data)
  when p_action='board' then lab_cup.private_reading_standings(p_action,p_data)
  when p_action in ('group_board','performance_group_board','reader_performance','leadership','leadership_overview','leader_visibility','my_points')
   then lab_cup.reading_performance(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data)
 end
$$;
notify pgrst,'reload schema';
