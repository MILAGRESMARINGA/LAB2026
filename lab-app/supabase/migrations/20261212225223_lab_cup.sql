-- New competition domain only. Never mutate legacy progress, XP or the V2 flag.
create schema lab_cup;
revoke all on schema lab_cup from public,anon,authenticated;
create table lab_cup.players(
 user_id uuid primary key references auth.users(id) on delete cascade,
 public_id uuid not null unique default gen_random_uuid(),
 alias text not null check(length(alias) between 2 and 32 and alias !~ '[@[:cntrl:]]'),
 country text not null check(country ~ '^[A-Z]{2}$'),
 state text not null default '' check(length(state)<=60),
 city text not null default '' check(length(city)<=80),
 joined_at timestamptz not null default now(), active boolean not null default true,
 consent_at timestamptz not null default now(), region_changed timestamptz not null default now()
);
create index cup_zone on lab_cup.players(country, state, city) where active;
create table lab_cup.quiz_results(
 user_id uuid references auth.users(id) on delete cascade,
 day date, correct int not null check(correct between 0 and 5), primary key(user_id,day)
);
create table lab_cup.duel_wins(
 winner uuid references auth.users(id) on delete cascade, loser uuid references auth.users(id) on delete cascade,
 scope text, period text, start_day date, context_id uuid, won_at timestamptz default now(), check(winner<>loser),
 id uuid primary key default gen_random_uuid(),unique nulls not distinct(winner,loser,scope,period,start_day,context_id)
);
create function lab_cup.today() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'America/Sao_Paulo')::date
$$;
create function lab_cup.start_day(p_period text,p_day date default lab_cup.today()) returns date
language sql immutable set search_path='' as $$
 select case when p_period='all' then date '2000-01-01'
 when p_period in ('day','week','month','quarter','year') then date_trunc(p_period,p_day::timestamp)::date end
$$;
create function lab_cup.ends(p_period text,p_start date) returns date
language sql stable set search_path='' as $$
 select least(lab_cup.today(),case p_period when 'day' then p_start when 'week' then p_start+6
 when 'month' then (p_start+interval '1 month')::date-1 when 'quarter' then (p_start+interval '3 months')::date-1
 when 'year' then (p_start+interval '1 year')::date-1 else lab_cup.today() end)
$$;

-- Approved affiliations only. Pending churches, join requests and GC links never
-- enter the rankings. No principal is authorized by a role supplied by a client.
create table lab_cup.churches (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 2 and 100),
 verified boolean not null default false,
 created_at timestamptz not null default now()
);
create unique index cup_verified_name on lab_cup.churches(lower(name)) where verified;
create table lab_cup.memberships (
 user_id uuid primary key references auth.users(id) on delete cascade,
 church_id uuid not null references lab_cup.churches(id) on delete cascade,
 role text not null default 'member' check(role in ('pastor','coordinator','leader','member')),
 joined_at timestamptz not null default now(),
 handle uuid not null unique default gen_random_uuid(),
 available boolean not null default false,
 label text not null default 'Participante' check(length(label) between 2 and 60)
);
create index cup_members_church on lab_cup.memberships(church_id,role);
create table lab_cup.teams (
 group_id uuid primary key references public.reading_groups(id) on delete cascade,
 church_id uuid not null references lab_cup.churches(id) on delete cascade,
 coordinator_id uuid references lab_cup.memberships(user_id) on delete set null,
 joined_at timestamptz not null default now()
);
create index cup_teams_church on lab_cup.teams(church_id);
create index cup_teams_coord on lab_cup.teams(coordinator_id);
create table lab_cup.church_requests (
 id uuid primary key default gen_random_uuid(),
 applicant uuid not null unique references auth.users(id) on delete cascade,
 church_id uuid references lab_cup.churches(id) on delete cascade,
 proposed_name text check(length(proposed_name) between 2 and 100),
 label text not null check(length(label) between 2 and 60),
 created_at timestamptz not null default now(),
 check((church_id is null) <> (proposed_name is null))
);
create index cup_requests_church on lab_cup.church_requests(church_id);
create table lab_cup.team_requests (
 id uuid primary key default gen_random_uuid(),
 applicant uuid not null references lab_cup.memberships(user_id) on delete cascade,
 group_id uuid not null unique references public.reading_groups(id) on delete cascade,
 church_id uuid not null references lab_cup.churches(id) on delete cascade
);
create index cup_team_requests_church on lab_cup.team_requests(church_id);
create table lab_cup.gc_links (
 group_id uuid primary key references public.reading_groups(id) on delete cascade,
 token uuid not null default gen_random_uuid() unique,
 issuer uuid not null references auth.users(id) on delete cascade,
 expires_at timestamptz not null default (now()+interval '7 days')
);
create index cup_links_issuer on lab_cup.gc_links(issuer);

create function lab_cup.managed_groups() returns setof uuid
language sql stable security invoker set search_path='' as $$
 select g.id from public.reading_groups g where g.owner_id=auth.uid()
 union
 select t.group_id from lab_cup.teams t
 join lab_cup.memberships m on m.church_id=t.church_id and m.user_id=auth.uid()
 join lab_cup.churches c on c.id=t.church_id and c.verified
 where m.role='pastor' or (m.role='coordinator' and t.coordinator_id=m.user_id)
$$;

