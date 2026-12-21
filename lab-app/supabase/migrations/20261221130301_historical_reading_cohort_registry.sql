-- Additive contract for the historical plan in supervised staging. The legacy
-- reader / personal XP writer is not attached to this registry by this migration.
-- Group memberships are not cohort enrollments and cannot reset them.
begin;

create table lab_cup.reading_cohort_reader_release (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 completion_cohort_xp smallint not null default 0 check(completion_cohort_xp between 0 and 200)
);
insert into lab_cup.reading_cohort_reader_release default values;
alter table lab_cup.reading_cohort_reader_release enable row level security;
revoke all on lab_cup.reading_cohort_reader_release from public,anon,authenticated;


create table lab_cup.reading_cohorts (
 id uuid primary key default gen_random_uuid(),
 gc_id uuid not null references public.reading_groups(id) on delete cascade,
 title text not null check (char_length(title) between 2 and 100),
 plan_id text not null default 'historica-2027-v1' check (plan_id='historica-2027-v1'),
 created_by uuid references auth.users(id) on delete set null,
 opened_at timestamptz not null default statement_timestamp(),
 closed_at timestamptz,
 outcome text check (outcome in ('completed','ended_early')),
 check ((closed_at is null)=(outcome is null)),
 check (closed_at is null or closed_at>=opened_at)
);
create index reading_cohorts_gc_history on lab_cup.reading_cohorts(gc_id,opened_at desc,id);

create table lab_cup.reading_cohort_enrollments (
 cohort_id uuid not null references lab_cup.reading_cohorts(id) on delete cascade,
 reader_id uuid not null references auth.users(id) on delete cascade,
 enrolled_at timestamptz not null,
 stage_activated_at timestamptz not null,
 stage_completed_at timestamptz,
 stage_number smallint not null default 1 check (stage_number between 1 and 365),
 completed_stages smallint not null default 0 check (completed_stages between 0 and 365),
 cohort_xp integer not null default 0 check (cohort_xp>=0),
 participation text not null default 'active' check (participation in ('active','eliminated','completed','left_gc')),
 ended_at timestamptz,
 primary key (cohort_id,reader_id),
 check (stage_activated_at>=enrolled_at),
 check ((stage_completed_at is not null)=(completed_stages=stage_number)),
 check (stage_completed_at is null or stage_completed_at>=stage_activated_at),
 check (completed_stages between stage_number-1 and stage_number),
 check ((ended_at is null)=(participation='active')),
 check (ended_at is null or ended_at>=enrolled_at),
 check (participation<>'completed' or completed_stages=365)
);
-- Avoid mirroring one personal reading into parallel competitive cohorts.
create unique index reading_cohort_one_active_per_reader
 on lab_cup.reading_cohort_enrollments(reader_id) where participation='active';

create table lab_cup.reading_cohort_life_debits (
 cohort_id uuid not null,
 reader_id uuid not null,
 stage_number smallint not null check (stage_number between 1 and 365),
 rescue_number smallint not null check (rescue_number between 1 and 3),
 incident_month date not null check (extract(day from incident_month)=1),
 charged_at timestamptz not null,
 primary key (cohort_id,reader_id,stage_number,rescue_number),
 foreign key (cohort_id,reader_id) references lab_cup.reading_cohort_enrollments(cohort_id,reader_id) on delete cascade
);
create index reading_cohort_debits_reader_month
 on lab_cup.reading_cohort_life_debits(reader_id,incident_month);

alter table lab_cup.reading_cohorts enable row level security;
alter table lab_cup.reading_cohort_enrollments enable row level security;
alter table lab_cup.reading_cohort_life_debits enable row level security;
revoke all on lab_cup.reading_cohorts,lab_cup.reading_cohort_enrollments,lab_cup.reading_cohort_life_debits
 from public,anon,authenticated;

create function lab_cup.reading_cohort_member(p_gc_id uuid,p_reader uuid)
 returns boolean language sql stable security invoker set search_path='' as $fn$
 select lab_cup.group_reader_available(p_reader) and exists (
   select from public.reading_groups g join public.reading_group_members m
    on m.group_id=g.id and m.user_id=p_reader
   where g.id=p_gc_id and g.archived_at is null
 );
$fn$;
revoke all on function lab_cup.reading_cohort_member(uuid,uuid) from public,anon,authenticated;

create function lab_cup.reading_cohort_leader(p_gc_id uuid,p_reader uuid)
 returns boolean language sql stable security invoker set search_path='' as $fn$
 select lab_cup.reading_cohort_member(p_gc_id,p_reader) and (
  exists(select from public.reading_group_members m where m.group_id=p_gc_id
    and m.user_id=p_reader and m.role='leader') or lab_cup.is_group_coleader(p_gc_id,p_reader)
 );
$fn$;
revoke all on function lab_cup.reading_cohort_leader(uuid,uuid) from public,anon,authenticated;

