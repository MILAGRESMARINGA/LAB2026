-- Preserve both installed reading plans. Only the clock and life authorization change.
BEGIN;

ALTER TABLE public.lab_game_runs
  ADD COLUMN stage_available_at timestamptz,
  ADD COLUMN stage_deadline_at timestamptz,
  ADD CONSTRAINT lab_game_stage_window CHECK (
    (stage_available_at IS NULL AND stage_deadline_at IS NULL) OR
    (stage_available_at IS NOT NULL AND stage_deadline_at IS NOT NULL AND stage_deadline_at > stage_available_at)
  );

-- The next unread step inherits its original civil release, even if already overdue.
-- A completed stage remains in its original wait window. No journey is restarted here.
UPDATE public.lab_game_runs
   SET stage_available_at = (started_on + completed_days::integer)::timestamp AT TIME ZONE 'America/Sao_Paulo',
       stage_deadline_at = ((started_on + completed_days::integer)::timestamp AT TIME ZONE 'America/Sao_Paulo') + interval '24 hours'
 WHERE status = 'active';

CREATE TABLE public.lab_game_reading_incidents (
 run_id uuid NOT NULL REFERENCES public.lab_game_runs(id) ON DELETE CASCADE,
 day_number smallint NOT NULL CHECK (day_number BETWEEN 1 AND 365),
 occurred_at timestamptz NOT NULL,
 month_start date NOT NULL CHECK (EXTRACT(DAY FROM month_start)=1),
 lives_consumed smallint NOT NULL DEFAULT 0 CHECK (lives_consumed BETWEEN 0 AND 3),
 last_rescue_deadline timestamptz,
 PRIMARY KEY (run_id,day_number)
);
ALTER TABLE public.lab_game_reading_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lab_game_reading_incidents FROM PUBLIC,anon,authenticated;

-- One wallet across both versions. Month is fixed by the first expiration of this stage.
CREATE FUNCTION public.lab_reading_life_period(p_at timestamptz)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path=''
AS $fn$
 SELECT date_trunc('month',p_at AT TIME ZONE 'America/Sao_Paulo')::date;
$fn$;

CREATE FUNCTION public.lab_reading_lives_left(p_user uuid,p_period date)
RETURNS integer LANGUAGE sql STABLE SET search_path=''
AS $fn$
 SELECT 3-COALESCE((SELECT used_lives FROM public.lab_v2_monthly_lives
   WHERE user_id=p_user AND month_start=p_period),0);
$fn$;

CREATE FUNCTION public.lab_debit_reading_life(p_user uuid,p_period date)
RETURNS boolean LANGUAGE plpgsql SET search_path=''
AS $fn$
BEGIN
 INSERT INTO public.lab_v2_monthly_lives AS wallet(user_id,month_start,used_lives)
  VALUES(p_user,p_period,1)
 ON CONFLICT(user_id,month_start) DO UPDATE
  SET used_lives=wallet.used_lives+1 WHERE wallet.used_lives<3;
 RETURN FOUND;
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_reading_life_period(timestamptz),
 public.lab_reading_lives_left(uuid,date),public.lab_debit_reading_life(uuid,date)
 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.lab_game_sync()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_at timestamptz;
 v_today date;
 v_run public.lab_game_runs%ROWTYPE;
 v_stats public.lab_game_stats%ROWTYPE;
 v_inc public.lab_game_reading_incidents%ROWTYPE;
 v_day integer;
 v_waiting boolean;
 v_checked jsonb;
 v_run_xp integer:=0;
 v_rescue jsonb;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Faça login para participar'; END IF;
 INSERT INTO public.lab_game_stats(user_id,display_name)
 SELECT v_user, CASE
   WHEN length(btrim(coalesce(u.raw_user_meta_data->>'display_name',''))) BETWEEN 2 AND 60
     THEN btrim(u.raw_user_meta_data->>'display_name') ELSE 'Leitor LAB' END
 FROM auth.users u WHERE u.id=v_user
 ON CONFLICT(user_id) DO NOTHING;
 -- All V1 writers lock stats first. Capture server time after acquiring the lock.
 SELECT * INTO v_stats FROM public.lab_game_stats WHERE user_id=v_user FOR UPDATE;
 v_at:=clock_timestamp();
 v_today:=(v_at AT TIME ZONE 'America/Sao_Paulo')::date;
 SELECT * INTO v_run FROM public.lab_game_runs WHERE user_id=v_user
  ORDER BY (status='active') DESC,created_at DESC,id DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN
  INSERT INTO public.lab_game_runs(user_id,started_on,stage_available_at,stage_deadline_at)
   VALUES(v_user,v_today,v_at,v_at+interval '24 hours') RETURNING * INTO v_run;
 END IF;
 IF v_run.status='active' AND v_run.stage_available_at IS NULL THEN
  UPDATE public.lab_game_runs SET stage_available_at=v_at,stage_deadline_at=v_at+interval '24 hours'
    WHERE id=v_run.id RETURNING * INTO v_run;
 END IF;

 v_waiting:=v_run.status='active' AND v_at<v_run.stage_available_at;
 v_day:=LEAST(365,CASE WHEN v_waiting THEN GREATEST(v_run.completed_days,1) ELSE v_run.completed_days+1 END);
 IF v_run.status='active' AND v_at>=v_run.stage_deadline_at THEN
  INSERT INTO public.lab_game_reading_incidents(run_id,day_number,occurred_at,month_start)
   VALUES(v_run.id,v_day,v_run.stage_deadline_at,public.lab_reading_life_period(v_run.stage_deadline_at))
   ON CONFLICT DO NOTHING;
  SELECT * INTO v_inc FROM public.lab_game_reading_incidents WHERE run_id=v_run.id AND day_number=v_day;
  IF public.lab_reading_lives_left(v_user,v_inc.month_start)=0 THEN
   UPDATE public.lab_game_runs SET status='failed',
     finished_on=(v_run.stage_deadline_at AT TIME ZONE 'America/Sao_Paulo')::date
    WHERE id=v_run.id RETURNING * INTO v_run;
  ELSE
   v_rescue:=jsonb_build_object('stage',v_day,'expired_at',v_run.stage_deadline_at,
    'remaining_lives',public.lab_reading_lives_left(v_user,v_inc.month_start));
  END IF;
 END IF;

 SELECT COALESCE(jsonb_agg(chapter_id ORDER BY chapter_id),'[]'::jsonb) INTO v_checked
 FROM public.lab_game_chapter_checks WHERE run_id=v_run.id AND day_number=v_day;
 IF v_run.status<>'failed' THEN
  SELECT (count(*)*10)::integer INTO v_run_xp FROM public.lab_game_chapter_checks WHERE run_id=v_run.id;
  v_run_xp:=v_run_xp + COALESCE((SELECT bonus_xp FROM public.lab_game_cycle_awards WHERE run_id=v_run.id),0)
    + COALESCE((SELECT SUM(awarded_xp)::integer FROM public.lab_game_video_rewards
       WHERE user_id=v_user AND confirmed_at>=v_run.created_at),0);
 END IF;

 RETURN jsonb_build_object(
  'run_id',v_run.id,'status',v_run.status,'day',v_day,'completed_days',v_run.completed_days,
  'best_days',v_stats.best_days,'total_xp',v_run_xp,'historical_xp',v_stats.total_xp,
  'total_completed_days',v_stats.total_completed_days,'display_name',v_stats.display_name,
  'leaderboard_opt_in',v_stats.leaderboard_opt_in,'checked',v_checked,'today',v_today,
  'server_at',v_at,'day_ends_at',CASE WHEN v_run.status='active' THEN
    CASE WHEN v_waiting THEN v_run.stage_available_at ELSE v_run.stage_deadline_at END END,
  'remaining_lives_this_month',public.lab_reading_lives_left(v_user,public.lab_reading_life_period(v_at)),
  'rescue',v_rescue,'finished',v_run.status='completed'
 );
