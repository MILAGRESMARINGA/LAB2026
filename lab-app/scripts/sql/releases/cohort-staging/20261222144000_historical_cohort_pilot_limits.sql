-- Homologação first. Adds limits without enabling the cohort reader or registering churches.
begin;

create table lab_cup.reading_cohort_pilot_scope (
 singleton boolean primary key default true check (singleton),
 church_id uuid not null references lab_cup.churches(id),
 allow_independent boolean not null default false
);
create table lab_cup.reading_cohort_pilot_gc (
 gc_id uuid primary key references public.reading_groups(id),
 slot smallint not null unique check(slot between 1 and 3),
 max_open_cohorts smallint not null default 2 check(max_open_cohorts between 2 and 3)
);
alter table lab_cup.reading_cohort_pilot_scope enable row level security;
alter table lab_cup.reading_cohort_pilot_gc enable row level security;
revoke all on lab_cup.reading_cohort_pilot_scope,lab_cup.reading_cohort_pilot_gc from public,anon,authenticated;

-- No seed: no pilot group is admitted before a reviewed operator configures scope.
create function lab_cup.reading_cohort_pilot_open_cap(p_gc_id uuid)
returns smallint language sql stable security definer set search_path='' as $fn$
 select case
  when t.church_id=s.church_id and p.gc_id is not null then p.max_open_cohorts
  when t.group_id is null and s.allow_independent and g.group_kind='independent' then 2::smallint
  else 0::smallint end
 from public.reading_groups g
 cross join lab_cup.reading_cohort_pilot_scope s
 left join lab_cup.teams t on t.group_id=g.id
 left join lab_cup.reading_cohort_pilot_gc p on p.gc_id=g.id
 where s.singleton and g.id=p_gc_id and g.archived_at is null
$fn$;
revoke all on function lab_cup.reading_cohort_pilot_open_cap(uuid) from public,anon,authenticated;

create function lab_cup.reading_cohort_pilot_check_creation()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare lim smallint;
begin
 perform 1 from public.reading_groups g where g.id=new.gc_id for update;
 lim:=coalesce(lab_cup.reading_cohort_pilot_open_cap(new.gc_id),0);
 if lim=0 then raise exception using errcode='23514',message='lab_pilot_group_not_allowed'; end if;
 if (select count(*) from lab_cup.reading_cohorts c where c.gc_id=new.gc_id and c.closed_at is null)>=lim then
  raise exception using errcode='23514',message='lab_pilot_cohort_limit';
 end if;
 return new;
end;
$fn$;
revoke all on function lab_cup.reading_cohort_pilot_check_creation() from public,anon,authenticated;
create trigger reading_cohort_pilot_creation before insert on lab_cup.reading_cohorts
for each row execute function lab_cup.reading_cohort_pilot_check_creation();

create function lab_cup.reading_cohort_pilot_check_enrollment()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare parent_gc uuid;
begin
 select c.gc_id into parent_gc from lab_cup.reading_cohorts c where c.id=new.cohort_id for update;
 if coalesce(lab_cup.reading_cohort_pilot_open_cap(parent_gc),0)=0 then
  raise exception using errcode='23514',message='lab_pilot_group_not_allowed';
 end if;
 -- Count all admitted readers, including terminal entries. A loss does not recycle a seat.
 if (select count(*) from lab_cup.reading_cohort_enrollments e where e.cohort_id=new.cohort_id)>=20 then
  raise exception using errcode='23514',message='lab_pilot_cohort_full';
 end if;
 return new;
end;
$fn$;
revoke all on function lab_cup.reading_cohort_pilot_check_enrollment() from public,anon,authenticated;
create trigger reading_cohort_pilot_enrollment before insert on lab_cup.reading_cohort_enrollments
for each row execute function lab_cup.reading_cohort_pilot_check_enrollment();

commit;