create function lab_cup.reading_cohort_enrollment_json(p_cohort uuid,p_reader uuid)
 returns jsonb language sql stable security invoker set search_path='' as $fn$
 select to_jsonb(e)-'reader_id' from lab_cup.reading_cohort_enrollments e
 where e.cohort_id=p_cohort and e.reader_id=p_reader
$fn$;
revoke all on function lab_cup.reading_cohort_enrollment_json(uuid,uuid) from public,anon,authenticated;

-- All writers take this reader lock first and the cohort row lock second.
-- First grace expiry fixes the São Paulo incident month, including rescues
-- processed after midnight or month rollover. No renewed quota can revive it.
-- p_at is private; only trusted SQL or wrappers supplying the database time can call.
create function lab_cup.reading_cohort_resolve(p_cohort uuid,p_reader uuid,p_at timestamptz)
 returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 r lab_cup.reading_cohort_enrollments%rowtype;
 current_gc uuid;
 grace_at timestamptz;
 locked_month date;
 already_used int;
 same_stage_used int;
 required_lives int;
 available int;
 failure_at timestamptz;
begin
 -- Outsiders cannot even acquire a lock on a cohort via the public sync RPC.
 if not exists(select from lab_cup.reading_cohort_enrollments e
  where e.cohort_id=p_cohort and e.reader_id=p_reader) then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_reader::text,42027));
 select c.gc_id into current_gc from lab_cup.reading_cohorts c where c.id=p_cohort for update;
 select * into r from lab_cup.reading_cohort_enrollments
  where cohort_id=p_cohort and reader_id=p_reader for update;
 if not found then return null; end if;
 if r.participation<>'active' or p_at<r.stage_activated_at then
  return lab_cup.reading_cohort_enrollment_json(p_cohort,p_reader);
 end if;
 if not lab_cup.reading_cohort_member(current_gc,p_reader) then
  update lab_cup.reading_cohort_enrollments set participation='left_gc',ended_at=p_at
   where cohort_id=p_cohort and reader_id=p_reader and participation='active';
 else
  -- Once a completed stage releases the next one, its clock advances at the
  -- eligible instant even when the app is closed. Never skip an unread stage.
  if r.stage_completed_at is not null and r.stage_number<365 then
   if p_at<greatest(r.stage_activated_at+interval '24 hours',r.stage_completed_at) then
    return lab_cup.reading_cohort_enrollment_json(p_cohort,p_reader);
   end if;
   update lab_cup.reading_cohort_enrollments set
    stage_number=r.stage_number+1,
    stage_activated_at=greatest(r.stage_activated_at+interval '24 hours',r.stage_completed_at),
    stage_completed_at=null
    where cohort_id=p_cohort and reader_id=p_reader returning * into r;
  end if;
  grace_at:=r.stage_activated_at+interval '30 hours';
  if p_at<=grace_at then return lab_cup.reading_cohort_enrollment_json(p_cohort,p_reader); end if;
  locked_month:=date_trunc('month',grace_at at time zone 'America/Sao_Paulo')::date;
  select count(*),count(*) filter(where d.cohort_id=p_cohort and d.stage_number=r.stage_number)
   into already_used,same_stage_used from lab_cup.reading_cohort_life_debits d
   where d.reader_id=p_reader and d.incident_month=locked_month;
  available:=greatest(0,3-already_used+same_stage_used);
  -- Cap at 4 before casting; only 0..3 can be charged and 4 triggers failure.
  required_lives:=least(4,ceil(extract(epoch from p_at-grace_at)/86400))::int;
  insert into lab_cup.reading_cohort_life_debits(cohort_id,reader_id,stage_number,rescue_number,incident_month,charged_at)
   select p_cohort,p_reader,r.stage_number,n,locked_month,grace_at+(n-1)*interval '24 hours'
   from generate_series(same_stage_used+1,least(required_lives,available)) n
   on conflict do nothing;
  if required_lives>available then
   failure_at:=grace_at+available*interval '24 hours';
   update lab_cup.reading_cohort_enrollments set participation='eliminated',ended_at=failure_at
    where cohort_id=p_cohort and reader_id=p_reader and participation='active';
  end if;
 end if;
 update lab_cup.reading_cohorts c set closed_at=p_at,
  outcome=case when exists (select from lab_cup.reading_cohort_enrollments e
       where e.cohort_id=p_cohort and e.participation='completed')
    then 'completed' else 'ended_early' end
  where c.id=p_cohort and c.closed_at is null and not exists (
   select from lab_cup.reading_cohort_enrollments e where e.cohort_id=p_cohort and e.participation='active'
  );
 return lab_cup.reading_cohort_enrollment_json(p_cohort,p_reader);
end;
$fn$;
revoke all on function lab_cup.reading_cohort_resolve(uuid,uuid,timestamptz) from public,anon,authenticated;

-- Thin authenticated API. Roles never receive direct access to the data or
-- private helper schema. Every public entry checks auth.uid() and GC membership.
create function public.lab_reading_cohort_create(p_gc_id uuid,p_title text)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 normalized_title text:=btrim(coalesce(p_title,''));
 inserted lab_cup.reading_cohorts%rowtype;
