-- Replaces only the pilot admission guard. No roster, enrollment, scope or feature flag is changed.
begin;
create or replace function lab_cup.reading_cohort_pilot_check_enrollment()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare parent_gc uuid;
begin
 select c.gc_id into parent_gc from lab_cup.reading_cohorts c where c.id=new.cohort_id for update;
 if coalesce(lab_cup.reading_cohort_pilot_open_cap(parent_gc),0)=0 then
  raise exception using errcode='23514',message='lab_pilot_group_not_allowed';
 end if;
 -- No headcount cap: access, distinct membership and cohort history are independent of roster size.
 return new;
end;
$fn$;
revoke all on function lab_cup.reading_cohort_pilot_check_enrollment() from public,anon,authenticated;
commit;