END;
$fn$;

-- The submitted expiry identifies the offer shown on-screen so a retry can never buy another life.
CREATE FUNCTION public.lab_game_life_action(p_run uuid,p_expired_at timestamptz,p_use_life boolean)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_state jsonb;
 v_inc public.lab_game_reading_incidents%ROWTYPE;
 v_at timestamptz;
BEGIN
 IF v_user IS NULL OR p_use_life IS NULL THEN RAISE EXCEPTION 'Ação de jornada inválida'; END IF;
 v_state:=public.lab_game_sync();
 IF (v_state->>'run_id')::uuid IS DISTINCT FROM p_run
   OR ((v_state->'rescue'->>'expired_at')::timestamptz) IS DISTINCT FROM p_expired_at
   OR v_state->'rescue' IS NULL OR v_state->'rescue'='null'::jsonb THEN RETURN v_state; END IF;
 SELECT * INTO STRICT v_inc FROM public.lab_game_reading_incidents
  WHERE run_id=p_run AND day_number=(v_state->>'day')::integer FOR UPDATE;
 v_at:=clock_timestamp();
 IF NOT p_use_life OR NOT public.lab_debit_reading_life(v_user,v_inc.month_start) THEN
  UPDATE public.lab_game_runs SET status='failed',finished_on=(v_at AT TIME ZONE 'America/Sao_Paulo')::date
   WHERE id=p_run AND user_id=v_user;
 ELSE
  UPDATE public.lab_game_reading_incidents
   SET lives_consumed=lives_consumed+1,last_rescue_deadline=v_at+interval '24 hours'
   WHERE run_id=p_run AND day_number=v_inc.day_number;
  UPDATE public.lab_game_runs SET stage_deadline_at=v_at+interval '24 hours'
   WHERE id=p_run AND user_id=v_user;
 END IF;
 RETURN public.lab_game_sync();
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_game_life_action(uuid,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lab_game_life_action(uuid,timestamptz,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.lab_game_restart_completed()
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_latest public.lab_game_runs%ROWTYPE;
 v_at timestamptz;
 v_today date;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
 PERFORM 1 FROM public.lab_game_stats WHERE user_id=v_user FOR UPDATE;
 v_at:=clock_timestamp();
 v_today:=(v_at AT TIME ZONE 'America/Sao_Paulo')::date;
 SELECT * INTO v_latest FROM public.lab_game_runs WHERE user_id=v_user
 ORDER BY (status='active') DESC,created_at DESC,id DESC LIMIT 1;
 IF NOT FOUND OR v_latest.status='active' THEN RETURN public.lab_game_sync(); END IF;
 IF v_latest.status='completed' AND v_latest.finished_on>=v_today
  THEN RAISE EXCEPTION 'Uma nova jornada só poderá começar amanhã'; END IF;
 INSERT INTO public.lab_game_runs(user_id,started_on,stage_available_at,stage_deadline_at)
 VALUES(v_user,v_today,v_at,v_at+interval '24 hours');
 RETURN public.lab_game_sync();
END;
$fn$;

-- An elapsed clock never debits a life. Advancing after a completed step opens
-- the next 24-hour window at its eligible server timestamp.
CREATE OR REPLACE FUNCTION public.lab_v2_resolve(p_run uuid,p_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_run public.lab_v2_runs%ROWTYPE;
 v_stage public.lab_v2_stages%ROWTYPE;
 v_inc public.lab_v2_incidents%ROWTYPE;
 v_deadline timestamptz;
 v_next timestamptz;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Entre na sua conta'; END IF;
 SELECT * INTO STRICT v_run FROM public.lab_v2_runs WHERE id=p_run AND user_id=v_user FOR UPDATE;
 IF v_run.status<>'active' OR NOT EXISTS (SELECT 1 FROM public.lab_v2_release_controls WHERE enabled) THEN RETURN; END IF;
 SELECT * INTO v_stage FROM public.lab_v2_stages WHERE run_id=p_run
   ORDER BY day_number DESC LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 IF v_stage.completed_at IS NOT NULL THEN
  v_next:=GREATEST(v_stage.activated_at+interval '24 hours',v_stage.completed_at);
  IF p_at<v_next OR v_stage.day_number>=v_run.plan_length THEN RETURN; END IF;
  UPDATE public.lab_v2_stages SET transitioned_at=v_next
   WHERE run_id=p_run AND day_number=v_stage.day_number AND transitioned_at IS NULL;
  INSERT INTO public.lab_v2_stages(run_id,day_number,activated_at)
   VALUES(p_run,v_stage.day_number+1,v_next) RETURNING * INTO v_stage;
 END IF;
 SELECT * INTO v_inc FROM public.lab_v2_incidents
  WHERE run_id=p_run AND day_number=v_stage.day_number;
 v_deadline:=COALESCE(v_inc.last_rescue_deadline,v_stage.activated_at+interval '24 hours');
 IF p_at<v_deadline THEN RETURN; END IF;
 IF v_inc.run_id IS NULL THEN
  INSERT INTO public.lab_v2_incidents(run_id,day_number,occurred_at,month_start)
   VALUES(p_run,v_stage.day_number,v_deadline,public.lab_reading_life_period(v_deadline)) RETURNING * INTO v_inc;
 END IF;
 IF public.lab_reading_lives_left(v_user,v_inc.month_start)=0 THEN
  UPDATE public.lab_v2_runs SET status='failed',finished_at=v_deadline WHERE id=p_run AND status='active';
 END IF;
END;
$fn$;

CREATE FUNCTION public.lab_v2_life_action(p_run uuid,p_expired_at timestamptz,p_use_life boolean)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_state jsonb;
 v_inc public.lab_v2_incidents%ROWTYPE;
 v_at timestamptz;
BEGIN
 IF v_user IS NULL OR p_use_life IS NULL THEN RAISE EXCEPTION 'Ação de jornada inválida'; END IF;
 v_state:=public.lab_v2_sync(p_run);
 IF ((v_state->'rescue'->>'expired_at')::timestamptz) IS DISTINCT FROM p_expired_at
  OR v_state->'rescue' IS NULL OR v_state->'rescue'='null'::jsonb THEN RETURN v_state; END IF;
 SELECT * INTO STRICT v_inc FROM public.lab_v2_incidents
  WHERE run_id=p_run AND day_number=(v_state->>'stage')::integer FOR UPDATE;
 v_at:=clock_timestamp();
 IF NOT p_use_life OR NOT public.lab_debit_reading_life(v_user,v_inc.month_start) THEN
  UPDATE public.lab_v2_runs SET status='failed',finished_at=v_at WHERE id=p_run AND user_id=v_user;
 ELSE
  UPDATE public.lab_v2_incidents SET lives_consumed=lives_consumed+1,last_rescue_deadline=v_at+interval '24 hours'
   WHERE run_id=p_run AND day_number=v_inc.day_number;
 END IF;
 RETURN public.lab_v2_sync(p_run);
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_v2_life_action(uuid,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.lab_v2_life_action(uuid,timestamptz,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.lab_game_begin_chapter(p_chapter_id text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_run public.lab_game_runs%ROWTYPE;
  v_at timestamptz;
  v_state jsonb;
  v_day integer;
  v_started timestamptz;
  v_minimum_seconds integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  IF p_chapter_id IS NULL OR p_chapter_id !~ '^[0-9]{1,2}:[0-9]{1,3}$'
  THEN RAISE EXCEPTION 'Capítulo inválido'; END IF;

  v_state:=public.lab_game_sync();
  IF v_state->>'status'<>'active' OR v_state->'rescue'<>'null'::jsonb THEN
    RETURN jsonb_build_object('finished',true,'rescue_required',v_state->'rescue'<>'null'::jsonb);
  END IF;
  SELECT * INTO v_run
    FROM public.lab_game_runs
   WHERE user_id = v_user AND status = 'active'
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jornada ativa não encontrada'; END IF;

  v_at := clock_timestamp();
  v_day := v_run.completed_days+1;
  IF v_at>=v_run.stage_deadline_at THEN
    RETURN jsonb_build_object('rescue_required',true,'state',public.lab_game_sync());
  END IF;
  IF v_at<v_run.stage_available_at THEN RAISE EXCEPTION 'A próxima etapa ainda não foi liberada'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_game_plan_chapters p
     WHERE p.version = 1 AND p.day_number = v_day AND p.chapter_id = p_chapter_id
  ) THEN RAISE EXCEPTION 'Este capítulo não pertence à leitura de hoje'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.lab_game_chapter_checks c
     WHERE c.run_id = v_run.id AND c.day_number = v_day AND c.chapter_id = p_chapter_id
  ) THEN
    RETURN jsonb_build_object('already_confirmed', true, 'minimum_read_seconds', 0);
  END IF;

  v_minimum_seconds := public.lab_chapter_minimum_read_seconds(p_chapter_id);
  -- Reopening the same chapter does not reset the server timestamp.
  INSERT INTO public.lab_game_chapter_read_sessions(run_id, day_number, chapter_id, started_at)
  VALUES (v_run.id, v_day, p_chapter_id, clock_timestamp())
  ON CONFLICT (run_id, day_number, chapter_id) DO NOTHING;
  SELECT s.started_at INTO v_started
    FROM public.lab_game_chapter_read_sessions s
   WHERE s.run_id = v_run.id AND s.day_number = v_day AND s.chapter_id = p_chapter_id;

  RETURN jsonb_build_object(
    'run_id', v_run.id,
    'day', v_day,
    'chapter_id', p_chapter_id,
    'minimum_read_seconds', v_minimum_seconds,
    'eligible_at', v_started + v_minimum_seconds * interval '1 second'
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.lab_game_confirm_chapter(p_chapter_id text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_run public.lab_game_runs%ROWTYPE;
  v_state jsonb;
  v_next timestamptz;
  v_today date;
  v_at timestamptz;
  v_day integer;
  v_expected integer;
  v_have integer;
  v_new integer;
  v_all integer;
  v_plan_count integer;
  v_started timestamptz;
  v_minimum_seconds integer;
  v_cycle integer;
  v_bonus integer;
  v_added integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Autenticação necessária'; END IF;
  IF p_chapter_id IS NULL OR p_chapter_id !~ '^[0-9]{1,2}:[0-9]{1,3}$'
  THEN RAISE EXCEPTION 'Capítulo inválido'; END IF;

  v_state:=public.lab_game_sync();
  IF v_state->>'status'<>'active' OR v_state->'rescue'<>'null'::jsonb THEN RETURN v_state; END IF;
  SELECT * INTO STRICT v_run FROM public.lab_game_runs
   WHERE user_id=v_user AND status='active' FOR UPDATE;
  v_at:=clock_timestamp();
  IF v_at>=v_run.stage_deadline_at OR v_at<v_run.stage_available_at THEN RETURN public.lab_game_sync(); END IF;
  v_today:=(v_at AT TIME ZONE 'America/Sao_Paulo')::date;
  v_day:=v_run.completed_days+1;
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_game_plan_chapters p
     WHERE p.version = 1 AND p.day_number = v_day AND p.chapter_id = p_chapter_id
  ) THEN RAISE EXCEPTION 'Este capítulo não pertence à leitura de hoje'; END IF;

  -- A recorded retry is safe and never earns XP twice.
  IF EXISTS (
    SELECT 1 FROM public.lab_game_chapter_checks c
     WHERE c.run_id = v_run.id AND c.day_number = v_day AND c.chapter_id = p_chapter_id
  ) THEN RETURN public.lab_game_sync(); END IF;

  v_minimum_seconds := public.lab_chapter_minimum_read_seconds(p_chapter_id);
  SELECT s.started_at INTO v_started
    FROM public.lab_game_chapter_read_sessions s
   WHERE s.run_id = v_run.id AND s.day_number = v_day AND s.chapter_id = p_chapter_id
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Abra este capítulo para iniciar a leitura'; END IF;
  IF v_at < v_started + v_minimum_seconds * interval '1 second' THEN
    RAISE EXCEPTION 'Leitura muito rápida: aguarde ao menos % segundos desde o início no servidor',
      v_minimum_seconds;
  END IF;

  INSERT INTO public.lab_game_chapter_checks
    (run_id, day_number, chapter_id, read_on, confirmed_at)
  VALUES (v_run.id, v_day, p_chapter_id, v_today, v_at)
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_new = ROW_COUNT;
  IF v_new > 0 THEN
    UPDATE public.lab_game_stats
       SET total_xp = total_xp + 10, updated_at = v_at
     WHERE user_id = v_user;
  END IF;
  DELETE FROM public.lab_game_chapter_read_sessions s
   WHERE s.run_id = v_run.id AND s.day_number = v_day AND s.chapter_id = p_chapter_id;

  SELECT COUNT(*) INTO v_have
    FROM public.lab_game_chapter_checks c
   WHERE c.run_id = v_run.id AND c.day_number = v_day;
  SELECT COUNT(*) INTO v_expected
    FROM public.lab_game_plan_chapters p
   WHERE p.version = 1 AND p.day_number = v_day;

  IF v_have = v_expected AND v_run.completed_days < v_day THEN
    -- A final award requires the complete canonical 1,189-chapter plan.
    IF v_day = 365 THEN
      SELECT COUNT(*) INTO v_all FROM public.lab_game_chapter_checks c
       WHERE c.run_id = v_run.id;
      SELECT COUNT(*) INTO v_plan_count FROM public.lab_game_plan_chapters p
       WHERE p.version = 1;
      IF v_all <> 1189 OR v_plan_count <> 1189 OR EXISTS (
        SELECT 1
          FROM public.lab_game_chapter_checks c
          LEFT JOIN public.lab_game_plan_chapters p
            ON p.version = 1 AND p.day_number = c.day_number AND p.chapter_id = c.chapter_id
         WHERE c.run_id = v_run.id AND p.chapter_id IS NULL
      ) THEN
        RAISE EXCEPTION 'A jornada anual não contém todos os capítulos previstos';
      END IF;
    END IF;

    v_next:=GREATEST(v_run.stage_available_at+interval '24 hours',v_at);
    UPDATE public.lab_game_runs
       SET completed_days = v_day,
           stage_available_at=v_next,
           stage_deadline_at=v_next+interval '24 hours',
           status = CASE WHEN v_day = 365 THEN 'completed' ELSE 'active' END,
           finished_on = CASE WHEN v_day = 365 THEN v_today ELSE NULL END
     WHERE id = v_run.id;
    UPDATE public.lab_game_stats
       SET best_days = GREATEST(best_days, v_day),
           total_completed_days = total_completed_days + 1,
           updated_at = v_at
     WHERE user_id = v_user;

    IF v_day = 365 THEN
      SELECT COUNT(*)::integer INTO v_cycle
        FROM public.lab_game_runs r
       WHERE r.user_id = v_user AND r.status = 'completed';
      IF v_cycle < 1 OR v_cycle > 100000 THEN
        RAISE EXCEPTION 'Quantidade de ciclos fora do limite técnico';
      END IF;
      v_bonus := 10000 + (v_cycle - 1) * 2500;
      INSERT INTO public.lab_game_cycle_awards(run_id, user_id, cycle_number, bonus_xp)
      VALUES (v_run.id, v_user, v_cycle, v_bonus)
      ON CONFLICT (run_id) DO NOTHING;
      GET DIAGNOSTICS v_added = ROW_COUNT;
      IF v_added = 1 THEN
        UPDATE public.lab_game_stats
           SET total_xp = total_xp + v_bonus, updated_at = v_at
         WHERE user_id = v_user;
      END IF;
    END IF;
  END IF;

  RETURN public.lab_game_sync();
END;
$fn$;

CREATE OR REPLACE FUNCTION public.lab_v2_sync(p_run uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
  v_user uuid:=auth.uid();
  v_run public.lab_v2_runs%ROWTYPE;
  v_stage public.lab_v2_stages%ROWTYPE;
  v_run_xp integer;
  v_bonus_xp integer;
  v_video_xp integer;
  v_study_xp integer;
  v_study_count integer;
  v_historic_studies integer;
  v_legacy_best integer;
  v_previous_completed integer;
  v_completed_stages integer;
  v_checked jsonb;
  v_award jsonb;
  v_best_days integer;
  v_remaining integer;
  v_period date;
  v_at timestamptz;
  v_deadline timestamptz;
  v_inc public.lab_v2_incidents%ROWTYPE;
  v_rescue jsonb;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Entre na sua conta'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,2116));
  v_at:=clock_timestamp();
  PERFORM public.lab_v2_resolve(p_run,v_at);
  SELECT * INTO v_run FROM public.lab_v2_runs WHERE id=p_run AND user_id=v_user;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jornada não encontrada'; END IF;
  SELECT * INTO v_stage FROM public.lab_v2_stages
    WHERE run_id=p_run ORDER BY day_number DESC LIMIT 1;
  SELECT COALESCE(COUNT(c.chapter_id)*10,0)-COALESCE((
     SELECT SUM(s.late_penalty) FROM public.lab_v2_stages s WHERE s.run_id=p_run
  ),0) INTO v_run_xp FROM public.lab_v2_chapter_checks c WHERE c.run_id=p_run;
  SELECT COALESCE(MAX(completed),0) INTO v_best_days FROM (
    SELECT r.id,COUNT(s.day_number)::integer AS completed
    FROM public.lab_v2_runs r LEFT JOIN public.lab_v2_stages s
      ON s.run_id=r.id AND s.completed_at IS NOT NULL
    WHERE r.user_id=v_user GROUP BY r.id
  ) records;
  SELECT COALESCE(SUM(awarded_xp),0)::integer,COUNT(*)::integer
    INTO v_study_xp,v_study_count FROM public.lab_v2_study_rewards WHERE run_id=p_run;
  SELECT COUNT(*) INTO v_historic_studies FROM public.lab_v2_study_rewards sr
   JOIN public.lab_v2_runs r ON r.id=sr.run_id WHERE r.user_id=v_user;
  SELECT COALESCE(SUM(awarded_xp),0)::integer INTO v_video_xp
    FROM public.lab_v2_video_rewards vr WHERE vr.run_id=p_run;
  SELECT COALESCE(a.bonus_xp,0) INTO v_bonus_xp
    FROM public.lab_v2_cycle_awards a WHERE a.run_id=p_run;
  v_bonus_xp:=COALESCE(v_bonus_xp,0);
  SELECT COALESCE(MAX(s.best_days),0) INTO v_legacy_best
    FROM public.lab_game_stats s WHERE s.user_id=v_user;
  v_best_days:=GREATEST(v_best_days,v_legacy_best);
  SELECT COUNT(*) INTO v_previous_completed FROM public.lab_game_runs
    WHERE user_id=v_user AND status='completed';
  SELECT COUNT(*) INTO v_completed_stages FROM public.lab_v2_stages
    WHERE run_id=p_run AND completed_at IS NOT NULL;
  SELECT COALESCE(jsonb_agg(chapter_id ORDER BY chapter_id),'[]'::jsonb)
    INTO v_checked FROM public.lab_v2_chapter_checks
   WHERE run_id=p_run AND day_number=v_stage.day_number;
  SELECT to_jsonb(a) INTO v_award FROM public.lab_v2_cycle_awards a
    WHERE a.run_id=p_run;
  v_period:=date_trunc('month',v_at AT TIME ZONE 'America/Sao_Paulo')::date;
  SELECT 3-COALESCE((SELECT lives.used_lives FROM public.lab_v2_monthly_lives lives
    WHERE lives.user_id=v_user AND lives.month_start=v_period),0) INTO v_remaining;
  SELECT * INTO v_inc FROM public.lab_v2_incidents WHERE run_id=p_run AND day_number=v_stage.day_number;
  v_deadline:=COALESCE(v_inc.last_rescue_deadline,v_stage.activated_at+interval '24 hours');
  IF v_run.status='active' AND v_stage.completed_at IS NULL AND v_inc.run_id IS NOT NULL AND v_at>=v_deadline THEN
   v_rescue:=jsonb_build_object('stage',v_stage.day_number,'expired_at',v_deadline,'remaining_lives',public.lab_reading_lives_left(v_user,v_inc.month_start));
  END IF;
  IF v_run.status='failed' THEN
   v_run_xp:=0; v_bonus_xp:=0; v_video_xp:=0; v_study_xp:=0;
  END IF;
  RETURN jsonb_build_object(
    'run_id',v_run.id,'status',v_run.status,
    'plan_length',v_run.plan_length,
    'stage',v_stage.day_number,
    'activated_at',v_stage.activated_at,
    'completed_at',v_stage.completed_at,
    'next_eligible_at',CASE WHEN v_stage.completed_at IS NULL THEN NULL
      ELSE GREATEST(v_stage.activated_at+interval '24 hours',v_stage.completed_at) END,
    'normal_deadline_at',v_deadline,
    'grace_deadline_at',v_deadline,'rescue',v_rescue,
    'run_xp',GREATEST(v_run_xp,0)+v_bonus_xp+v_video_xp+v_study_xp,
    'reading_xp',GREATEST(v_run_xp,0),'video_xp',v_video_xp,'study_xp',v_study_xp,
    'studies_this_run',v_study_count,'studies_completed_historical',v_historic_studies,
    'cycle_bonus_xp',v_bonus_xp,
    'checked',v_checked,'completed_stages',v_completed_stages,
    'completed_bibles_historical',v_previous_completed+(
       SELECT COUNT(*) FROM public.lab_v2_cycle_awards a WHERE a.user_id=v_user),
    'cycle_award',v_award,'best_completed_stages',v_best_days,
    'remaining_lives_this_month',v_remaining,'server_at',v_at
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.lab_v2_begin_chapter(p_run uuid, p_stage integer, p_chapter text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_run public.lab_v2_runs%ROWTYPE;
  v_stage public.lab_v2_stages%ROWTYPE;
  v_at timestamptz;
  v_started timestamptz;
  v_minimum_seconds integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Entre na sua conta'; END IF;
  IF p_run IS NULL OR p_stage IS NULL OR p_stage < 1 OR p_stage > 366
     OR p_chapter IS NULL OR p_chapter !~ '^[0-9]{1,2}:[0-9]{1,3}$'
  THEN RAISE EXCEPTION 'Referência de leitura inválida'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 2116));
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_release_controls c WHERE c.singleton = true AND c.enabled = true
  ) THEN RAISE EXCEPTION 'Jornada V2 não liberada neste ambiente'; END IF;

  v_at := clock_timestamp();
  PERFORM public.lab_v2_resolve(p_run, v_at);
  SELECT * INTO v_run
    FROM public.lab_v2_runs r
   WHERE r.id = p_run AND r.user_id = v_user
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jornada não encontrada'; END IF;
  IF v_run.status <> 'active' THEN
    RETURN jsonb_build_object('already_started', false, 'finished', true);
  END IF;
  SELECT * INTO v_stage
    FROM public.lab_v2_stages s
   WHERE s.run_id = p_run AND s.day_number = p_stage
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ative esta etapa antes de ler'; END IF;
  IF v_stage.completed_at IS NOT NULL OR v_stage.transitioned_at IS NOT NULL
  THEN RAISE EXCEPTION 'Etapa encerrada'; END IF;
  IF p_stage <> (
    SELECT max(s.day_number) FROM public.lab_v2_stages s WHERE s.run_id = p_run
  ) THEN RAISE EXCEPTION 'Apenas a etapa ativa permite leitura'; END IF;
  IF v_at>=COALESCE(
    (SELECT last_rescue_deadline FROM public.lab_v2_incidents WHERE run_id=p_run AND day_number=p_stage),
    v_stage.activated_at+interval '24 hours'
  ) THEN
    RETURN jsonb_build_object('rescue_required',true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_plan_chapters p
     WHERE p.plan_length = v_run.plan_length
       AND p.day_number = p_stage
       AND p.chapter_id = p_chapter
  ) THEN RAISE EXCEPTION 'Capítulo não pertence à etapa ativa'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.lab_v2_chapter_checks c
     WHERE c.run_id = p_run AND c.day_number = p_stage AND c.chapter_id = p_chapter
  ) THEN
    RETURN jsonb_build_object('already_confirmed', true, 'minimum_read_seconds', 0);
  END IF;

  v_minimum_seconds := public.lab_chapter_minimum_read_seconds(p_chapter);
  INSERT INTO public.lab_v2_chapter_read_sessions(run_id, day_number, chapter_id, started_at)
  VALUES (p_run, p_stage, p_chapter, clock_timestamp())
  ON CONFLICT (run_id, day_number, chapter_id) DO NOTHING;
  SELECT s.started_at INTO v_started
    FROM public.lab_v2_chapter_read_sessions s
   WHERE s.run_id = p_run AND s.day_number = p_stage AND s.chapter_id = p_chapter;

  RETURN jsonb_build_object(
    'run_id', p_run,
    'stage', p_stage,
    'chapter_id', p_chapter,
    'minimum_read_seconds', v_minimum_seconds,
    'eligible_at', v_started + v_minimum_seconds * interval '1 second'
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.lab_v2_confirm(p_run uuid, p_stage integer, p_chapter text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_user uuid := auth.uid();
  v_run public.lab_v2_runs%ROWTYPE;
  v_stage public.lab_v2_stages%ROWTYPE;
  v_at timestamptz;
  v_started timestamptz;
  v_minimum_seconds integer;
  v_have integer;
  v_expected integer;
  v_penalty smallint;
  v_cycle integer;
  v_bonus integer;
  v_perfect boolean;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Entre na sua conta'; END IF;
  IF p_run IS NULL OR p_stage IS NULL OR p_stage < 1 OR p_stage > 366
     OR p_chapter IS NULL OR p_chapter !~ '^[0-9]{1,2}:[0-9]{1,3}$'
  THEN RAISE EXCEPTION 'Referência de leitura inválida'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 2116));
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_release_controls c WHERE c.singleton = true AND c.enabled = true
  ) THEN RAISE EXCEPTION 'Jornada V2 não liberada neste ambiente'; END IF;

  v_at := clock_timestamp();
  PERFORM public.lab_v2_resolve(p_run, v_at);
  SELECT * INTO v_run
    FROM public.lab_v2_runs r
   WHERE r.id = p_run AND r.user_id = v_user
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Jornada não encontrada'; END IF;
  IF v_run.status <> 'active' THEN RETURN public.lab_v2_sync(p_run); END IF;
  SELECT * INTO v_stage
    FROM public.lab_v2_stages s
   WHERE s.run_id = p_run AND s.day_number = p_stage
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ative esta etapa antes de ler'; END IF;

  -- A retry of a confirmed chapter remains idempotent and grants no duplicate XP.
  IF EXISTS (
    SELECT 1 FROM public.lab_v2_chapter_checks c
     WHERE c.run_id = p_run AND c.day_number = p_stage AND c.chapter_id = p_chapter
  ) THEN RETURN public.lab_v2_sync(p_run); END IF;
  IF v_stage.completed_at IS NOT NULL OR v_stage.transitioned_at IS NOT NULL
  THEN RAISE EXCEPTION 'Etapa encerrada'; END IF;
  IF v_at>=COALESCE(
    (SELECT last_rescue_deadline FROM public.lab_v2_incidents WHERE run_id=p_run AND day_number=p_stage),
    v_stage.activated_at+interval '24 hours'
  ) THEN
    RETURN public.lab_v2_sync(p_run);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.lab_v2_plan_chapters p
     WHERE p.plan_length = v_run.plan_length
       AND p.day_number = p_stage
       AND p.chapter_id = p_chapter
  ) THEN RAISE EXCEPTION 'Capítulo não pertence à etapa ativa'; END IF;
  IF p_stage <> (
    SELECT max(s.day_number) FROM public.lab_v2_stages s WHERE s.run_id = p_run
  ) THEN RAISE EXCEPTION 'Apenas a etapa ativa permite confirmação'; END IF;

  v_minimum_seconds := public.lab_chapter_minimum_read_seconds(p_chapter);
  SELECT s.started_at INTO v_started
    FROM public.lab_v2_chapter_read_sessions s
   WHERE s.run_id = p_run AND s.day_number = p_stage AND s.chapter_id = p_chapter
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Abra este capítulo para iniciar a leitura'; END IF;
  IF v_at < v_started + v_minimum_seconds * interval '1 second' THEN
    RAISE EXCEPTION 'Leitura muito rápida: aguarde ao menos % segundos desde o início no servidor',
      v_minimum_seconds;
  END IF;

  INSERT INTO public.lab_v2_chapter_checks(run_id, day_number, chapter_id, confirmed_at)
  VALUES (p_run, p_stage, p_chapter, v_at)
  ON CONFLICT DO NOTHING;
  SELECT count(*) INTO v_have
    FROM public.lab_v2_chapter_checks c
   WHERE c.run_id = p_run AND c.day_number = p_stage;
  SELECT count(*) INTO v_expected
    FROM public.lab_v2_plan_chapters p
   WHERE p.plan_length = v_run.plan_length AND p.day_number = p_stage;
  IF v_have = v_expected THEN
    UPDATE public.lab_v2_stages s SET completed_at = v_at
     WHERE s.run_id = p_run AND s.day_number = p_stage;
    IF p_stage = v_run.plan_length THEN
      v_penalty := v_stage.late_penalty;
      UPDATE public.lab_v2_stages s
         SET transitioned_at = v_at, late_penalty = v_penalty
       WHERE s.run_id = p_run AND s.day_number = p_stage;
      UPDATE public.lab_v2_runs r SET status = 'completed', finished_at = v_at
       WHERE r.id = p_run;
      SELECT count(*) + 1 INTO v_cycle
        FROM public.lab_v2_cycle_awards a WHERE a.user_id = v_user;
      SELECT NOT EXISTS (
        SELECT 1 FROM public.lab_v2_stages s
         WHERE s.run_id = p_run
           AND (s.late_penalty <> 0 OR s.completed_at IS NULL OR s.transitioned_at IS NULL)
      ) AND NOT EXISTS (
        SELECT 1 FROM public.lab_v2_incidents i WHERE i.run_id = p_run
      ) INTO v_perfect;
      v_bonus := 10000 + (v_cycle - 1) * 2500;
      INSERT INTO public.lab_v2_cycle_awards
        (run_id, user_id, cycle_number, bonus_xp, perfect_constancy)
      VALUES (p_run, v_user, v_cycle, v_bonus, v_perfect)
      ON CONFLICT (run_id) DO NOTHING;
    END IF;
  END IF;

  DELETE FROM public.lab_v2_chapter_read_sessions s
   WHERE s.run_id = p_run AND s.day_number = p_stage AND s.chapter_id = p_chapter;
  RETURN public.lab_v2_sync(p_run);
END;
$fn$;

-- Only the first V2 stage is activated on request. All following windows are
-- settled by the server from the previous stage's schedule and completion.
CREATE OR REPLACE FUNCTION public.lab_v2_activate(p_run uuid,p_stage integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_state jsonb;
BEGIN
 IF v_user IS NULL THEN RAISE EXCEPTION 'Entre na sua conta'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.lab_v2_release_controls WHERE enabled)
  THEN RAISE EXCEPTION 'Jornada V2 não liberada neste ambiente'; END IF;
 IF p_stage IS NULL OR p_stage NOT BETWEEN 1 AND 366 THEN RAISE EXCEPTION 'Etapa inválida'; END IF;
 v_state:=public.lab_v2_sync(p_run);
 IF v_state->>'status'<>'active' OR (v_state->>'stage')::integer=p_stage THEN RETURN v_state; END IF;
 IF v_state->>'stage' IS NOT NULL OR p_stage<>1 THEN
  RAISE EXCEPTION 'A etapa solicitada ainda não está disponível';
 END IF;
 INSERT INTO public.lab_v2_stages(run_id,day_number,activated_at) VALUES(p_run,1,clock_timestamp());
 RETURN public.lab_v2_sync(p_run);
END;
$fn$;

-- Study/library access follows the effective deadline while confirmed chapters stay visible.
CREATE OR REPLACE FUNCTION public.lab_released_chapters_for(p_user uuid)
RETURNS TABLE(chapter_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
 WITH active_v2 AS (
  SELECT id,plan_length FROM public.lab_v2_runs WHERE user_id=p_user AND status='active'
 ), latest_v2_stage AS (
  SELECT s.*,r.plan_length,i.last_rescue_deadline FROM active_v2 r
  JOIN public.lab_v2_stages s ON s.run_id=r.id
  LEFT JOIN public.lab_v2_incidents i ON i.run_id=s.run_id AND i.day_number=s.day_number
  ORDER BY s.day_number DESC LIMIT 1
 )
 SELECT checks.chapter_id FROM public.lab_game_runs r
 JOIN public.lab_game_chapter_checks checks ON checks.run_id=r.id WHERE r.user_id=p_user
 UNION
 SELECT checks.chapter_id FROM public.lab_v2_runs r
 JOIN public.lab_v2_chapter_checks checks ON checks.run_id=r.id WHERE r.user_id=p_user
 UNION
 SELECT p.chapter_id FROM public.lab_game_runs r JOIN public.lab_game_plan_chapters p
 ON p.version=1 AND p.day_number=r.completed_days+1
 WHERE r.user_id=p_user AND r.status='active' AND now()>=r.stage_available_at
 AND now()<r.stage_deadline_at AND NOT EXISTS (SELECT 1 FROM active_v2)
 UNION
 SELECT p.chapter_id FROM latest_v2_stage s JOIN public.lab_v2_plan_chapters p
 ON p.plan_length=s.plan_length AND p.day_number=s.day_number
 WHERE s.completed_at IS NULL AND s.transitioned_at IS NULL
 AND now()<COALESCE(s.last_rescue_deadline,s.activated_at+interval '24 hours');
$fn$;

COMMIT;