begin
 if not lab_cup.reading_cohort_leader(p_gc_id,caller) then
  raise exception using errcode='42501',message='Você não pode criar turmas neste GC.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 if char_length(normalized_title) not between 2 and 100 or normalized_title ~ '[[:cntrl:]]' then
  raise exception using errcode='22023',message='Use um nome de 2 a 100 caracteres.';
 end if;
 insert into lab_cup.reading_cohorts(gc_id,title,created_by)
 values(p_gc_id,normalized_title,caller) returning * into inserted;
 return to_jsonb(inserted)-'created_by';
end;
$fn$;
revoke all on function public.lab_reading_cohort_create(uuid,text) from public,anon;
grant execute on function public.lab_reading_cohort_create(uuid,text) to authenticated;

create function public.lab_reading_cohort_join(p_cohort_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 gc uuid;
 entry lab_cup.reading_cohort_enrollments%rowtype;
 cohort lab_cup.reading_cohorts%rowtype;
 server_at timestamptz:=statement_timestamp();
begin
 select c.gc_id into gc from lab_cup.reading_cohorts c where c.id=p_cohort_id;
 if not lab_cup.reading_cohort_member(gc,caller) then
  raise exception using errcode='42501',message='Turma indisponível para esta conta.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(caller::text,42027));
 select * into cohort from lab_cup.reading_cohorts c where c.id=p_cohort_id for update;
 if not found or not lab_cup.reading_cohort_member(cohort.gc_id,caller) then
  raise exception using errcode='42501',message='Turma indisponível para esta conta.';
 end if;
 select * into entry from lab_cup.reading_cohort_enrollments e
 where e.cohort_id=p_cohort_id and e.reader_id=caller;
 if found then
  -- Return current row; never recreate or rewind a terminal enrollment.
  return jsonb_build_object('code',case when entry.participation='active' then 'already_enrolled'
      else 'cannot_rejoin' end,'enrollment',to_jsonb(entry)-'reader_id');
 end if;
 if cohort.closed_at is not null then return jsonb_build_object('code','cohort_closed'); end if;
 select * into entry from lab_cup.reading_cohort_enrollments where reader_id=caller and participation='active';
 if found then
  return jsonb_build_object('code','another_active_enrollment','active_cohort_id',entry.cohort_id);
 end if;
 insert into lab_cup.reading_cohort_enrollments(cohort_id,reader_id,enrolled_at,stage_activated_at)
 values(p_cohort_id,caller,server_at,server_at) returning * into entry;
 return jsonb_build_object('code','enrolled','enrollment',to_jsonb(entry)-'reader_id');
end;
$fn$;
revoke all on function public.lab_reading_cohort_join(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_join(uuid) to authenticated;

create function public.lab_reading_cohort_list(p_gc_id uuid)
 returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 can_see_roster boolean;
 payload jsonb;
begin
 if not lab_cup.reading_cohort_member(p_gc_id,caller) then
  raise exception using errcode='42501',message='GC indisponível para esta conta.';
 end if;
 can_see_roster:=lab_cup.reading_cohort_leader(p_gc_id,caller);
 select coalesce(jsonb_agg(
    (to_jsonb(c)-'created_by')||jsonb_build_object(
    'mine',lab_cup.reading_cohort_enrollment_json(c.id,caller),
    'totals',counts.data,
    'roster',case when can_see_roster then counts.roster else null end)
    order by c.opened_at desc,c.id),'[]'::jsonb)
 into payload from lab_cup.reading_cohorts c
 cross join lateral (
  select jsonb_build_object('enrolled',count(*),'active',count(*) filter(where participation='active'),
    'completed',count(*) filter(where participation='completed'),
    'not_completed',count(*) filter(where participation in ('eliminated','left_gc'))) data,
    (select jsonb_agg(to_jsonb(r) order by r.enrolled_at,r.reader_id)
      from lab_cup.reading_cohort_enrollments r where can_see_roster and r.cohort_id=c.id) roster
  from lab_cup.reading_cohort_enrollments e where e.cohort_id=c.id
 ) counts where c.gc_id=p_gc_id;
 return payload;
end;
$fn$;
revoke all on function public.lab_reading_cohort_list(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_list(uuid) to authenticated;

-- Server-clock settlement for the caller only. Reading confirmation still
-- needs the verified historical journey writer; no API accepts client XP,
-- chapter completion, altered timestamps, or a target reader.
create function public.lab_reading_cohort_sync(p_cohort_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
begin
 if not lab_cup.group_reader_available(caller) then
  raise exception using errcode='42501',message='Entre na sua conta para continuar.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 -- Departed readers can close their OWN stale active enrollment. No group
 -- details or third-party row is exposed by this route.
 return lab_cup.reading_cohort_resolve(p_cohort_id,caller,statement_timestamp());
end;
$fn$;
revoke all on function public.lab_reading_cohort_sync(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_sync(uuid) to authenticated;

commit;
