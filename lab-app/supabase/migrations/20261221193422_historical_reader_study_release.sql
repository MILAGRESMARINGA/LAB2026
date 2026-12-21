-- This optional adapter makes the existing Pão Diário chapter release check
-- understand the versioned historical cohort. It does not
-- change any V1/V2 plan, authorize future chapters or grant/award new XP.
begin;

create function lab_cup.historical_reader_study_chapters(p_reader uuid)
returns table(chapter_id text)
language sql stable security invoker set search_path='' as $fn$
 select p.chapter_id
 from lab_cup.reading_cohort_chapter_sessions s
 join lab_cup.reading_cohort_plan p
   on p.plan_id=s.plan_id and p.stage_number=s.stage_number and p.slot=s.slot
 join lab_cup.reading_cohort_enrollments e
   on e.cohort_id=s.cohort_id and e.reader_id=s.reader_id
 join lab_cup.reading_cohorts c on c.id=e.cohort_id and c.plan_id=s.plan_id
 where s.reader_id=p_reader
   and lab_cup.group_reader_available(p_reader)
   and exists(select from lab_cup.reading_cohort_reader_release r where r.singleton and r.enabled)
   and (
    s.confirmed_at is not null
    or (e.participation='active' and c.closed_at is null and e.stage_completed_at is null
     and e.stage_number=s.stage_number and e.stage_activated_at<=now() and s.started_at<=now()
     and lab_cup.reading_cohort_member(c.gc_id,p_reader)
     and now()<=e.stage_activated_at+interval '30 hours'+interval '24 hours'*(
       select count(*) from lab_cup.reading_cohort_life_debits d
       where d.cohort_id=e.cohort_id and d.reader_id=e.reader_id and d.stage_number=e.stage_number
     ))
   );
$fn$;
revoke all on function lab_cup.historical_reader_study_chapters(uuid) from public,anon,authenticated,service_role;

-- Derive reading access from the authenticated reader's current stage and history.
CREATE OR REPLACE FUNCTION public.lab_released_chapters_for(p_user uuid)
RETURNS TABLE(chapter_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
 WITH active_v2 AS (
  SELECT id, plan_length FROM public.lab_v2_runs WHERE user_id=p_user AND status='active'
 ), latest_v2_stage AS (
  SELECT s.day_number,s.activated_at,s.completed_at,s.transitioned_at,r.plan_length
  FROM active_v2 r JOIN public.lab_v2_stages s ON s.run_id=r.id
  ORDER BY s.day_number DESC LIMIT 1
 )
 SELECT checks.chapter_id FROM public.lab_game_runs r
 JOIN public.lab_game_chapter_checks checks ON checks.run_id=r.id WHERE r.user_id=p_user
 UNION
 SELECT checks.chapter_id FROM public.lab_v2_runs r
 JOIN public.lab_v2_chapter_checks checks ON checks.run_id=r.id WHERE r.user_id=p_user
 UNION
 SELECT p.chapter_id FROM public.lab_game_runs r JOIN public.lab_game_plan_chapters p
 ON p.version=1 AND p.day_number=(now() AT TIME ZONE 'America/Sao_Paulo')::date - r.started_on + 1
 WHERE r.user_id=p_user AND r.status='active' AND p.day_number=r.completed_days+1
 AND NOT EXISTS (SELECT 1 FROM active_v2)
 UNION
 SELECT p.chapter_id FROM latest_v2_stage s JOIN public.lab_v2_plan_chapters p
 ON p.plan_length=s.plan_length AND p.day_number=s.day_number
 WHERE s.completed_at IS NULL AND s.transitioned_at IS NULL AND now()<s.activated_at+interval '30 hours'
 UNION
 SELECT p.chapter_id FROM lab_cup.historical_reader_study_chapters(p_user) p;
$fn$;
REVOKE ALL ON FUNCTION public.lab_released_chapters_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_released_chapters_for(uuid) TO service_role;

commit;
