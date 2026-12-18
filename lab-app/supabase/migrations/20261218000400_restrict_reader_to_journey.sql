-- Derive reading access from the authenticated reader's current stage and history.
CREATE FUNCTION public.lab_released_chapters_for(p_user uuid)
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
 WHERE s.completed_at IS NULL AND s.transitioned_at IS NULL AND now()<s.activated_at+interval '30 hours';
$fn$;
REVOKE ALL ON FUNCTION public.lab_released_chapters_for(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_released_chapters_for(uuid) TO service_role;

CREATE FUNCTION public.lab_reader_chapters()
RETURNS TABLE(chapter_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
 SELECT chapter_id FROM public.lab_released_chapters_for(auth.uid());
$fn$;
REVOKE ALL ON FUNCTION public.lab_reader_chapters() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lab_reader_chapters() TO authenticated;

DROP POLICY "Read complete daily bread" ON public.chapter_daily_bread;
REVOKE SELECT (book_id,chapter_number,schema_version,study) ON public.chapter_daily_bread FROM anon;
CREATE POLICY "Read released daily bread" ON public.chapter_daily_bread FOR SELECT TO authenticated
USING (study IS NOT NULL AND chapter_id IN (SELECT chapter_id FROM public.lab_reader_chapters()));

ALTER TABLE public.chapter_daily_bread ADD COLUMN source_kind text NOT NULL DEFAULT 'generated'
  CHECK (source_kind IN ('generated','editorial'));
GRANT SELECT (source_kind) ON public.chapter_daily_bread TO authenticated;