create function lab_cup.church(p_action text,p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 me uuid:=auth.uid();
 ch uuid;
 my_role text;
 grp uuid:=(p_data->>'group')::uuid;
 target uuid:=(p_data->>'target')::uuid;
 token_in uuid:=(p_data->>'token')::uuid;
 title text:=btrim(coalesce(p_data->>'name',''));
 person text:=btrim(coalesce(p_data->>'label',''));
 requested text:=p_data->>'role';
 is_admin boolean;
 res jsonb;
 req lab_cup.church_requests;
 link_req lab_cup.team_requests;
 other lab_cup.memberships;
 owner_uid uuid;
begin
 if me is null then raise exception 'Entre na sua conta.'; end if;
 select coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
 into is_admin from auth.users u where u.id=me;
 if not found then raise exception 'Sessão inválida.'; end if;
 if p_action not in ('church_home','church_find','church_preview') then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
  perform 1 from lab_cup.memberships where user_id=me for update;
 end if;
 select m.church_id,m.role into ch,my_role from lab_cup.memberships m
 join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=me;
 if p_action='church_home' then
  return jsonb_build_object(
   'church',(select name from lab_cup.churches where id=ch),'role',my_role,'admin',is_admin,
   'protocol',(select left(r.id::text,12) from lab_cup.church_requests r where r.applicant=me),
   'available',(select available from lab_cup.memberships where user_id=me),
   'personal',(select left(handle::text,12) from lab_cup.memberships where user_id=me),
   'pending',(select coalesce(r.proposed_name,c.name) from lab_cup.church_requests r left join lab_cup.churches c on c.id=r.church_id where applicant=me),
   'applications',case when is_admin then (select jsonb_agg(jsonb_build_object('id',r.id,'name',r.proposed_name,'label',r.label) order by r.created_at)
     from lab_cup.church_requests r where r.church_id is null and r.applicant<>me) end,
   'requests',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',r.id,'label',r.label) order by r.created_at)
     from lab_cup.church_requests r where r.church_id=ch) end,
   'links',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',r.id,'label',m.label,'name',g.name) order by g.name)
     from lab_cup.team_requests r join public.reading_groups g on g.id=r.group_id join lab_cup.memberships m on m.user_id=r.applicant where r.church_id=ch) end,
   'members',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',m.handle,'label',m.label,'role',m.role,'available',m.available) order by m.label,m.handle)
     from lab_cup.memberships m where m.church_id=ch and m.user_id<>me) end,
   'groups',(select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'mine',g.owner_id=me,'league',g.competition_opt_in,
     'linked',t.group_id is not null,'pending',r.group_id is not null,'protocol',left(r.id::text,12),'coordinator',coord.label,'owner',lead.label,
     'count',(select count(*) from public.reading_group_members gm where gm.group_id=g.id)) order by g.name,g.id)
     from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
     left join lab_cup.team_requests r on r.group_id=g.id
     left join lab_cup.memberships coord on coord.user_id=t.coordinator_id and coord.church_id=ch
     left join lab_cup.memberships lead on lead.user_id=g.owner_id and lead.church_id=ch
     where g.id in(select lab_cup.managed_groups()))
  );
 elsif p_action='church_find' then
  if length(title) not between 2 and 100 then raise exception 'Digite pelo menos duas letras.'; end if;
  return coalesce((select jsonb_agg(z) from (select id,name from lab_cup.churches where verified and strpos(lower(name),lower(title))>0 order by name limit 30) z),'[]'::jsonb);
 elsif p_action='church_request' then
  if ch is not null or length(person) not between 2 and 60 or person ~ '[@[:cntrl:]]' then raise exception 'Verifique sua igreja e o nome de apresentação.'; end if;
  if target is null then
   if length(title) not between 2 and 100 or title ~ '[@[:cntrl:]]' then raise exception 'Informe a igreja e a cidade.'; end if;
   insert into lab_cup.church_requests(applicant,proposed_name,label) values(me,title,person);
  else
   if not exists(select 1 from lab_cup.churches where id=target and verified) then raise exception 'Igreja indisponível.'; end if;
   insert into lab_cup.church_requests(applicant,church_id,label) values(me,target,person);
  end if;
 elsif p_action='church_cancel' then
  delete from lab_cup.church_requests where applicant=me;
 elsif p_action='church_review' then
  select * into req from lab_cup.church_requests where id=target for update;
  if not found or req.applicant=me then raise exception 'Pedido indisponível.'; end if;
  if req.church_id is null then
   if not is_admin then raise exception 'Verificação restrita à administração.'; end if;
   if p_data->'approve'='true'::jsonb then
    insert into lab_cup.churches(name,verified) values(req.proposed_name,true) returning id into ch;
    insert into lab_cup.memberships(user_id,church_id,role,label) values(req.applicant,ch,'pastor',req.label);
   end if;
  else
   if my_role is distinct from 'pastor' or req.church_id is distinct from ch then raise exception 'Acesso restrito ao gestor.'; end if;
   if p_data->'approve'='true'::jsonb then
    insert into lab_cup.memberships(user_id,church_id,role,label) values(req.applicant,ch,'member',req.label);
   end if;
  end if;
  delete from lab_cup.church_requests where id=target;
 elsif p_action='church_leave' then
  if ch is null then raise exception 'Nenhum vínculo ativo.'; end if;
  perform 1 from lab_cup.churches where id=ch for update;
  if my_role='pastor' and not exists(select 1 from lab_cup.memberships where church_id=ch and role='pastor' and user_id<>me) then
   raise exception 'Nomeie outro gestor antes de sair.';
  end if;
  if exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=me) then
   raise exception 'Desvincule seus GCs da igreja antes de sair.';
  end if;
  delete from lab_cup.memberships where user_id=me;
 elsif p_action='church_available' then
  update lab_cup.memberships set available=coalesce(p_data->'available'='true'::jsonb,false) where user_id=me and church_id=ch;
  if not found then raise exception 'Nenhum vínculo ativo.'; end if;
 elsif p_action='church_role' then
  if my_role is distinct from 'pastor' or requested is null or requested not in ('member','coordinator','pastor','remove') then raise exception 'Função indisponível.'; end if;
  select * into other from lab_cup.memberships where church_id=ch and handle=target and user_id<>me and role<>'pastor' for update;
  if not found then raise exception 'Participante indisponível.'; end if;
  if requested in ('coordinator','pastor') and not other.available then raise exception 'Peça que a pessoa aceite receber uma função em Minha igreja.'; end if;
  if requested='remove' and exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=other.user_id)
   then raise exception 'Desvincule os GCs do líder primeiro.'; end if;
  if requested<>'coordinator' then
   update lab_cup.teams set coordinator_id=null where church_id=ch and coordinator_id=other.user_id;
  end if;
  if requested='remove' then
   delete from lab_cup.memberships where user_id=other.user_id;
  else
   if requested='member' and exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where g.owner_id=other.user_id and t.church_id=ch) then requested:='leader'; end if;
   update lab_cup.memberships set role=requested,available=false where user_id=other.user_id;
  end if;
 elsif p_action='church_create' then
  if jsonb_typeof(p_data->'names') is distinct from 'array' then raise exception 'Informe os nomes.'; end if;
  if jsonb_array_length(p_data->'names') not between 1 and (case when my_role='pastor' then 250 else 1 end)
     or exists(select 1 from jsonb_array_elements_text(p_data->'names') n where n is null or n ~ '[@[:cntrl:]]' or length(btrim(n)) not between 2 and 100)
     or exists(select 1 from jsonb_array_elements_text(p_data->'names') n group by lower(btrim(n)) having count(*)>1) then
    raise exception 'Use nomes diferentes com 2 a 100 caracteres. Só o gestor pode criar vários GCs.'; end if;
  for title in select btrim(n) from jsonb_array_elements_text(p_data->'names') n loop
   if exists(select 1 from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
     where (g.owner_id=me or t.church_id=ch) and lower(g.name)=lower(title)) then raise exception 'Já existe um GC com esse nome.'; end if;
   insert into public.reading_groups(name,owner_id) values(title,me) returning id into grp;
   if my_role='pastor' then insert into lab_cup.teams(group_id,church_id) values(grp,ch); end if;
  end loop;
 elsif p_action='church_link' then
  if ch is null or not exists(select 1 from public.reading_groups where id=grp and owner_id=me)
   or exists(select 1 from lab_cup.teams where group_id=grp) then raise exception 'Vínculo indisponível.'; end if;
  if my_role='pastor' then insert into lab_cup.teams(group_id,church_id) values(grp,ch);
  else insert into lab_cup.team_requests(applicant,group_id,church_id) values(me,grp,ch); end if;
 elsif p_action='church_unlink' then
  if ch is null or (my_role<>'pastor' and not exists(select 1 from public.reading_groups where id=grp and owner_id=me)) then raise exception 'Vínculo indisponível.'; end if;
  delete from lab_cup.team_requests where church_id=ch and group_id=grp;
  delete from lab_cup.teams where church_id=ch and group_id=grp;
  select owner_id into owner_uid from public.reading_groups where id=grp;
  if not exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=owner_uid)
   then update lab_cup.memberships set role='member' where church_id=ch and user_id=owner_uid and role='leader'; end if;
 elsif p_action='church_link_review' then
  if my_role is distinct from 'pastor' then raise exception 'Acesso restrito ao gestor.'; end if;
  select * into link_req from lab_cup.team_requests where id=target and church_id=ch for update;
  if not found then raise exception 'Pedido indisponível.'; end if;
  if p_data->'approve'='true'::jsonb then
   if not exists(select 1 from public.reading_groups where id=link_req.group_id and owner_id=link_req.applicant) then raise exception 'Liderança alterada.'; end if;
   insert into lab_cup.teams(group_id,church_id) values(link_req.group_id,ch);
   update lab_cup.memberships set role='leader' where user_id=link_req.applicant and role='member' and church_id=ch;
  end if;
  delete from lab_cup.team_requests where id=target;
 elsif p_action='church_coord' then
  if my_role is distinct from 'pastor' then raise exception 'Acesso restrito ao gestor.'; end if;
  if target is not null then
   select user_id into owner_uid from lab_cup.memberships where church_id=ch and role='coordinator' and handle=target for update;
   if not found then raise exception 'Escolha um coordenador da igreja.'; end if;
  end if;
  update lab_cup.teams set coordinator_id=owner_uid where group_id=grp and church_id=ch;
  if not found then raise exception 'GC indisponível.'; end if;
 elsif p_action='church_leader' then
  if my_role is distinct from 'pastor' or not exists(select 1 from lab_cup.teams where group_id=grp and church_id=ch) then raise exception 'Acesso restrito ao gestor.'; end if;
  select * into other from lab_cup.memberships where church_id=ch and handle=target and user_id<>me for update;
  if not found then raise exception 'Escolha um membro da igreja.'; end if;
  if not other.available then raise exception 'Peça que a pessoa aceite receber uma função em Minha igreja.'; end if;
  -- Existing groups are never taken from another leader.
  update public.reading_groups set owner_id=other.user_id where id=grp and owner_id=me;
  if not found then raise exception 'Apenas o proprietário pode transferir a liderança.'; end if;
  insert into public.reading_group_members(group_id,user_id,role) values(grp,other.user_id,'leader')
   on conflict(group_id,user_id) do update set role='leader';
  delete from public.reading_group_members where group_id=grp and user_id=me;
  update lab_cup.memberships set role=case when role='member' then 'leader' else role end,available=false where user_id=other.user_id;
  delete from lab_cup.gc_links where group_id=grp;
  update public.reading_group_invites set invite_token=gen_random_uuid(),created_at=now() where group_id=grp;
 elsif p_action in ('church_invite','church_revoke') then
  if not exists(select 1 from public.reading_groups where id=grp and owner_id=me for update) then raise exception 'Apenas o líder pode gerar convites.'; end if;
  delete from lab_cup.gc_links where group_id=grp;
  if p_action='church_invite' then
   insert into lab_cup.gc_links(group_id,issuer) values(grp,me)
    returning jsonb_build_object('token',token,'expires',expires_at) into res;
   return res;
  end if;
 elsif p_action in ('church_preview','church_accept') then
  select g.id,jsonb_build_object('name',g.name,'church',c.name) into grp,res
   from lab_cup.gc_links i join public.reading_groups g on g.id=i.group_id and g.owner_id=i.issuer
   left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified
   where i.token=token_in and i.expires_at>clock_timestamp() for share of i;
  if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
  if p_action='church_preview' then return res; end if;
  insert into public.reading_group_members(group_id,user_id,role) values(grp,me,'member') on conflict(group_id,user_id) do nothing;
 else
  raise exception 'Ação não reconhecida.';
 end if;
 return jsonb_build_object('ok',true);
end
$$;

