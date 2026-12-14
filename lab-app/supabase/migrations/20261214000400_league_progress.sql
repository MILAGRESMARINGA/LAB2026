-- The reading circuit is independent of the general boards and their history.
create table lab_cup.league_entries (
 player_id uuid not null references lab_cup.players(user_id) on delete cascade,
 period text not null check (period in ('week','month')),
 starts date not null,
 level smallint not null check (level between 0 and 3),
 zone jsonb not null check (jsonb_typeof(zone)='array'),
 entered_at timestamptz not null default now(),
 primary key(player_id,period,starts,level)
);
create index cup_league_standings on lab_cup.league_entries(period,starts,level,zone);
alter table lab_cup.league_entries enable row level security;
revoke all on lab_cup.league_entries from public,anon,authenticated;

create function public.lab_reading_league(
 p_action text,
 p_period text default 'week',
 p_level integer default 0,
 p_local text default null,
 p_page integer default 0
) returns jsonb
language plpgsql security definer set search_path='' as $league$
declare
 me uuid:=auth.uid();
 reader lab_cup.players;
 starts_on date;
 ends_on date;
 goal_points integer[];
 earned integer;
 reached integer:=0;
 local_choices jsonb;
 current_zone jsonb;
 registered_zone jsonb;
 registered_here boolean;
 previous_level_ready boolean:=true;
 public_levels jsonb;
 previous_enrolment timestamptz;
 page_number integer;
 payload jsonb;
