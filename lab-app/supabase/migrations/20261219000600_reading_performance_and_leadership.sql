create table lab_cup.reading_leader_visibility (
 group_id uuid not null,
 user_id uuid not null,
 primary key (group_id,user_id),
 foreign key (group_id,user_id) references public.reading_group_members(group_id,user_id) on delete cascade
);
alter table lab_cup.reading_leader_visibility enable row level security;
revoke all on lab_cup.reading_leader_visibility from public,anon,authenticated;

create table lab_cup.reading_group_exits (
 group_id uuid not null references public.reading_groups(id) on delete cascade,
 day date not null,
 departures integer not null default 0,
 primary key (group_id,day)
);
alter table lab_cup.reading_group_exits enable row level security;
revoke all on lab_cup.reading_group_exits from public,anon,authenticated;

create function lab_cup.log_reading_group_exit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into lab_cup.reading_group_exits(group_id,day,departures)
 select g.id,lab_cup.today(),1 from public.reading_groups g where g.id=old.group_id and g.archived_at is null
 on conflict(group_id,day) do update set departures=reading_group_exits.departures+1;
 return old;
end
$$;
revoke all on function lab_cup.log_reading_group_exit() from public,anon,authenticated;
create trigger cup_count_reading_group_departures after delete on public.reading_group_members
 for each row execute function lab_cup.log_reading_group_exit();

create function lab_cup.reading_trail_totals(p_readers uuid[],p_since date)
returns table(user_id uuid,points bigint,days bigint)
language sql stable security invoker set search_path='' as $$
 with attempts as materialized (
  select r.user_id,r.id,r.mode,r.status,r.start_day,r.completed_days
  from unnest(p_readers) as u(user_id)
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
  select r.user_id,(r.completed_at at time zone 'America/Sao_Paulo')::date as day,max(r.score) score
  from readings r where r.completed_at>=p_since::timestamp at time zone 'America/Sao_Paulo'
  group by 1,2
 )
 select p.user_id,sum(p.score),count(*) from per_day p group by p.user_id
$$;
revoke all on function lab_cup.reading_trail_totals(uuid[],date) from public,anon,authenticated;

create or replace function lab_cup.group_trail_scores(p_groups uuid[],p_since date)
returns table(group_id uuid,user_id uuid,points bigint,days bigint)
language sql stable security invoker set search_path='' as $$
 with members as materialized (
  select m.group_id,m.user_id from public.reading_group_members m
  join public.reading_groups g on g.id=m.group_id
  left join lab_cup.reading_leader_visibility v on v.group_id=m.group_id and v.user_id=m.user_id
  where m.group_id=any(p_groups) and g.archived_at is null
    and (v.user_id is null or (g.owner_id<>m.user_id and not lab_cup.is_group_coleader(m.group_id,m.user_id)))
 ), scores as (
  select * from lab_cup.reading_trail_totals(array(select distinct m.user_id from members m),p_since)
 )
 select m.group_id,m.user_id,s.points,s.days from members m join scores s on s.user_id=m.user_id
$$;

create function lab_cup.group_performance_roster(p_group uuid)
returns table(reader text,user_id uuid,name text,mine boolean,shared boolean,hidden boolean,leader boolean)
language sql stable security invoker set search_path='' as $$
 select md5(p_group::text||':'||m.user_id::text),m.user_id,coalesce(nullif(s.display_name,''),'Leitor LABGAME'),
  m.user_id=auth.uid(),coalesce(s.leaderboard_opt_in,false),
  v.user_id is not null and roles.leader,roles.leader
 from public.reading_group_members m
 join public.reading_groups g on g.id=m.group_id and g.archived_at is null
 join auth.users u on u.id=m.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
  and (u.banned_until is null or u.banned_until<now())
 left join public.lab_game_stats s on s.user_id=m.user_id
 left join lab_cup.reading_leader_visibility v on v.group_id=m.group_id and v.user_id=m.user_id
 cross join lateral (select g.owner_id=m.user_id or lab_cup.is_group_coleader(m.group_id,m.user_id) as leader) roles
 where m.group_id=p_group
$$;
revoke all on function lab_cup.group_performance_roster(uuid) from public,anon,authenticated;

-- Older deployments may have completed journeys without the legacy award ledger.
create function lab_cup.legacy_reading_cycle_awards(p_user uuid)
returns table(awarded_at timestamptz,cycle_number integer)
language plpgsql stable security invoker set search_path='' as $$
begin
 if to_regclass('public.lab_game_cycle_awards') is not null then
  return query execute
   'select a.awarded_at,a.cycle_number from public.lab_game_cycle_awards a where a.user_id=$1'
   using p_user;
 end if;