-- The competition ledger is a projection of verified events, never client XP.
-- V1 completed_days increments only on a complete São Paulo calendar day;
-- V2 completion is timestamped by the server and can be late. Count each
-- component at most once per local date, even across restarts and V1/V2.
create or replace function lab_cup.daily(p_start date,p_end date)
returns table(user_id uuid,day date,points int,reading int,on_time int,study int,video int,correct int)
language sql stable security invoker set search_path='' as $day$
 with bounds as (
   select p_start lo, least(p_end,(statement_timestamp() at time zone 'America/Sao_Paulo')::date) hi
   where p_end is not null and p_start is not null
 ), span as (
   select b.*, b.lo::timestamp at time zone 'America/Sao_Paulo' t0,
          (b.hi+1)::timestamp at time zone 'America/Sao_Paulo' t1
   from bounds b where b.lo<=b.hi
 ), events(uid,d,read_flag,punctual,study_flag,video_flag,hits) as (
   select r.user_id,r.started_on+i.n,1,1,0,0,0
   from public.lab_game_runs r cross join span s
   cross join lateral generate_series(greatest(0,s.lo-r.started_on),
      least(r.completed_days-1,s.hi-r.started_on)) as i(n)
   where r.completed_days>0 and r.started_on<=s.hi and r.started_on+r.completed_days>s.lo
   union all
   select r.user_id,(st.completed_at at time zone 'America/Sao_Paulo')::date,1,
      (st.late_penalty=0 and st.completed_at<=st.activated_at+interval '24 hours')::int,0,0,0
   from public.lab_v2_stages st join public.lab_v2_runs r on r.id=st.run_id
   join span s on st.completed_at>=s.t0 and st.completed_at<s.t1
   union all
   select r.user_id,(a.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,1,0,0
   from public.lab_v2_study_rewards a join public.lab_v2_runs r on r.id=a.run_id
   join span s on a.confirmed_at>=s.t0 and a.confirmed_at<s.t1
   union all
   select r.user_id,(a.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,0,1,0
   from public.lab_v2_video_rewards a join public.lab_v2_runs r on r.id=a.run_id
   join span s on a.confirmed_at>=s.t0 and a.confirmed_at<s.t1
   union all
   select a.user_id,(a.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,0,1,0
   from public.lab_game_video_rewards a
   join span s on a.confirmed_at>=s.t0 and a.confirmed_at<s.t1
   union all
   select q.user_id,q.day,0,0,0,0,q.correct
   from lab_cup.quiz_results q join span s on q.day between s.lo and s.hi
 ), totals as (
   select uid,d,max(read_flag) x,max(punctual) y,max(study_flag) z,max(video_flag) v,max(hits) h
   from events group by uid,d
 )
 select uid,d,100*x+20*y+15*z+10*v+5*h+case when h=5 then 10 else 0 end,x,y,z,v,h from totals
$day$;

-- Snapshot with a common start date across simultaneous competitions. Only
-- current, explicitly enrolled players count; revocation removes scores and
-- account deletion clears the user reference, never shrinking the denominator.
create table lab_cup.lineups (
 kind text not null check(kind in ('gc','church')),
 entity uuid not null, starts date not null, opens date not null check(opens>=starts),
 gc uuid references public.reading_groups(id) on delete cascade,
 church uuid references lab_cup.churches(id) on delete cascade,
 check ((kind='gc' and gc is not null and gc=entity and church is null)
     or (kind='church' and church is not null and church=entity and gc is null)),
 primary key (kind,starts,entity)
);
create index cup_lineups_gc_idx on lab_cup.lineups(gc);
create index cup_lineups_church_idx on lab_cup.lineups(church);
create table lab_cup.slots (
 kind text not null, starts date not null, entity uuid not null,
 uid uuid references lab_cup.players(user_id) on delete set null,
 foreign key (kind,starts,entity) references lab_cup.lineups(kind,starts,entity) on delete cascade,
 unique (kind,starts,entity,uid)
);
create index cup_slots_uid_idx on lab_cup.slots(uid);
alter table lab_cup.slots enable row level security;
alter table lab_cup.lineups enable row level security;
revoke all on lab_cup.slots,lab_cup.lineups from public,anon,authenticated;

create or replace function lab_cup.entrants(p_kind text,p_end date)
returns table(entity uuid,uid uuid,joined date)
language sql stable security invoker set search_path='' as $entrants$
 with affiliations as (
   select m.group_id entity,m.user_id uid,m.joined_at
   from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
   where p_kind='gc' and g.competition_opt_in
   union all
   select m.church_id,m.user_id,m.joined_at from lab_cup.memberships m
   join lab_cup.churches c on c.id=m.church_id where p_kind='church' and c.verified
 )
 select a.entity,a.uid,(greatest(a.joined_at,p.joined_at) at time zone 'America/Sao_Paulo')::date
 from affiliations a join lab_cup.players p on p.user_id=a.uid
 where p.active and greatest(a.joined_at,p.joined_at)<(p_end+1)::timestamp at time zone 'America/Sao_Paulo'
$entrants$;

create or replace function lab_cup.collective(p_start date,p_end date,p_kind text)
returns table(entity_id uuid,score numeric,members int,readers int,participation numeric,streak numeric,accuracy numeric,studies numeric)
language plpgsql volatile security invoker set search_path='' as $collective$
declare
 last_day date:=least(p_end,(statement_timestamp() at time zone 'America/Sao_Paulo')::date);
begin
 if p_kind is null or p_kind not in ('church','gc') or p_start is null or p_end is null or last_day<p_start then return; end if;
 -- Freeze the eligible opening roster on first calculation. For a group
 -- that did not yet have 3 players, its opening day is its third enrolment
 -- date. All who enrolled that day before the first snapshot can compete.
 with candidates as materialized (
   select e.*,row_number() over(partition by e.entity order by e.joined,e.uid) as seq
   from lab_cup.entrants(p_kind,last_day) e
   where p_start<>lab_cup.start_day('all',last_day)
     and not exists (select 1 from lab_cup.lineups l where l.kind=p_kind and l.starts=p_start and l.entity=e.entity)
 ), inserted as (
   insert into lab_cup.lineups(kind,starts,entity,opens,gc,church)
   select p_kind,p_start,c.entity,greatest(p_start,c.joined),
      case when p_kind='gc' then c.entity end,case when p_kind='church' then c.entity end
   from candidates c where c.seq=3 order by c.entity
   on conflict do nothing returning entity,opens
 )
 insert into lab_cup.slots(kind,starts,entity,uid)
 select p_kind,p_start,i.entity,c.uid from inserted i
 join candidates c on c.entity=i.entity and c.joined<=i.opens;

 -- Include everyone who joined on opening day, even if the ranking was
 -- opened earlier that same day. Later enrolments wait for the next period.
 insert into lab_cup.slots(kind,starts,entity,uid)
 select p_kind,p_start,l.entity,e.uid from lab_cup.lineups l
 join lab_cup.entrants(p_kind,last_day) e on e.entity=l.entity and e.joined<=l.opens
 where l.kind=p_kind and l.starts=p_start and l.opens=lab_cup.today()
 order by l.entity,e.uid on conflict do nothing;
 return query
 with entrants as materialized (
    select * from lab_cup.entrants(p_kind,last_day)
 ), roster as (
    select l.entity,l.opens,e.uid
    from lab_cup.lineups l join lab_cup.slots s using(kind,starts,entity)
    left join entrants e on e.entity=l.entity and e.uid=s.uid and e.joined<=l.opens
    where l.kind=p_kind and l.starts=p_start and l.opens<=last_day
    union all
    -- Smaller groups appear only to managers. The public board requires 3.
    -- Lifetime statistics have no next season, so use all eligible members
    -- with their respective enrolment dates instead of freezing indefinitely.
    select e.entity,greatest(p_start,e.joined),e.uid
    from entrants e where not exists (
      select 1 from lab_cup.lineups l where l.kind=p_kind and l.starts=p_start and l.entity=e.entity
    )
 ), size_by_team as (
    select r.entity,sum(last_day-r.opens+1)::numeric opportunities,count(r.uid)::int enrolled
    from roster r group by r.entity
 ), results as (
    select r.entity,r.uid,d.day,d.reading,d.study,d.correct,
      d.day-(count(*) filter(where d.reading=1) over(partition by r.entity,r.uid order by d.day))::int as island
    from roster r join lab_cup.daily(p_start,last_day) d on d.user_id=r.uid and d.day>=r.opens
 ), chains as (
    select a.entity,a.uid,a.island,sum(a.reading) n,sum(a.correct) hits,sum(a.study) learned
    from results a group by a.entity,a.uid,a.island
 ), by_person as (
    select a.entity,a.uid,sum(a.n) n,max(a.n) longest,sum(a.hits) hits,sum(a.learned) learned
    from chains a group by a.entity,a.uid
 ), measures as (
    select s.entity,s.enrolled,(count(a.uid) filter(where a.n>0))::int readers_count,
      100*coalesce(sum(a.n),0)/s.opportunities r,
      100*coalesce(sum(a.longest),0)/s.opportunities c,
      20*coalesce(sum(a.hits),0)/s.opportunities q,
      100*coalesce(sum(a.learned),0)/s.opportunities t
    from size_by_team s left join by_person a on a.entity=s.entity
    where s.enrolled>0 group by s.entity,s.enrolled,s.opportunities
 )
 select m.entity,round(.50*m.r+.25*m.c+.15*m.q+.10*m.t,2),
   m.enrolled,m.readers_count,round(m.r,2),round(m.c,2),round(m.q,2),round(m.t,2)
 from measures m;
end
$collective$;
revoke all on function lab_cup.daily(date,date),lab_cup.entrants(text,date),lab_cup.collective(date,date,text) from public,anon,authenticated;

-- Only the internal dispatcher can execute these functions. No direct table grants.
create table lab_cup.question_bank (
 chapter text not null, ref text primary key, prompt text not null,
 correct text not null, others text[] not null check(cardinality(others)=3), reason text not null
);
insert into lab_cup.question_bank values
 ('1:1','Gênesis 1:3','O que Deus ordenou que houvesse no começo do primeiro dia?','Luz',array['Chuva','Vegetação','Peixes'],'A luz surge quando Deus fala, antes da criação dos luminares.'),
 ('1:1','Gênesis 1:5','Como Deus chamou a luz?','Dia',array['Céu','Mar','Terra'],'Deus separou a luz das trevas e chamou a luz de dia.'),
 ('1:1','Gênesis 1:8','Que nome Deus deu ao firmamento?','Céu',array['Noite','Dia','Terra'],'O firmamento separava as águas e recebeu o nome de céu.'),
 ('1:1','Gênesis 1:11–13','Em que dia surgiu a vegetação?','Terceiro',array['Primeiro','Segundo','Quinto'],'Depois de reunir as águas, Deus fez aparecer a porção seca e a vegetação.'),
 ('1:1','Gênesis 1:14–19','Em qual dia foram feitos os luminares?','Quarto',array['Segundo','Terceiro','Sexto'],'No quarto dia os luminares foram postos no céu para marcar dias, anos e estações.'),
 ('1:1','Gênesis 1:20–23','Quais seres vivos aparecem no quinto dia?','Aves e seres aquáticos',array['Seres humanos','Animais terrestres','Plantas e árvores'],'No quinto dia as águas se enchem de vida e as aves voam pelo céu.'),
 ('1:1','Gênesis 1:27','À imagem de quem o ser humano foi criado?','De Deus',array['Dos anjos','Dos animais','Dos astros'],'Homem e mulher foram criados à imagem de Deus.'),
 ('1:1','Gênesis 1:31','Como Deus avaliou tudo o que havia feito?','Muito bom',array['Incompleto','Sem forma','Indefinido'],'No final do sexto dia Deus contempla a criação em seu conjunto.'),
 ('19:1','Salmos 1:2','Em que o justo medita dia e noite?','Na lei do Senhor',array['Na riqueza','No conselho dos ímpios','Nas guerras'],'O salmo associa a felicidade ao prazer na lei do Senhor.'),
 ('19:1','Salmos 1:3','A que é comparada a pessoa que medita na lei do Senhor?','A uma árvore junto às águas',array['A uma pedra no deserto','A uma ave no céu','A uma nuvem'],'A árvore bem irrigada produz fruto no tempo certo.'),
 ('19:1','Salmos 1:4','Qual imagem representa a instabilidade dos ímpios?','A palha levada pelo vento',array['Uma rocha firme','Uma árvore frutífera','Um rio profundo'],'O salmo contrasta a palha sem raízes com uma árvore bem plantada.'),
 ('43:1','João 1:6–8','Quem foi enviado para dar testemunho da luz?','João',array['Pedro','Tiago','Filipe'],'João testemunhou da luz para que outros cressem.'),
 ('43:1','João 1:14','O que aconteceu com o Verbo?','Fez-se carne',array['Tornou-se pedra','Escondeu-se no monte','Deixou de existir'],'O evangelista descreve a presença do Verbo entre os seres humanos.'),
 ('43:1','João 1:29','Qual título João usa ao ver Jesus aproximar-se?','Cordeiro de Deus',array['Filho de Davi','Bom Pastor','Pão da vida'],'João apresenta Jesus como aquele que tira o pecado do mundo.'),
 ('43:1','João 1:40–42','Quem levou Simão Pedro até Jesus?','André',array['Filipe','Natanael','Tomé'],'André contou a seu irmão que havia encontrado o Messias e o levou a Jesus.');

create table lab_cup.quiz_sessions(
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null, round_no int not null default 1, correct int not null default 0,
 question jsonb, review jsonb, used text[] not null default '{}', primary key(user_id,day)
);
create table lab_cup.matches(
 id uuid primary key default gen_random_uuid(),
 host uuid not null references auth.users(id) on delete cascade,
 guest uuid not null references auth.users(id) on delete cascade,
 scope text not null, period text not null, start_day date not null, context_id uuid,
 live boolean not null, status text not null default 'offered',
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
 round_no int not null default 1, question jsonb, review jsonb, used text[] not null default '{}',
 host_pick int, guest_pick int, winner uuid, check(host<>guest)
);
create unique index cup_pair on lab_cup.matches(least(host,guest),greatest(host,guest),scope,period,start_day,context_id) nulls not distinct;
create index cup_host on lab_cup.matches(host,created_at desc);
create index cup_guest on lab_cup.matches(guest,created_at desc);

create function lab_cup.read_ids(who uuid) returns table(chapter text,read_at timestamptz)
language sql stable set search_path='' as $$
 select c.chapter_id,max(c.confirmed_at) from (
  select a.chapter_id,a.confirmed_at from public.lab_game_chapter_checks a join public.lab_game_runs r on r.id=a.run_id where r.user_id=who
  union all
  select a.chapter_id,a.confirmed_at from public.lab_v2_chapter_checks a join public.lab_v2_runs r on r.id=a.run_id where r.user_id=who
 ) c group by c.chapter_id
$$;

-- Use actual confirmed chapters only. New readings first, or the intersection for a match.
create function lab_cup.make_question(a uuid,b uuid,used_refs text[]) returns jsonb
language plpgsql volatile set search_path='' as $$
declare
 chapters text[]; item record; passage record; token text; choices text[]; words text[];
 books constant text[]:=array['Gênesis','Êxodo','Levítico','Números','Deuteronômio','Josué','Juízes','Rute','1 Samuel','2 Samuel','1 Reis','2 Reis','1 Crônicas','2 Crônicas','Esdras','Neemias','Ester','Jó','Salmos','Provérbios','Eclesiastes','Cântico dos Cânticos','Isaías','Jeremias','Lamentações','Ezequiel','Daniel','Oseias','Joel','Amós','Obadias','Jonas','Miqueias','Naum','Habacuque','Sofonias','Ageu','Zacarias','Malaquias','Mateus','Marcos','Lucas','João','Atos','Romanos','1 Coríntios','2 Coríntios','Gálatas','Efésios','Filipenses','Colossenses','1 Tessalonicenses','2 Tessalonicenses','1 Timóteo','2 Timóteo','Tito','Filemom','Hebreus','Tiago','1 Pedro','2 Pedro','1 João','2 João','3 João','Judas','Apocalipse'];
begin
 select array_agg(x.chapter order by x.read_at desc) into chapters from (
  select r.chapter,r.read_at from lab_cup.read_ids(a) r
  where b is null or r.chapter in(select z.chapter from lab_cup.read_ids(b) z)
  order by r.read_at desc limit 12
 ) x;
 if chapters is null then raise exception 'É preciso ter uma leitura confirmada em comum.'; end if;
 select q.ref,q.prompt,q.correct,q.others,q.reason into item from lab_cup.question_bank q
 where q.chapter=any(chapters[1:4]) and q.ref<>all(used_refs) order by random() limit 1;
 if not found then
  -- Missing-word questions cover the entire canon. ALM1911 only. No external service.
  for passage in
   select v.verse_text, books[split_part(v.chapter_id,':',1)::int]||' '||split_part(v.chapter_id,':',2)||':'||v.verse_number as ref
   from public.lab_bible_verses v where v.edition='ALM1911' and v.chapter_id=any(chapters)
    and char_length(v.verse_text) between 32 and 225
   order by (array_position(chapters,v.chapter_id)>4),random() limit 80
  loop
   continue when passage.ref=any(used_refs);
   select array_agg(distinct lower(w)) into words from regexp_split_to_table(passage.verse_text,'[^[:alpha:]]+') as w
   where length(w)>=4 and lower(w) not in ('para','como','porque','onde','também','pois','esta','este','ainda','sobre','mais','assim','quando','pelo','pela','esse','essa');
   continue when coalesce(cardinality(words),0)=0;
   token:=words[1+floor(random()*cardinality(words))::int];
   select array_agg(s.w) into choices from (
    select w from unnest(array['altar','nuvem','reino','caminho','terra','fruto','fogo','justiça','povo','tempo','lugar','nome','cidade','livro','filhos','homens','povos','montes','rios','mãos','dias','céus']) as w
    where w<>all(words) order by (right(w,1)=right(token,1)) desc,random() limit 3
   ) s;
   continue when coalesce(cardinality(choices),0)<>3;
   select passage.ref as ref,'Complete o versículo na Almeida 1911. “'||regexp_replace(passage.verse_text,'\m'||token||'\M','____','gi')||'”' as prompt, token as correct, choices as others,
    'A palavra que completa o texto é “'||token||'”. Confira o versículo. “'||passage.verse_text||'”' as reason into item;
   exit;
  end loop;
 end if;
 if item.correct is null then raise exception 'Não há outras perguntas disponíveis para estas leituras.'; end if;
 select array_agg(w order by random()) into choices from unnest(array_append(item.others,item.correct)) w;
 return jsonb_build_object('key',gen_random_uuid(),'ref',item.ref,'prompt',item.prompt,'options',choices,
  'answer',array_position(choices,item.correct)-1,'why',item.reason);
end $$;

create function lab_cup.tied(a uuid,b uuid,sc text,per text,ctx uuid,dt date)
returns boolean language plpgsql stable set search_path='' as $$
begin
 return (with podium as materialized (
  select x.entity_id,x.place,x.score from lab_cup.board(sc,per,ctx,dt) x
  where x.entity_id in(a,b) and x.place<=3 and x.score>0
 )
 select count(*)=2 and min(score)=max(score) and min(place)=max(place) from podium);
end $$;

create function lab_cup.duels(p_action text,p_data jsonb) returns jsonb
language plpgsql volatile set search_path='' as $$
declare
 me uuid:=auth.uid(); dt date:=(now() at time zone 'America/Sao_Paulo')::date;
 q lab_cup.quiz_sessions%rowtype; m lab_cup.matches%rowtype;
 page_no int:=greatest(0,least(9999,coalesce((p_data->>'page')::int,0)));
 other uuid; mine boolean; picked int; right_pick int; games jsonb; public_status text;
begin
 if me is null or not exists(select 1 from lab_cup.players where user_id=me and active) then
  raise exception 'Ative sua participação nos campeonatos para jogar.';
 end if;
 if p_action='duel_home' then
  select coalesce(jsonb_agg(t.item),'[]'::jsonb) into games from (
   select jsonb_build_object('id',g.id,'name',coalesce(p.alias,'Participante'),
    'status',case when p.user_id is null then 'void' when g.status in ('offered','playing') and g.expires_at<=now() then 'expired' else g.status end,
    'mine',g.host=me,'live',g.live,'scope',g.scope,'period',g.period,'won',g.winner=me) item
   from lab_cup.matches g left join lab_cup.players p on p.user_id=case when g.host=me then g.guest else g.host end and p.active
   where me in (g.host,g.guest) order by (g.status in ('offered','playing') and g.expires_at>now()) desc,g.created_at desc,g.id
   limit 4 offset page_no*4
  ) t;
  return jsonb_build_object('games',games,'total',(select count(*) from lab_cup.matches g where me in(g.host,g.guest)),
   'pending',(select count(*) from lab_cup.matches g where g.guest=me and g.status='offered' and g.expires_at>now()),
   'quizDone',exists(select 1 from lab_cup.quiz_results where user_id=me and day=dt),
   'correct',(select correct from lab_cup.quiz_results where user_id=me and day=dt));
 end if;
 if p_action in ('duel_mark','duel_answer') then
  picked:=(p_data->>'pick')::int;
  if picked is null or picked not between 0 and 3 then raise exception 'Escolha uma das quatro opções.'; end if;
 end if;
 if p_action in ('duel_quiz','duel_mark') then
  if not exists(select 1 from lab_cup.daily(dt,dt) d where d.user_id=me and d.reading=1) then
   raise exception 'Conclua a leitura de hoje para liberar as cinco perguntas.';
  end if;
  insert into lab_cup.quiz_sessions(user_id,day) values(me,dt) on conflict do nothing;
  select * into strict q from lab_cup.quiz_sessions where user_id=me and day=dt for update;
  if p_action='duel_mark' then
   if q.question is null or (q.question->>'key') is distinct from (p_data->>'key') then raise exception 'Pergunta já respondida ou expirada.'; end if;
   right_pick:=(q.question->>'answer')::int;
   q.correct:=q.correct+(picked=right_pick)::int;
   q.used:=array_append(q.used,q.question->>'ref');
   q.review:=jsonb_build_object('right',picked=right_pick,'ref',q.question->>'ref','answer',q.question->'options'->>right_pick,'why',q.question->>'why');
   q.round_no:=q.round_no+1;
   q.question:=null;
   if q.round_no=6 then
    insert into lab_cup.quiz_results(user_id,day,correct) values(me,dt,q.correct);
   end if;
  elsif q.question is null and q.round_no<=5 then
   q.question:=lab_cup.make_question(me,null,q.used);
  end if;
  update lab_cup.quiz_sessions set question=q.question,review=q.review,round_no=q.round_no,correct=q.correct,used=q.used where user_id=me and day=dt;
  return jsonb_build_object('status','quiz','round',q.round_no,'correct',q.correct,'review',q.review,'question',q.question-'answer'-'why');
 end if;
 if p_action='duel_offer' then
  m.host:=me; m.guest:=(select user_id from lab_cup.players where public_id=(p_data->>'opponent')::uuid and active); m.scope:=p_data->>'scope'; m.period:=p_data->>'period';
  m.context_id:=(p_data->>'context')::uuid; m.start_day:=(p_data->>'start')::date;
  if m.scope is null or m.scope not in('world','country','state','city','church','gc') or
    (m.scope in('church','gc'))<>(m.context_id is not null) or m.period is null or m.period not in('day','week','month','quarter','year','all') or
    m.start_day is distinct from lab_cup.start_day(m.period) or m.guest is null or m.guest=me
   then raise exception 'Disputa inválida.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,42));
  if (select count(*) from lab_cup.matches g where g.host=me and g.created_at>now()-interval '24 hours')>=10 then
   raise exception 'Limite diário de dez convites atingido.';
  end if;
  if lab_cup.tied(me,m.guest,m.scope,m.period,m.context_id,m.start_day) is not true then raise exception 'É necessário um empate válido no pódio.'; end if;
  insert into lab_cup.matches(host,guest,scope,period,start_day,context_id,live)
   values(me,m.guest,m.scope,m.period,m.start_day,m.context_id,coalesce((p_data->>'live')::boolean,false))
   on conflict do nothing returning * into m;
  if not found then raise exception 'Já existe uma disputa entre vocês nesta classificação.'; end if;
 elsif p_action in ('duel_show','duel_accept','duel_decline','duel_answer') then
  select * into m from lab_cup.matches where id=(p_data->>'id')::uuid and me in(host,guest) for update;
  if not found then raise exception 'Duelo indisponível.'; end if;
 else raise exception 'Operação de duelo inválida.';
 end if;
 mine:=m.host=me;
 other:=case when mine then m.guest else m.host end;
 if not exists(select 1 from lab_cup.players where user_id=other and active) then raise exception 'Duelo indisponível.'; end if;
 if m.status in ('offered','playing') and m.expires_at<=now() then m.status:='expired';
 elsif p_action='duel_accept' then
  if mine or m.status<>'offered' then raise exception 'Convite indisponível.'; end if;
  if not lab_cup.tied(me,other,m.scope,m.period,m.context_id,m.start_day) then m.status:='void';
  else
   m.status:='playing'; m.question:=lab_cup.make_question(me,other,m.used);
   m.expires_at:=now()+case when m.live then interval '1 hour' else interval '24 hours' end;
  end if;
 elsif p_action='duel_decline' then
  if m.status<>'offered' then raise exception 'Convite indisponível.'; end if;
  m.status:='declined';
 elsif p_action='duel_answer' then
  if m.status<>'playing' or m.question is null or (m.question->>'key') is distinct from (p_data->>'key')
    or (mine and m.host_pick is not null) or (not mine and m.guest_pick is not null)
    then raise exception 'Esta rodada já recebeu sua resposta ou foi encerrada.'; end if;
  if mine then m.host_pick:=picked; else m.guest_pick:=picked; end if;
  if m.host_pick is not null and m.guest_pick is not null then
   right_pick:=(m.question->>'answer')::int;
   m.review:=jsonb_build_object('hostRight',m.host_pick=right_pick,'guestRight',m.guest_pick=right_pick,
    'ref',m.question->>'ref','answer',m.question->'options'->>right_pick,'why',m.question->>'why');
   m.used:=array_append(m.used,m.question->>'ref'); m.question:=null;
   if not lab_cup.tied(me,other,m.scope,m.period,m.context_id,m.start_day) then m.status:='void';
   elsif (m.host_pick=right_pick)<>(m.guest_pick=right_pick) then
    m.status:='done';
    m.winner:=case when m.host_pick=right_pick then m.host else m.guest end;
    insert into lab_cup.duel_wins(winner,loser,scope,period,start_day,context_id)
     values(m.winner,case when m.winner=m.host then m.guest else m.host end,m.scope,m.period,m.start_day,m.context_id);
   else
    m.round_no:=m.round_no+1;
    begin
     m.question:=lab_cup.make_question(me,other,m.used);
    exception when raise_exception then m.status:='draw'; end;
   end if;
   m.host_pick:=null; m.guest_pick:=null;
  end if;
 end if;
 if p_action not in('duel_offer','duel_show') then
  update lab_cup.matches set status=m.status,round_no=m.round_no,question=m.question,review=m.review,used=m.used,
   host_pick=m.host_pick,guest_pick=m.guest_pick,expires_at=m.expires_at,winner=m.winner where id=m.id;
 end if;
 public_status:=case when m.status='playing' and (case when mine then m.host_pick else m.guest_pick end) is not null then 'waiting' else m.status end;
 return jsonb_build_object('id',m.id,'status',public_status,'mine',mine,'name',(select alias from lab_cup.players where user_id=other),
  'won',m.winner=me,'live',m.live,'expires',m.expires_at,'scope',m.scope,'period',m.period,
  'round',m.round_no,'review',m.review,'question',case when public_status='playing' then m.question-'answer'-'why' end);
end $$;

-- The caller cannot supply a user, region, score, date range or arbitrary group.
create function lab_cup.board(p_scope text,p_period text,p_context uuid,p_start date)
returns table(entity_id uuid,label text,score numeric,place bigint,days bigint,members int,rate numeric)
language plpgsql volatile set search_path='' as $$
declare
 me uuid:=auth.uid(); player lab_cup.players; finish date:=lab_cup.ends(p_period,p_start);
begin
 if me is null or p_start is null or p_start>finish or lab_cup.start_day(p_period,p_start) is distinct from p_start then
  raise exception 'Temporada inválida.';
 end if;
 select * into player from lab_cup.players where user_id=me and active;
 if p_scope in ('church','church_teams','coord') and not exists(
  select 1 from lab_cup.memberships m where m.user_id=me and m.church_id=p_context)
 then raise exception 'Entre na igreja para ver esta classificação.'; end if;
 if p_scope='gc' and not exists(select 1 from public.reading_group_members r where r.group_id=p_context and r.user_id=me)
 then raise exception 'Escolha um GC do qual participa.'; end if;
 if p_scope in ('teams','churches','church_teams','coord') then
  return query
  with pool as materialized (
    select c.entity_id,case when p_scope='churches' then h.name else g.name end::text title,c.score,c.members,c.participation
    from lab_cup.collective(p_start,finish,case when p_scope='churches' then 'church' else 'gc' end) c
    left join lab_cup.churches h on p_scope='churches' and h.id=c.entity_id and h.verified
    left join public.reading_groups g on p_scope<>'churches' and g.id=c.entity_id and g.competition_opt_in
    left join lab_cup.teams t on t.group_id=g.id
    where c.members>=3 and case p_scope when 'churches' then h.id is not null
      when 'teams' then g.id is not null and (t.group_id is null or exists(select 1 from lab_cup.churches ch where ch.id=t.church_id and ch.verified))
      when 'church_teams' then t.church_id=p_context
      else t.church_id=p_context and t.coordinator_id is not null and
       (t.coordinator_id=me or exists(select 1 from lab_cup.teams own_team join public.reading_group_members mine on mine.group_id=own_team.group_id
        where own_team.coordinator_id=t.coordinator_id and own_team.church_id=p_context and mine.user_id=me)) end
  ) select p.entity_id,p.title,p.score,rank() over(order by p.score desc nulls last),0::bigint,p.members,p.participation from pool p;
  return;
 end if;
 if p_scope not in ('world','country','state','city','church','gc') or p_scope is null then raise exception 'Classificação inválida.'; end if;
 return query
 with eligible as materialized (
  select p.user_id,p.alias from lab_cup.players p where p.active and
   (p.joined_at at time zone 'America/Sao_Paulo')::date<=finish and case p_scope
    when 'world' then true
    when 'country' then p.country=player.country
    when 'state' then p.country=player.country and p.state=player.state and p.state<>''
    when 'city' then p.country=player.country and p.state=player.state and p.city=player.city and p.city<>'' and p.state<>''
    when 'church' then exists(select 1 from lab_cup.memberships m where m.church_id=p_context and m.user_id=p.user_id)
    when 'gc' then exists(select 1 from public.reading_group_members r where r.group_id=p_context and r.user_id=p.user_id)
   end
 ), totals as materialized (
  select p.user_id,p.alias,coalesce(sum(d.points),0)::numeric pts,coalesce(sum(d.reading),0)::bigint n
  from eligible p left join lab_cup.daily(p_start,finish) d on p.user_id=d.user_id group by p.user_id,p.alias
 ), tied as (
  select w.winner,w.loser from lab_cup.duel_wins w join totals a on a.user_id=w.winner join totals b on b.user_id=w.loser
  where w.scope=p_scope and w.period=p_period and w.start_day=p_start and w.context_id is not distinct from p_context and a.pts=b.pts
 ), results as (
  select winner id,1 delta from tied union all select loser,-1 from tied
 )
 select a.user_id,a.alias,a.pts,rank() over(order by a.pts desc,coalesce(w.balance,0) desc),a.n,0,null::numeric
 from totals a left join (select id,sum(delta) balance from results group by id) w on w.id=a.user_id;
end $$;

-- Calendar competitions do not change a player's annual plan or their XP.
create table lab_cup.prizes(
 owner_id uuid not null references auth.users(id) on delete cascade,
 period text not null check(period in ('day','week','month','quarter','year')),
 starts date not null, points numeric not null, position bigint,
 readings integer not null, title text not null, opened boolean not null default false,
 primary key(owner_id,period,starts)
);
create index cup_prize_history on lab_cup.prizes(owner_id,starts desc);
create table lab_cup.cup_entries(
 starts date not null, church_id uuid not null references lab_cup.churches(id) on delete cascade,
 primary key(starts,church_id)
);
-- Each closed table is sealed once, on the first visit after the boundary. No names in storage.
create table lab_cup.season_seals(
 series text not null, context_id uuid not null, starts date not null,
 primary key(series,context_id,starts)
);
create table lab_cup.season_results(
 series text not null, context_id uuid not null, starts date not null, entity_id uuid not null,
 position bigint not null, score numeric not null,
 primary key(series,context_id,starts,entity_id),
 foreign key(series,context_id,starts) references lab_cup.season_seals on delete cascade
);
alter table lab_cup.prizes enable row level security;
alter table lab_cup.cup_entries enable row level security;
alter table lab_cup.season_seals enable row level security;
alter table lab_cup.season_results enable row level security;

create function lab_cup.division(p_place bigint) returns integer language sql immutable strict
set search_path='' as $$
 select case when p_place<=20 then 1 when p_place<=50 then 2
             when p_place<=90 then 3 when p_place<=140 then 4 else 5 end;
$$;

create function lab_cup.live_season(p_series text,p_context uuid,p_date date)
returns table(id uuid,standing bigint,score numeric)
language plpgsql set search_path='' as $$
begin
 if p_series='cup' then
  -- Ties share a place. An uncontested cup has no winner.
  return query with eligible as (
   select b.entity_id,b.score from lab_cup.board('churches','quarter',null,p_date) b
    join lab_cup.cup_entries e on e.church_id=b.entity_id and e.starts=p_date
    where b.score>0
  ) select e.entity_id,rank() over(order by e.score desc),e.score::numeric from eligible e
    where (select count(*) from eligible)>1;
 else
  return query select b.entity_id,b.place::bigint,b.score::numeric
    from lab_cup.board('church_teams','month',p_context,p_date) b where b.score>0;
 end if;
end;
$$;

create function lab_cup.season_table(p_series text,p_context uuid,p_date date)
returns table(id uuid,standing bigint,score numeric)
language plpgsql set search_path='' as $$
declare
 v_period text:=case when p_series='cup' then 'quarter' else 'month' end;
 v_now date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if p_date>=lab_cup.start_day(v_period,v_now) then
  return query select * from lab_cup.live_season(p_series,p_context,p_date);
  return;
 end if;
 insert into lab_cup.season_seals values(p_series,p_context,p_date) on conflict do nothing;
 if found then
  insert into lab_cup.season_results
   select p_series,p_context,p_date,s.id,s.standing,s.score
   from lab_cup.live_season(p_series,p_context,p_date) s;
 end if;
 return query select r.entity_id,r.position,r.score from lab_cup.season_results r
   where r.series=p_series and r.context_id=p_context and r.starts=p_date;
end;
$$;

create function lab_cup.awards(p_action text,p_data jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 u uuid:=auth.uid();
 v_today date:=(now() at time zone 'America/Sao_Paulo')::date;
 v_join date;
 v_church uuid; v_pastor boolean; v_context uuid;
 v_series text:=coalesce(p_data->>'view','personal');
 v_period text:=coalesce(p_data->>'period','week');
 v_offset integer:=greatest(0,least(3660,coalesce((p_data->>'offset')::integer,0)));
 v_skip integer:=greatest(0,least(100000,coalesce((p_data->>'page')::integer,0)));
 v_limit integer:=greatest(1,least(8,coalesce((p_data->>'size')::integer,3)));
 v_start date; v_end date; v_next date; v_span interval; v_min integer;
 v_result jsonb; v_title text; v_days integer; v_points numeric; v_place bigint;
 v_open boolean:=false; v_complete boolean:=false; v_entries integer; v_entered boolean;
begin
 select (p.joined_at at time zone 'America/Sao_Paulo')::date into v_join
  from lab_cup.players p where p.user_id=u and p.active;
 if v_join is null then raise exception 'Ative sua participação para ver os campeonatos.'; end if;
 if p_action not in ('award_view','award_register','award_open') or
    v_series not in ('personal','gallery','league','cup') then raise exception 'Opção inválida.'; end if;
 select m.church_id,m.role='pastor' into v_church,v_pastor
 from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id
 where m.user_id=u and c.verified;
 v_next:=(lab_cup.start_day('quarter',v_today)+interval '3 months')::date;
 if p_action='award_register' then
  if v_pastor is not true or v_series<>'cup' or jsonb_typeof(p_data->'enter') is distinct from 'boolean'
     or (p_data->>'starts') is distinct from v_next::text then
   raise exception 'Somente o pastor pode alterar a inscrição do próximo trimestre.';
  end if;
  if (p_data->>'enter')::boolean then
   insert into lab_cup.cup_entries values(v_next,v_church) on conflict do nothing;
  else
   delete from lab_cup.cup_entries e where e.starts=v_next and e.church_id=v_church;
  end if;
 end if;
 if v_series='gallery' then
  with items as (select * from lab_cup.prizes p where p.owner_id=u)
  select jsonb_build_object('total',(select count(*) from items),'rows',
    coalesce((select jsonb_agg(to_jsonb(x)) from (
       select starts,period,title,position,points,readings,opened from items
       order by starts desc,period offset v_skip*v_limit limit v_limit
    ) x),'[]'::jsonb)) into v_result;
  return v_result;
 end if;
 if v_series='cup' then v_period:='quarter';
 elsif v_series='league' then v_period:='month'; end if;
 case v_period
  when 'day' then v_span:=interval '1 day'; v_min:=1;
  when 'week' then v_span:=interval '7 days'; v_min:=4;
  when 'month' then v_span:=interval '1 month'; v_min:=15;
  when 'quarter' then v_span:=interval '3 months'; v_min:=45;
  when 'year' then v_span:=interval '1 year'; v_min:=180;
  else raise exception 'Período inválido.';
 end case;
 v_start:=(lab_cup.start_day(v_period,v_today)-v_span*v_offset)::date;
 v_end:=(v_start+v_span)::date-1;
 if v_end<v_join then raise exception 'Temporada anterior à sua inscrição.'; end if;
 v_result:=jsonb_build_object('starts',v_start,'ends',v_end,'older',v_start>v_join,
    'target',v_min,'closed',v_end<v_today);
 if v_series='personal' then
  select p.title,p.readings,p.points,p.position,p.opened
   into v_title,v_days,v_points,v_place,v_open from lab_cup.prizes p
    where p.owner_id=u and p.starts=v_start and p.period=v_period;
  if not found then
   select b.score,b.place,b.days::integer into v_points,v_place,v_days from lab_cup.board('world',v_period,null,v_start) b
    where b.entity_id=u;
   if v_period='year' then
    v_complete:=exists(select 1 from public.lab_game_runs r where r.user_id=u and r.completed_days>=365 and r.finished_on between v_start and v_end)
     or exists(select 1 from public.lab_v2_cycle_awards a where a.user_id=u and
       (a.awarded_at at time zone 'America/Sao_Paulo')::date between v_start and v_end);
   end if;
   if v_days>=v_min or v_complete then
    v_title:=case v_period when 'day' then 'Medalha do dia' when 'week' then 'Baú da semana'
     when 'month' then 'Troféu de constância' when 'quarter' then 'Insígnia trimestral'
     else case when v_complete then 'Coroa da Bíblia completa' else 'Medalha anual' end end;
   end if;
   if v_end<v_today and v_title is not null then
    insert into lab_cup.prizes(owner_id,period,starts,points,position,readings,title)
      values(u,v_period,v_start,coalesce(v_points,0),v_place,v_days,v_title) on conflict do nothing;
   end if;
  end if;
  if p_action='award_open' then
   if v_period<>'week' or v_end>=v_today or v_title is null then raise exception 'Baú ainda indisponível.'; end if;
   update lab_cup.prizes p set opened=true where p.owner_id=u and p.period=v_period and p.starts=v_start;
   v_open:=true;
  end if;
  return v_result||jsonb_build_object('readings',v_days,'points',coalesce(v_points,0),'position',v_place,
    'title',v_title,'opened',coalesce(v_open,false));
 end if;
 if v_series='league' and v_church is null then
   return jsonb_build_object('notice','Entre em uma igreja verificada para acompanhar as divisões dos GCs.');
 end if;
 v_context:=case when v_series='league' then v_church else '00000000-0000-0000-0000-000000000000'::uuid end;
 if v_series='cup' then
  select count(*),coalesce(bool_or(e.church_id=v_church),false) into v_entries,v_entered
   from lab_cup.cup_entries e join lab_cup.churches c on c.id=e.church_id and c.verified
   where e.starts=v_next;
  v_result:=v_result||jsonb_build_object('next',v_next,'entries',v_entries,'entered',v_entered,
    'pastor',coalesce(v_pastor,false));
 end if;
 with prior as materialized (
  select p.id,p.standing from lab_cup.season_table(v_series,v_context,(v_start-v_span)::date) p
    where v_series='league' and p.score>0
 ), standings as materialized (
  select s.standing as position,s.score,coalesce(c.name,g.name) as label,
    lab_cup.division(p.standing) as tier,
    case when v_series='league' then lab_cup.division(s.standing) end as projection,
    s.id
    from lab_cup.season_table(v_series,v_context,v_start) s
    left join prior p on p.id=s.id
    left join lab_cup.churches c on v_series='cup' and c.id=s.id and c.verified
    left join lab_cup.teams t on v_series='league' and t.group_id=s.id and t.church_id=v_church
    left join public.reading_groups g on g.id=t.group_id and g.competition_opt_in
    where c.id is not null or g.id is not null
 )
 select v_result||jsonb_build_object('total',(select count(*) from standings),
   'rows',coalesce((select jsonb_agg(to_jsonb(x)-'id') from (
    select * from standings order by position,id offset v_skip*v_limit limit v_limit
   ) x),'[]'::jsonb)) into v_result;
 return v_result;
end;
$$;

-- Leadership uses the caller's current assignments. A filter only narrows this
-- set. No participant rows, e-mail addresses or user IDs leave the function.
create function lab_cup.dashboard(p_action text,p_data jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
 today date := (statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 first_day date := date_trunc('year',today::timestamp)::date;
 ch text := nullif(p_data->>'church','');
 coord text := nullif(p_data->>'coord','');
 gc text := nullif(p_data->>'group','');
 result jsonb;
begin
 if auth.uid() is null or p_action is distinct from 'dashboard_home' then
  raise exception 'Acesso indisponível.';
 end if;
 with
 managed as materialized (
  select g.id, g.name, g.competition_opt_in as league, coalesce(c.id::text,'free') as church_key,
    coalesce(c.name,'GCs independentes') as church_name,
    case when m.handle is null then 'none'
      else md5(m.handle::text || c.id::text || 'dashboard') end as coord_key
  from lab_cup.managed_groups() as owned(id)
  join public.reading_groups g on g.id=owned.id
  left join lab_cup.teams t on t.group_id=g.id
  left join lab_cup.churches c on c.id=t.church_id and c.verified
  left join lab_cup.memberships m on m.user_id=t.coordinator_id and m.church_id=c.id and m.role='coordinator'
 ),
 pastoral as (
  select c.id,c.name from lab_cup.churches c join lab_cup.memberships m on c.id=m.church_id
  where c.verified and m.user_id=auth.uid() and m.role='pastor'
 ),
 churches as (
  select church_key as id,church_name as name from managed
  union select id::text,name from pastoral
 ),
 by_church as (
  select * from managed where ch is null or church_key=ch
 ),
 sectors as (
  select coord_key as id,case when coord_key='none' then 'Sem coordenação'
   else 'Coordenação de '||min(name) end as name,count(*) as size
  from by_church group by coord_key
 ),
 by_sector as (
  select * from by_church where coord is null or coord_key=coord
 ),
 scope as (
  select * from by_sector where gc is null or id::text=gc
 ),
 roster as materialized (
  select s.id,gm.user_id,greatest(gm.joined_at,p.joined_at) as joined from scope s join public.reading_group_members gm on gm.group_id=s.id
  join lab_cup.players p on p.user_id=gm.user_id and p.active
 ),
 included as (
  select user_id,joined from roster
  union all
  -- Members without a group count only at their pastor's church-wide level.
  select a.user_id,greatest(a.joined_at,p.joined_at) from pastoral pc
   join lab_cup.memberships a on a.church_id=pc.id
   join lab_cup.players p on p.user_id=a.user_id and p.active
   where (ch is null or pc.id::text=ch) and coord is null and gc is null
 ),
 participants as (
  select user_id,(min(joined) at time zone 'America/Sao_Paulo')::date as enrolled
  from included group by user_id
 ),
 activity as materialized (
  select p.user_id,coalesce(sum(d.reading),0) as readings,coalesce(sum(d.study),0) as studies,
         coalesce(bool_or(d.day=today and d.reading=1),false) as read_today
   from participants p left join lab_cup.daily(first_day,today) d
    on d.user_id=p.user_id and d.day>=p.enrolled
   group by p.user_id
 ),
 complete as (
  select r.id from roster r join activity a on a.user_id=r.user_id
   group by r.id having count(*)>=3 and bool_and(a.read_today)
 ),
 summary as (
  select count(*) as readers,count(*) filter(where read_today) as active_today,
         coalesce(sum(readings),0) as readings,coalesce(sum(studies),0) as studies from activity
 )
 select jsonb_build_object(
  'churches',coalesce((select jsonb_agg(to_jsonb(c) order by name,id) from churches c),'[]'::jsonb),
  'sectors',coalesce((select jsonb_agg(to_jsonb(s) order by name,id) from sectors s),'[]'::jsonb),
  'groups',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name,s.id)
            from by_sector s),'[]'::jsonb),
  'count',(select count(*) from scope),
  'league',(select count(*) from scope where league),
  'members',summary.readers,
  'totals',case when summary.readers>=3 then jsonb_build_object(
     'today',summary.active_today,'readings',summary.readings,'studies',summary.studies,
     'full',(select count(*) from complete)) end
 ) into result from summary;
 return result;
end $$;

create function lab_cup.page(p_data jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 me uuid:=auth.uid(); sc text:=p_data->>'scope'; per text:=p_data->>'period';
 ctx uuid:=(p_data->>'context')::uuid; dt date:=lab_cup.start_day(per);
 n int:=greatest(1,least(10,coalesce((p_data->>'size')::int,4)));
 pg int:=greatest(0,least(1000000,coalesce((p_data->>'page')::int,0))); payload jsonb;
begin
 if (sc in ('church','church_teams','gc','coord'))<>(ctx is not null) or dt is null then raise exception 'Escolha a comunidade e o período.'; end if;
 with standings as materialized (
  select b.*,row_number() over(order by b.place,b.label,b.entity_id) num,
    case when sc='churches' then exists(select 1 from lab_cup.memberships m where m.church_id=b.entity_id and m.user_id=me)
    when sc in ('teams','church_teams','coord') then exists(select 1 from public.reading_group_members m where m.group_id=b.entity_id and m.user_id=me)
    else b.entity_id=me end mine
  from lab_cup.board(sc,per,ctx,dt) b
 ), mine as materialized (select * from standings where mine order by num limit 1),
 bounds as (select count(*) total,least(pg,greatest(0,(count(*)-1)/n)) page from standings),
 entries as (
  select s.num,jsonb_build_object('name',s.label,'place',s.place,'score',s.score,'mine',s.mine,'days',s.days,
   'members',s.members,'rate',s.rate,'opponent',case when not s.mine and s.place=m.place and s.place<=3 and s.score>0
    and sc in ('world','country','state','city','church','gc') then p.public_id end) item
  from standings s cross join bounds t left join mine m on true left join lab_cup.players p on p.user_id=s.entity_id
  where s.num>t.page*n and s.num<=(t.page+1)*n
 )
 select jsonb_build_object('start',dt,'total',t.total,'page',t.page,'entries',coalesce((select jsonb_agg(item order by num) from entries),'[]'),
    'mine',(select jsonb_build_object('place',m.place,'score',m.score,'page',(m.num-1)/n,'name',m.label,
    'gap',case when m.place>3 then (select min(s.score)-m.score from standings s where s.place<=3) end) from mine m))
 into payload from bounds t;
 return payload;
end $$;

create function lab_cup.progress(p_period text) returns jsonb
language plpgsql set search_path='' as $$
declare
 me uuid:=auth.uid(); dt date:=lab_cup.start_day(p_period); hi date:=lab_cup.today();
 prev date; answer jsonb;
begin
 if dt is null then raise exception 'Período inválido.'; end if;
 prev:=case when p_period='all' then dt else lab_cup.start_day(p_period,dt-1) end;
 with history as materialized (select * from lab_cup.daily(prev,hi) d where d.user_id=me),
 current_season as (select * from history where day>=dt),
 ranking as (select b.place from lab_cup.board('world',p_period,null,dt) b where b.entity_id=me)
 select jsonb_build_object('start',dt,'place',(select place from ranking),
  'previous',case when p_period<>'all' then coalesce((select sum(points) from history where day<dt),0) end,
  'points',coalesce(sum(points),0),'days',coalesce(sum(reading),0),'hits',coalesce(sum(correct),0),
  'questions',(select count(*)*5 from lab_cup.quiz_results q where q.user_id=me and q.day between dt and hi),
  'studies',coalesce(sum(study),0),'videos',coalesce(sum(video),0),
  'today',coalesce(sum(points) filter(where day=hi),0),'read',coalesce(bool_or(day=hi and reading=1),false),
  'streak',(select count(*) from (select d.day, row_number() over(order by d.day desc) i, max(d.day) over() lastday
    from lab_cup.daily(hi-366,hi) d where d.user_id=me and d.reading=1) a where lastday>=hi-1 and lastday-day=i-1),
  'best',greatest(coalesce((select s.best_days from public.lab_game_stats s where s.user_id=me),0),
    (select coalesce(max(cnt),0) from (select count(*) cnt from public.lab_v2_runs r join public.lab_v2_stages s on s.run_id=r.id where r.user_id=me and s.completed_at is not null group by r.id) a)))
 into answer from current_season;
 return answer;
end $$;

create function lab_cup.api(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); profile lab_cup.players; country_in text; state_in text; city_in text; display_name text;
begin
 if me is null or not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
  and coalesce(u.is_anonymous,false)=false and (u.banned_until is null or u.banned_until<now())) then raise exception 'Entre na sua conta.'; end if;
 if p_action is null or jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>50000 then raise exception 'Dados inválidos.'; end if;
 select * into profile from lab_cup.players where user_id=me;
 if p_action='home' then
  return jsonb_build_object(
   'me',case when profile.active then jsonb_build_object('alias',profile.alias,'country',profile.country,'state',profile.state,'city',profile.city) end,
   'church',(select jsonb_build_object('id',h.id,'name',h.name,'role',m.role) from lab_cup.memberships m join lab_cup.churches h on h.id=m.church_id and h.verified where m.user_id=me),
   'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name) order by g.name) from public.reading_groups g join public.reading_group_members r on g.id=r.group_id where r.user_id=me),'[]'),
   'pending',(select count(*) from lab_cup.matches g where me in(g.host,g.guest) and ((g.status='offered' and me=g.guest) or g.status='playing') and expires_at>now()),
   'manager',exists(select 1 from lab_cup.managed_groups()) or exists(select 1 from lab_cup.memberships where user_id=me and role in ('pastor','coordinator')));
 elsif p_action='enroll' then
  perform pg_advisory_xact_lock(hashtextextended(me::text,72));
  select * into profile from lab_cup.players where user_id=me;
  if profile.active is false and profile.region_changed>now()-interval '7 days' then
   raise exception 'Após sair, aguarde sete dias para se inscrever novamente.'; end if;
  country_in:=upper(btrim(coalesce(p_data->>'country','BR')));
  state_in:=upper(btrim(coalesce(p_data->>'state','')));
  city_in:=upper(regexp_replace(btrim(coalesce(p_data->>'city','')),'[[:space:]]+',' ','g'));
  display_name:=btrim(coalesce(p_data->>'alias',''));
  if (p_data->'consent') is distinct from 'true'::jsonb or char_length(display_name) not between 2 and 32
    or display_name ~ '[@[:cntrl:]]' then raise exception 'Use um apelido de 2 a 32 caracteres e autorize a participação.'; end if;
  if country_in !~ '^[A-Z]{2}$' or (state_in='' and city_in<>'') or length(city_in)>80 or length(state_in)>60 or
   (country_in='BR' and state_in<>'' and state_in !~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$')
    then raise exception 'Confira país, estado e cidade.'; end if;
  if profile.active and profile.region_changed>now()-interval '7 days' and
    (country_in<>profile.country or (profile.state<>'' and state_in<>profile.state) or (profile.city<>'' and city_in<>profile.city)) then
   raise exception 'A região pode ser alterada a cada 7 dias.'; end if;
  insert into lab_cup.players as p(user_id,alias,country,state,city) values(me,display_name,country_in,state_in,city_in)
  on conflict(user_id) do update set alias=excluded.alias,country=excluded.country,state=excluded.state,city=excluded.city,active=true,
    joined_at=case when p.active then p.joined_at else now() end, consent_at=now(),
    region_changed=case when (p.country,p.state,p.city) is distinct from (excluded.country,excluded.state,excluded.city) then now() else p.region_changed end;
  return '{"ok":true}';
 elsif p_action='withdraw' then
  perform pg_advisory_xact_lock(hashtextextended(me::text,72));
  update lab_cup.players set active=false,alias='Retirado',state='',city='',country='ZZ',public_id=gen_random_uuid(),region_changed=now() where user_id=me and active;
  update lab_cup.matches set status='void' where me in(host,guest) and status in ('playing','offered');
  return '{"ok":true}';
 elsif p_action='progress' then return lab_cup.progress(p_data->>'period');
 elsif p_action='board' then return lab_cup.page(p_data);
 elsif left(p_action,7)='church_' then return lab_cup.church(p_action,p_data);
 elsif left(p_action,5)='duel_' then return lab_cup.duels(p_action,p_data);
 elsif left(p_action,6)='award_' then return lab_cup.awards(p_action,p_data);
 elsif left(p_action,10)='dashboard_' then return lab_cup.dashboard(p_action,p_data);
 end if;
 raise exception 'Ação indisponível.';
end $$;
alter table lab_cup.church_requests enable row level security;
alter table lab_cup.churches enable row level security;
alter table lab_cup.cup_entries enable row level security;
alter table lab_cup.duel_wins enable row level security;
alter table lab_cup.gc_links enable row level security;
alter table lab_cup.lineups enable row level security;
alter table lab_cup.matches enable row level security;
alter table lab_cup.memberships enable row level security;
alter table lab_cup.players enable row level security;
alter table lab_cup.prizes enable row level security;
alter table lab_cup.question_bank enable row level security;
alter table lab_cup.quiz_results enable row level security;
alter table lab_cup.quiz_sessions enable row level security;
alter table lab_cup.season_results enable row level security;
alter table lab_cup.season_seals enable row level security;
alter table lab_cup.slots enable row level security;
alter table lab_cup.team_requests enable row level security;
alter table lab_cup.teams enable row level security;
revoke all on all tables in schema lab_cup from public,anon,authenticated;
revoke all on all functions in schema lab_cup from public,anon,authenticated;
grant usage on schema lab_cup to authenticated;
grant execute on function lab_cup.api(text,jsonb) to authenticated;
create function public.lab_cup(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$
 select lab_cup.api(p_action,p_data)
$$;
revoke all on function public.lab_cup(text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_cup(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
