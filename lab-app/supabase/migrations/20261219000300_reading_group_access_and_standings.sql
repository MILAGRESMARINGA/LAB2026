create table lab_cup.reading_group_requests (
 group_id uuid not null references public.reading_groups(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 state text not null default 'pending' check (state in ('pending','accepted','declined')),
 created_at timestamptz not null default now(),
 primary key (group_id,user_id)
);
create index reading_group_requests_user on lab_cup.reading_group_requests(user_id);
alter table lab_cup.reading_group_requests enable row level security;
revoke all on lab_cup.reading_group_requests from public,anon,authenticated;

create table lab_cup.reading_invite_declines (
 token uuid not null references lab_cup.gc_links(token) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 primary key (token,user_id)
);
create index reading_invite_declines_user on lab_cup.reading_invite_declines(user_id);
alter table lab_cup.reading_invite_declines enable row level security;
revoke all on lab_cup.reading_invite_declines from public,anon,authenticated;

-- A confirmed trail stage is counted once per day, per reader, in each group
-- they belonged to when it was completed. Only the latest attempt scores.
create function lab_cup.group_trail_scores(p_groups uuid[],p_since date)
returns table(group_id uuid,user_id uuid,points bigint,days bigint)
language sql stable security invoker set search_path='' as $$
 with members as materialized (
  select m.group_id,m.user_id,m.joined_at
  from public.reading_group_members m where m.group_id=any(p_groups)
 ), readers as (select distinct m.user_id from members m),
 attempts as materialized (
  select r.user_id,r.id,r.mode,r.status,r.start_day,r.completed_days
  from readers u
  cross join lateral (
   (select v.user_id,v.id,1 as mode,v.status,v.started_on as start_day,v.completed_days::int,v.created_at as started_at
    from public.lab_game_runs v where v.user_id=u.user_id order by v.created_at desc,v.id desc limit 1)
   union all
   (select v.user_id,v.id,2,v.status,null::date,0,v.started_at
    from public.lab_v2_runs v where v.user_id=u.user_id order by v.started_at desc,v.id desc limit 1)
   order by started_at desc,mode desc,id desc limit 1
  ) r where r.status in ('active','completed')
 ), readings as (
  select a.user_id,coalesce(max(c.confirmed_at),
   (a.start_day+n-1)::timestamp at time zone 'America/Sao_Paulo') as completed_at,120 as score
  from attempts a cross join lateral generate_series(1,a.completed_days) n
  left join public.lab_game_chapter_checks c on c.run_id=a.id and c.day_number=n
  where a.mode=1 group by a.user_id,a.id,a.start_day,n
  union all
  select a.user_id,s.completed_at,
   case when s.late_penalty=0 and s.completed_at<=s.activated_at+interval '24 hours' then 120 else 100 end
  from attempts a join public.lab_v2_stages s on s.run_id=a.id
  where a.mode=2 and s.completed_at is not null
 ), per_day as (
  select m.group_id,m.user_id,(r.completed_at at time zone 'America/Sao_Paulo')::date, max(r.score) score
  from members m join readings r on r.user_id=m.user_id
   and r.completed_at>=m.joined_at and r.completed_at>=p_since::timestamp at time zone 'America/Sao_Paulo'
  group by 1,2,3
 )
 select p.group_id,p.user_id,sum(p.score),count(*) from per_day p group by 1,2
$$;
revoke all on function lab_cup.group_trail_scores(uuid[],date) from public,anon,authenticated;

create function lab_cup.reading_community(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid;
 church_key uuid;
 reader_key uuid;
 invite_key uuid;
 term text;
 page_no int;
 period_start date;
 found_groups uuid[];
 response jsonb;
begin
 if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;

 if p_action in ('invite','accept','decline') then
  invite_key:=(p_data->>'token')::uuid;
  if p_action<>'invite' then
   perform pg_advisory_xact_lock(hashtextextended('lab_cup.invite-reply:'||me::text||':'||invite_key::text,0));
  end if;
  if exists(select 1 from lab_cup.reading_invite_declines d where d.token=invite_key and d.user_id=me) then
   return jsonb_build_object('dismissed',true);
  end if;
  response:=lab_cup.church('church_preview',p_data);
  select i.group_id into group_key from lab_cup.gc_links i where i.token=invite_key;
  if exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=me) then
   return response || jsonb_build_object('joined',true);
  end if;
  if p_action='accept' then
   perform lab_cup.church('church_accept',p_data);
   update lab_cup.reading_group_requests r set state='accepted'
   where r.group_id=group_key and r.user_id=me and r.state='pending';
   return response || jsonb_build_object('joined',true);
  elsif p_action='decline' then
   insert into lab_cup.reading_invite_declines(token,user_id) values(invite_key,me) on conflict do nothing;
   return jsonb_build_object('dismissed',true);
  end if;
  return response;
 end if;

 if p_action='mine' then
  return coalesce((select jsonb_agg(to_jsonb(g) order by g.church nulls last,lower(g.name),g.id) from (
   select g.id,g.name,c.name church,
    case when g.owner_id=me then 'Líder' when lab_cup.is_group_coleader(g.id,me) then 'Colíder'
    else 'Participante' end as role,
    (g.owner_id=me or lab_cup.is_group_coleader(g.id,me)) and
     exists(select 1 from lab_cup.group_access(g.id) a where a.owner_access) as can_invite
   from public.reading_groups g
   left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   where g.archived_at is null and (g.owner_id=me or exists(
    select 1 from public.reading_group_members m where m.group_id=g.id and m.user_id=me))
  ) g),'[]'::jsonb);
 end if;

 if p_action='search' then
  term:=lab_cup.church_name_key(btrim(p_data->>'name'));
  if term is null or char_length(term) not between 2 and 100 then raise exception 'Digite pelo menos duas letras.'; end if;
  page_no:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
  return coalesce((select jsonb_agg(to_jsonb(g) order by lower(g.name),g.id) from (
   select g.id,g.name,c.name church,c.city,c.state,
    case when m.user_id is not null then 'member' when r.state='accepted' then null else r.state end as status
   from public.reading_groups g
   left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   left join public.reading_group_members m on m.group_id=g.id and m.user_id=me
   left join lab_cup.reading_group_requests r on r.group_id=g.id and r.user_id=me
   where g.archived_at is null and (c.id is not null or (t.group_id is null and g.independent_open))
   and not exists (select from regexp_split_to_table(term,'[[:space:]]+') word
    where strpos(lab_cup.church_name_key(concat_ws(' ',g.name,c.name,c.city,c.state)),word)=0)
   order by lower(g.name),g.id limit 13 offset page_no*12
  ) g),'[]'::jsonb);
 end if;

 if p_action='board' then
  select t.church_id into church_key from public.reading_group_members m
  join lab_cup.teams t on t.group_id=m.group_id
  join public.reading_groups g on g.id=t.group_id and g.archived_at is null
  join lab_cup.churches c on c.id=t.church_id and c.verified where m.user_id=me limit 1;
  if church_key is null then
   select m.church_id into church_key from lab_cup.memberships m
   join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=me;
  end if;
  if church_key is null then return jsonb_build_object('church',null,'entries','[]'::jsonb,'total',0); end if;
  period_start:=lab_cup.start_day(case when p_data->>'period'='week' then 'week' else 'month' end);
  page_no:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
  select array_agg(g.id) into found_groups from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
  where t.church_id=church_key and g.archived_at is null;
  with totals as (
   select s.group_id,sum(s.points) points,sum(s.days) days
   from lab_cup.group_trail_scores(found_groups,period_start) s group by s.group_id
  ), standings as materialized (
   select g.name,coalesce(p.points,0) points,coalesce(p.days,0) days,
    exists(select 1 from public.reading_group_members m where m.group_id=g.id and m.user_id=me) mine,
    rank() over(order by coalesce(p.points,0) desc,coalesce(p.days,0) desc) place
   from public.reading_groups g left join totals p on p.group_id=g.id
   where g.id=any(found_groups)
  ), visible as (
   select * from standings order by place,lower(name),name limit 12 offset page_no*12
  )
  select jsonb_build_object('church',(select c.name from lab_cup.churches c where c.id=church_key),
   'total',(select count(*) from standings),'mine',(select to_jsonb(s) from standings s where s.mine limit 1),
   'entries',coalesce((select jsonb_agg(to_jsonb(v) order by v.place,lower(v.name),v.name) from visible v),'[]'::jsonb))
  into response;
  return response;
 end if;

 if p_action='my_points' then
  group_key:=(p_data->>'group')::uuid;
  if not exists(select 1 from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
   where m.group_id=group_key and m.user_id=me and g.archived_at is null) then
   raise exception 'Você não participa deste grupo.';
  end if;
  select to_jsonb(s) - 'user_id' - 'group_id' into response from
   lab_cup.group_trail_scores(array[group_key],lab_cup.start_day('month')) s where s.user_id=me;
  return coalesce(response,'{"points":0,"days":0}'::jsonb);
 end if;

 if p_action not in ('request','requests','review') or p_action is null then raise exception 'Ação indisponível.'; end if;
 group_key:=(p_data->>'group')::uuid;
 select t.church_id into church_key from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
 where g.id=group_key and g.archived_at is null for share of g;
 if not found then raise exception 'Este grupo está encerrado.'; end if;
 if p_action='request' then
  if not exists(select 1 from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   where g.id=group_key and (c.id is not null or (t.group_id is null and g.independent_open))) then
    raise exception 'Este grupo só recebe novos leitores por convite.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||me::text,0));
  if exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=me) then
   return jsonb_build_object('state','member');
  end if;
  if church_key is not null and exists(select 1 from public.reading_group_members m
   join lab_cup.teams t on t.group_id=m.group_id where m.user_id=me) then
   raise exception 'Você já participa de um grupo de igreja. Para entrar em outro, saia do grupo atual.';
  end if;
  if (select count(*) from lab_cup.reading_group_requests r where r.user_id=me and r.state='pending')>=20 then
   raise exception 'Você já tem 20 pedidos em análise.';
  end if;
  insert into lab_cup.reading_group_requests(group_id,user_id) values(group_key,me)
   on conflict (group_id,user_id) do update set state='pending',created_at=now()
   where reading_group_requests.state='accepted';
  select r.state into term from lab_cup.reading_group_requests r where r.group_id=group_key and r.user_id=me;
  return jsonb_build_object('state',term);
 end if;

 if not exists(select 1 from lab_cup.group_access(group_key) a where a.owner_access)
 or not exists(select 1 from public.reading_groups g where g.id=group_key
   and (g.owner_id=me or lab_cup.is_group_coleader(g.id,me))) then
  raise exception 'Somente o líder e o colíder podem analisar pedidos.';
 end if;
 if p_action='requests' then
  return coalesce((select jsonb_agg(jsonb_build_object('reader',r.user_id,'name',r.name) order by r.created_at,r.user_id) from (
   select r.user_id,r.created_at,coalesce(nullif(p.alias,''),nullif(s.display_name,''),'Leitor LABGAME') as name
   from lab_cup.reading_group_requests r
   left join lab_cup.players p on p.user_id=r.user_id and p.active
   left join public.lab_game_stats s on s.user_id=r.user_id
   where r.group_id=group_key and r.state='pending'
   order by r.created_at,r.user_id limit 30
  ) r),'[]'::jsonb);
 end if;

 reader_key:=(p_data->>'reader')::uuid;
 if jsonb_typeof(p_data->'approve') is distinct from 'boolean' then raise exception 'Escolha aceitar ou recusar o pedido.'; end if;
 -- Match the lock order of invitation acceptance (membership, then request).
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||reader_key::text,0));
 perform 1 from lab_cup.reading_group_requests r
 where r.group_id=group_key and r.user_id=reader_key and r.state='pending' for update;
 if not found then raise exception 'Este pedido já foi respondido.'; end if;
 if (p_data->>'approve')::boolean then
  if not exists(select 1 from auth.users u where u.id=reader_key and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
   raise exception 'Esta conta não está disponível.';
  end if;
  if not exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=reader_key) then
   insert into public.reading_group_members(group_id,user_id,role) values(group_key,reader_key,'member')
   on conflict do nothing;
  end if;
 end if;
 update lab_cup.reading_group_requests set state=case when (p_data->>'approve')::boolean then 'accepted' else 'declined' end
 where group_id=group_key and user_id=reader_key;
 return jsonb_build_object('ok',true);
end
$$;
revoke all on function lab_cup.reading_community(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.reading_community(text,jsonb) to authenticated;

create function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select lab_cup.reading_community(p_action,p_data)
$$;
revoke all on function public.lab_reading_community(text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_reading_community(text,jsonb) to authenticated;
notify pgrst,'reload schema';