end
$$;
revoke all on function lab_cup.legacy_reading_cycle_awards(uuid) from public,anon,authenticated;

create function lab_cup.reading_performance(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid:=(p_data->>'group')::uuid;
 actor uuid:=me;
 group_name text;
 reader_name text;
 can_manage boolean:=false;
 can_hide boolean:=false;
 is_member boolean:=false;
 today date:=lab_cup.today();
 since date:=lab_cup.start_day(case p_data->>'period' when 'week' then 'week' when 'all' then 'all' else 'month' end);
 from_time timestamptz:=since::timestamp at time zone 'America/Sao_Paulo';
 page_no int:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
 response jsonb;
begin
 if not exists(select from auth.users u where u.id=me and u.deleted_at is null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
   raise exception 'Entre na sua conta.';
 end if;
 if group_key is not null then
  select g.name into group_name from public.reading_groups g where g.id=group_key and g.archived_at is null;
  is_member:=exists(select from public.reading_group_members m where m.group_id=group_key and m.user_id=me);
  if p_action in ('leadership','leader_visibility','group_board','performance_group_board') then
   select coalesce((d->>'can_manage')::boolean,false),coalesce((d->>'can_invite')::boolean,false)
   into can_manage,can_hide from jsonb_array_elements(lab_cup.reading_group_directory_for_member()) d
   where (d->>'id')::uuid=group_key;
  end if;
 end if;

 if p_action='leader_visibility' then
  if not (is_member and coalesce(can_hide,false)) then raise exception 'A opção pertence à liderança deste grupo.'; end if;
  if jsonb_typeof(p_data->'hidden') is distinct from 'boolean' then raise exception 'Informe a preferência de pontuação.'; end if;
  if (p_data->>'hidden')::boolean then
   insert into lab_cup.reading_leader_visibility(group_id,user_id) values(group_key,me) on conflict do nothing;
  else
   delete from lab_cup.reading_leader_visibility v where v.group_id=group_key and v.user_id=me;
  end if;
  return '{"ok":true}'::jsonb;
 end if;

 if p_action='my_points' then
  if not is_member or group_name is null then raise exception 'Você não participa deste grupo.'; end if;
  return coalesce((select to_jsonb(s)-'user_id' from lab_cup.reading_trail_totals(array[me],since) s),'{"points":0,"days":0}'::jsonb);
 end if;

 if p_action in ('group_board','performance_group_board') then
  if not is_member or group_name is null then raise exception 'Apenas integrantes podem ver a classificação deste grupo.'; end if;
  with roster as materialized (
   select * from lab_cup.group_performance_roster(group_key)
  ), scores as (
   select * from lab_cup.group_trail_scores(array[group_key],since)
  ), ranked as (
   select r.reader,coalesce(s.points,0) points,coalesce(s.days,0) days,
    rank() over(order by coalesce(s.points,0) desc,coalesce(s.days,0) desc) place
   from roster r left join scores s on s.user_id=r.user_id where r.shared and not r.hidden
  ), visible as (
   select r.reader,r.name,r.mine,r.leader,n.points,n.days,n.place,
    (r.mine or (r.shared and not r.hidden)) as can_view
   from roster r left join ranked n on n.reader=r.reader
   where p_action='performance_group_board' or n.place is not null
   order by n.place nulls last,lower(r.name),r.reader limit 12 offset page_no*12
  )
  select jsonb_build_object('name',group_name,'total',case when p_action='group_board' then (select count(*) from ranked) else (select count(*) from roster) end,
   'can_hide',coalesce(can_hide,false),'hidden',coalesce((select r.hidden from roster r where r.mine),false),
   'entries',coalesce((select jsonb_agg(to_jsonb(v) order by v.place nulls last,lower(v.name),v.reader) from visible v),'[]'::jsonb))
  into response;
  return response;
 end if;

 if p_action='leadership_overview' then
  with managed as materialized (
   select (d->>'id')::uuid id,d->>'name' name from jsonb_array_elements(lab_cup.reading_group_directory_for_member()) d
   where (d->>'can_manage')::boolean
  ), roster as materialized (
   select g.id,m.user_id from managed g join public.reading_group_members m on m.group_id=g.id
   join auth.users u on u.id=m.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<now())
  ), activity as materialized (
   select * from lab_cup.reading_trail_totals(array(select distinct r.user_id from roster r),today-6)
  ), overview as (
   select m.id,m.name,count(r.user_id) as members,count(a.user_id) as readers
   from managed m left join roster r on r.id=m.id left join activity a on a.user_id=r.user_id
   group by m.id,m.name
  )
  select coalesce(jsonb_agg(to_jsonb(o) order by lower(o.name),o.id),'[]'::jsonb) into response from overview o;
  if jsonb_array_length(response)=0 then raise exception 'Acesso restrito à liderança.'; end if;
  return response;
 end if;

 if p_action='leadership' then
  if not coalesce(can_manage,false) or group_name is null then raise exception 'Acesso restrito à liderança deste grupo.'; end if;
  with roster as materialized (select * from lab_cup.group_performance_roster(group_key)),
  activity as materialized (
   select r.*,coalesce(s.days,0) days,coalesce(s.points,0) points
   from roster r left join lab_cup.reading_trail_totals(array(select u.user_id from roster u),today-6) s using(user_id)
  ), failures as (
   select r.user_id,false as exhausted from roster r join public.lab_game_runs a on a.user_id=r.user_id
   where a.status='failed' and a.finished_on>=since
   union all
   select r.user_id,coalesce(w.used_lives,0)>=3
   from roster r join public.lab_v2_runs a on a.user_id=r.user_id
   left join public.lab_v2_monthly_lives w on w.user_id=r.user_id
    and w.month_start=lab_cup.start_day('month',(a.finished_at at time zone 'America/Sao_Paulo')::date)
   where a.status='failed' and a.finished_at>=from_time
  ), visible as (
   select a.reader,a.name,a.days,a.points,(case when a.days=0 then 'inactive' when a.days<4 then 'support' else 'active' end) status
   from activity a where a.shared and not a.hidden
   order by a.days desc,a.points desc,lower(a.name),a.reader limit 12 offset page_no*12
  )
  select jsonb_build_object('name',group_name,'member_count',(select count(*) from roster),
    'active',(select count(*) from activity where days>=4),'support',(select count(*) from activity where days between 1 and 3),
    'inactive',(select count(*) from activity where days=0),
    'failed',(select count(distinct user_id) from failures),
    'exhausted',(select count(distinct user_id) from failures where exhausted),
    'departures',(select coalesce(sum(e.departures),0) from lab_cup.reading_group_exits e where e.group_id=group_key and e.day>=since),
    'private_total',(select count(*) from activity where shared and not hidden),
    'entries',coalesce((select jsonb_agg(to_jsonb(v) order by v.days desc,v.points desc,lower(v.name),v.reader) from visible v),'[]'::jsonb))
  into response;
  return response;
 end if;

 if p_action is distinct from 'reader_performance' then raise exception 'Ação indisponível.'; end if;
 if group_key is not null then
  if not is_member or group_name is null then raise exception 'Apenas integrantes podem ver o desempenho neste grupo.'; end if;
  select r.user_id,r.name into actor,reader_name from lab_cup.group_performance_roster(group_key) r
  where r.reader=p_data->>'reader' and (r.mine or (r.shared and not r.hidden));
  if not found then raise exception 'Este leitor não compartilha o desempenho neste grupo.'; end if;
 elsif p_data ? 'reader' then raise exception 'Escolha um dos seus grupos.';
 else
  select s.display_name into reader_name from public.lab_game_stats s where s.user_id=me;
 end if;

 with reading_days as (
  select r.started_on+n as day from public.lab_game_runs r cross join lateral generate_series(0,r.completed_days-1) n
  where r.user_id=actor
  union
  select (s.completed_at at time zone 'America/Sao_Paulo')::date
  from public.lab_v2_stages s join public.lab_v2_runs r on r.id=s.run_id where r.user_id=actor and s.completed_at is not null
 ), streaks as (
  select count(*) days from (select day,day-row_number() over(order by day)::int streak from reading_days) r group by streak
 ), trail as materialized (
  select * from lab_cup.reading_trail_totals(array[actor],since)
 ), matches as (
  select m.winner from lab_cup.matches m where m.status='done' and m.winner is not null
   and (m.host=actor or m.guest=actor) and m.created_at>=from_time
 ), video as (
  select v.video_key from public.lab_game_video_rewards v where v.user_id=actor and v.confirmed_at>=from_time
  union
  select v.video_key from public.lab_v2_video_rewards v join public.lab_v2_runs r on r.id=v.run_id
   where r.user_id=actor and v.confirmed_at>=from_time
 ), awards as (
  select a.awarded_at as awarded,'Coroa da Jornada · Ciclo '||a.cycle_number title,true galardao
  from lab_cup.legacy_reading_cycle_awards(actor) a
  union all
  select a.awarded_at,'Coroa da Jornada · Ciclo '||a.cycle_number,true from public.lab_v2_cycle_awards a where a.user_id=actor
  union all
  select p.starts::timestamp at time zone 'America/Sao_Paulo',p.title,false from lab_cup.prizes p
   where p.owner_id=actor and p.opened
 ), visible_awards as (
  select a.awarded,a.title from awards a where a.awarded>=from_time order by a.awarded desc,a.title limit 12
 ), recent_run as (
  select x.* from (
   (select r.id,1 as mode,r.created_at as started from public.lab_game_runs r where r.user_id=actor order by r.created_at desc,r.id desc limit 1)
   union all
   (select r.id,2,r.started_at from public.lab_v2_runs r where r.user_id=actor order by r.started_at desc,r.id desc limit 1)
  ) x order by x.started desc,x.mode desc limit 1
 ), xp as (
  select case when r.mode=2 then
    greatest(0,(select 10*count(*) from public.lab_v2_chapter_checks c where c.run_id=r.id)
      -coalesce((select sum(s.late_penalty) from public.lab_v2_stages s where s.run_id=r.id),0))
    +coalesce((select sum(s.awarded_xp) from public.lab_v2_study_rewards s where s.run_id=r.id),0)
    +coalesce((select sum(v.awarded_xp) from public.lab_v2_video_rewards v where v.run_id=r.id),0)
    +coalesce((select a.bonus_xp from public.lab_v2_cycle_awards a where a.run_id=r.id),0)
   else coalesce((select s.total_xp from public.lab_game_stats s where s.user_id=actor),0) end as value from recent_run r
 )
 select jsonb_build_object(
  'name',coalesce(reader_name,'Leitor LABGAME'),'group',group_name,'mine',actor=me,
  'score',coalesce((select p.points from trail p),0),
  'days',coalesce((select p.days from trail p),0),
  'xp',coalesce((select value from xp),0),
  'studies',(select count(distinct s.study_key) from public.lab_v2_study_rewards s join public.lab_v2_runs r on r.id=s.run_id
    where r.user_id=actor and s.confirmed_at>=from_time),
  'videos',(select count(*) from video),
  'duels',(select count(*) from matches),'wins',(select count(*) from matches where winner=actor),
  'losses',(select count(*) from matches where winner<>actor),
  'best',greatest(coalesce((select max(days) from streaks),0),coalesce((select s.best_days from public.lab_game_stats s where s.user_id=actor),0)),
  'lives',case when (select mode from recent_run)=2 then 3-coalesce((select w.used_lives from public.lab_v2_monthly_lives w
    where w.user_id=actor and w.month_start=lab_cup.start_day('month')),0) end,
  'bibles',(select count(*) from public.lab_game_runs r where r.user_id=actor and r.status='completed')
    +(select count(*) from public.lab_v2_runs r where r.user_id=actor and r.status='completed'),
  'galardoes',(select count(*) from awards where galardao),
  'legacy_awards_missing',to_regclass('public.lab_game_cycle_awards') is null
   and exists(select from public.lab_game_runs r where r.user_id=actor and r.status='completed'),
  'achievements',(select count(*) from awards where awarded>=from_time),
  'awards',coalesce((select jsonb_agg(a.title order by a.awarded desc,a.title) from visible_awards a),'[]'::jsonb)
 ) into response;
 return response;
end
$$;
revoke all on function lab_cup.reading_performance(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.reading_performance(text,jsonb) to authenticated;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action='my_groups' then lab_cup.reading_group_directory_for_member()
  when p_action='board' then lab_cup.private_reading_standings(p_action,p_data)
  when p_action in ('group_board','performance_group_board','reader_performance','leadership','leadership_overview','leader_visibility','my_points') then lab_cup.reading_performance(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data)
 end
$$;
-- Legacy social callers keep aliases. Performance and affiliations are scoped
-- like the new group screens, even when an older client calls the social RPC.
alter function lab_cup.reader_public_profile(uuid) rename to reader_social_profile_before_group_scope;
create function lab_cup.reader_public_profile(who uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case
   when who=auth.uid() then lab_cup.reader_social_profile_before_group_scope(who)
   when exists (
    select 1 from public.reading_group_members requester
    join public.reading_group_members member on member.group_id=requester.group_id
    join public.reading_groups g on g.id=requester.group_id and g.archived_at is null
    where requester.user_id=auth.uid() and member.user_id=who
   ) then lab_cup.reader_social_profile_before_group_scope(who)-array['church','role','group','pastor','leader']
   else (select jsonb_build_object('alias',p.alias) from lab_cup.players p where p.user_id=who and p.active)
 end
$$;
revoke all on function lab_cup.reader_public_profile(uuid) from public,anon,authenticated;
notify pgrst,'reload schema';