begin
 if me is null or not exists(
  select 1 from auth.users u where u.id=me and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
 ) then raise exception 'Entre na sua conta.'; end if;
 if p_action is null or p_action not in ('status','enter','board')
  or p_period is null or p_period not in ('week','month')
  or p_level is null or p_level not between 0 and 3
  or (p_local is not null and p_local not in ('group','church','city'))
 then raise exception 'Confira o período e o nível.'; end if;

 -- Lock the active profile during enrolment so a simultaneous withdrawal or
 -- location edit cannot record a stale consent or zone.
 if p_action='enter' then
  select * into reader from lab_cup.players where user_id=me for update;
 else
  select * into reader from lab_cup.players where user_id=me;
 end if;
 if not coalesce(reader.active,false) then return '{"active":false}'; end if;

 starts_on:=lab_cup.start_day(p_period);
 ends_on:=case when p_period='week' then starts_on+6 else (starts_on+interval '1 month')::date-1 end;
 goal_points:=case when p_period='week' then array[0,240,480,720] else array[0,840,1680,2520] end;
 select coalesce(sum(d.points),0)::integer into earned
 from lab_cup.daily(greatest(starts_on,(reader.joined_at at time zone 'America/Sao_Paulo')::date),lab_cup.today()) d
 where d.user_id=me;

 -- Only the reader can see their available communities. The standings do
 -- not return the record of membership, names of leaders, or account IDs.
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'label',label,'zone',zone) order by priority),'[]') into local_choices
 from (
  select distinct on (kind) * from (
  select 'group' kind,g.name label,jsonb_build_array('group',g.id) zone,1 priority
  from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
  where m.user_id=me and g.archived_at is null
  union all
  select 'church',h.name,jsonb_build_array('church',h.id),2
  from lab_cup.memberships m join lab_cup.churches h on h.id=m.church_id and h.verified
  where m.user_id=me
  union all
  select 'city',reader.city,jsonb_build_array('city',reader.country,reader.state,reader.city),3
  where reader.state<>'' and reader.city<>''
  ) available
  order by kind, label, zone
 ) c;

 if jsonb_array_length(local_choices)>0 and reader.state<>'' then
  select max(step) into reached from generate_series(0,3) step where earned>=goal_points[step+1];
 end if;

 for step in 0..3 loop
  current_zone:=case step when 1 then jsonb_build_array('state',reader.country,reader.state)
   when 2 then jsonb_build_array('country',reader.country) when 3 then jsonb_build_array('world') end;
  select e.zone into registered_zone from lab_cup.league_entries e where e.player_id=me
   and e.period=p_period and e.starts=starts_on and e.level=step and e.entered_at>=reader.joined_at;
  registered_here:=registered_zone is not null and (
   (step=0 and exists(select 1 from jsonb_array_elements(local_choices) c where c->'zone'=registered_zone))
   or (step>0 and current_zone=registered_zone)
  );
  public_levels:=coalesce(public_levels,'[]')||jsonb_build_array(jsonb_build_object(
   'level',step,'points',goal_points[step+1],
   'unlocked',previous_level_ready and step<=reached and jsonb_array_length(local_choices)>0,
   'entered',registered_zone is not null,'can_view',registered_here
  ));
  previous_level_ready:=previous_level_ready and registered_here;
 end loop;

 if p_action='status' then
  return jsonb_build_object(
   'active',true,'starts',starts_on,'ends',ends_on,'earned',earned,'levels',public_levels,
   'country',reader.country,'has_state',reader.state<>'',
   'local',coalesce((select jsonb_agg(c-'zone') from jsonb_array_elements(local_choices) c),'[]')
  );
 end if;

 if not ((public_levels->p_level->>'unlocked')::boolean) then
  raise exception 'Este nível ainda está bloqueado neste ciclo.';
 end if;

 if p_level=0 then
  select c->'zone' into current_zone from jsonb_array_elements(local_choices) c
   where c->>'kind'=p_local limit 1;
 else
  current_zone:=case p_level when 1 then jsonb_build_array('state',reader.country,reader.state)
   when 2 then jsonb_build_array('country',reader.country) when 3 then jsonb_build_array('world') end;
 end if;
 select e.zone,e.entered_at into registered_zone,previous_enrolment from lab_cup.league_entries e
  where e.player_id=me and e.period=p_period and e.starts=starts_on and e.level=p_level;

 if p_action='enter' then
  if current_zone is null then raise exception 'Escolha sua liga local.'; end if;
  if previous_enrolment>=reader.joined_at and registered_zone<>current_zone then
   raise exception 'Sua liga deste nível já foi escolhida para este ciclo.';
  end if;
  insert into lab_cup.league_entries as e(player_id,period,starts,level,zone)
   values(me,p_period,starts_on,p_level,current_zone)
   on conflict(player_id,period,starts,level) do update set zone=excluded.zone,entered_at=excluded.entered_at
    where e.entered_at<reader.joined_at;
  return '{"ok":true}';
 end if;

 if registered_zone is null or previous_enrolment<reader.joined_at
  or not ((public_levels->p_level->>'can_view')::boolean) then
  raise exception 'Inscreva-se nesta liga para abrir o placar.';
 end if;
 page_number:=greatest(0,least(100000,coalesce(p_page,0)));
 with participants as materialized (
  select e.player_id,p.alias,p.public_id,p.joined_at
  from lab_cup.league_entries e join lab_cup.players p on p.user_id=e.player_id and p.active
  where e.period=p_period and e.starts=starts_on and e.level=p_level and e.zone=registered_zone
   and e.entered_at>=p.joined_at
   and case registered_zone->>0
    when 'group' then exists(select 1 from public.reading_group_members m
     join public.reading_groups g on g.id=m.group_id and g.archived_at is null
     where m.user_id=p.user_id and m.group_id=(registered_zone->>1)::uuid)
    when 'church' then exists(select 1 from lab_cup.memberships m join lab_cup.churches h on h.id=m.church_id and h.verified
     where m.user_id=p.user_id and m.church_id=(registered_zone->>1)::uuid)
    when 'city' then registered_zone=jsonb_build_array('city',p.country,p.state,p.city)
    when 'state' then registered_zone=jsonb_build_array('state',p.country,p.state)
    when 'country' then registered_zone=jsonb_build_array('country',p.country)
    when 'world' then true
    else false end
 ), points_by_reader as (
  select p.player_id,p.alias,p.public_id,
   coalesce(sum(d.points),0)::integer points,coalesce(sum(d.reading),0)::integer days
  from participants p left join lab_cup.daily(starts_on,lab_cup.today()) d
   on d.user_id=p.player_id and d.day>=(p.joined_at at time zone 'America/Sao_Paulo')::date
  group by p.player_id,p.alias,p.public_id
 ), ordered as (
  select p.*,row_number() over(order by points desc,days desc,alias,public_id) place
  from points_by_reader p
 ), bounds as (
  select count(*) total,least(page_number,greatest(0,(count(*)-1)/8)) page from ordered
 )
 select jsonb_build_object('total',b.total,'page',b.page,
  'entries',coalesce((select jsonb_agg(jsonb_build_object(
   'alias',o.alias,'points',o.points,'days',o.days,'place',o.place,'mine',o.player_id=me) order by o.place)
   from ordered o where o.place>b.page*8 and o.place<=(b.page+1)*8),'[]')
 ) into payload from bounds b;
 return payload;
end;
$league$;
revoke all on function public.lab_reading_league(text,text,integer,text,integer) from public,anon,authenticated;
grant execute on function public.lab_reading_league(text,text,integer,text,integer) to authenticated;
