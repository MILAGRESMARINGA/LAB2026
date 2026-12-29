-- Allows the family kind under the same opt-in pilot rule as independent groups.
-- Does not configure a pilot, enable the feature, grant privileges or create cohorts.
begin;
create or replace function lab_cup.reading_cohort_pilot_open_cap(p_gc_id uuid)
returns smallint language sql stable security definer set search_path='' as $fn$
 select case
  when t.church_id=s.church_id and p.gc_id is not null then p.max_open_cohorts
  when t.group_id is null and s.allow_independent and g.group_kind in ('independent','family') then 2::smallint
  else 0::smallint end
 from public.reading_groups g
 cross join lab_cup.reading_cohort_pilot_scope s
 left join lab_cup.teams t on t.group_id=g.id
 left join lab_cup.reading_cohort_pilot_gc p on p.gc_id=g.id
 where s.singleton and g.id=p_gc_id and g.archived_at is null
$fn$;
commit;
