-- Use only the disposable migrated database. Changes and synthetic accounts are rolled back.
BEGIN;

DO $test$
DECLARE
 reader uuid:=gen_random_uuid();
 run uuid;
 restarted uuid;
 pending jsonb;
 state jsonb;
 replay jsonb;
 expires timestamptz;
 reviewed text;
 unread text;
 life integer;
 placed_at timestamptz;
 released text[];
BEGIN
 INSERT INTO auth.users(id) VALUES(reader);
 PERFORM set_config('request.jwt.claim.sub',reader::text,true);
 PERFORM set_config('app.test_user',reader::text,true);
 INSERT INTO public.lab_game_stats(user_id,best_days,total_completed_days,total_xp)
  VALUES(reader,4,4,120);
 INSERT INTO public.lab_game_runs(user_id,started_on,completed_days,stage_available_at,stage_deadline_at)
  VALUES(reader,(now() AT TIME ZONE 'America/Sao_Paulo')::date-4,4,
   clock_timestamp()-interval '25 hours',clock_timestamp()-interval '1 hour') RETURNING id INTO run;
 SELECT chapter_id INTO STRICT reviewed FROM public.lab_game_plan_chapters
  WHERE version=1 AND day_number=5 AND slot=1;
 SELECT chapter_id INTO STRICT unread FROM public.lab_game_plan_chapters
  WHERE version=1 AND day_number=5 AND slot=2;
 INSERT INTO public.lab_game_chapter_checks(run_id,day_number,chapter_id,read_on,confirmed_at)
  VALUES(run,5,reviewed,current_date,clock_timestamp()-interval '2 hours');

 FOR life IN 1..3 LOOP
  pending:=public.lab_game_sync();
  IF pending->>'status' IS DISTINCT FROM 'active'
   OR (pending->>'day')::integer IS DISTINCT FROM 5
   OR (pending->'rescue'->>'remaining_lives')::integer IS DISTINCT FROM 4-life
   OR EXISTS (SELECT 1 FROM public.lab_released_chapters_for(reader) WHERE chapter_id=unread)
  THEN RAISE EXCEPTION 'Etapa pausada incorreta antes do resgate %',life; END IF;
  expires:=(pending->'rescue'->>'expired_at')::timestamptz;
  placed_at:=clock_timestamp();
  state:=public.lab_game_life_action(run,expires,true);
  IF (state->>'day')::integer IS DISTINCT FROM 5
    OR state->'rescue' IS DISTINCT FROM 'null'::jsonb
    OR (state->>'day_ends_at')::timestamptz < placed_at+interval '24 hours'
    OR (state->>'day_ends_at')::timestamptz > clock_timestamp()+interval '24 hours'
  THEN RAISE EXCEPTION 'Resgate % deve preservar a etapa por 24 horas',life; END IF;
  SELECT array_agg(chapter_id) INTO released FROM public.lab_released_chapters_for(reader);
  IF NOT COALESCE(reviewed=ANY(released) AND unread=ANY(released),false) THEN
   RAISE EXCEPTION 'Os capítulos confirmados e atuais devem permanecer acessíveis';
  END IF;
  replay:=public.lab_game_life_action(run,expires,true);
  IF replay->>'day_ends_at' IS DISTINCT FROM state->>'day_ends_at'
    OR (SELECT SUM(used_lives)::integer FROM public.lab_v2_monthly_lives WHERE user_id=reader) IS DISTINCT FROM life
  THEN RAISE EXCEPTION 'Repetição não pode consumir uma vida adicional'; END IF;

  UPDATE public.lab_game_runs SET stage_available_at=clock_timestamp()-interval '2 days',
    stage_deadline_at=clock_timestamp()-interval '1 second' WHERE id=run;
 END LOOP;

 state:=public.lab_game_sync();
 IF state->>'status' IS DISTINCT FROM 'failed' OR (state->>'run_id')::uuid IS DISTINCT FROM run
  OR (state->>'total_xp')::integer IS DISTINCT FROM 0 OR (state->>'best_days')::integer IS DISTINCT FROM 4
  OR (state->>'historical_xp')::integer IS DISTINCT FROM 120
 THEN RAISE EXCEPTION 'Após o quarto vencimento, encerrar e preservar histórico'; END IF;
 state:=public.lab_game_sync();
 IF (state->>'run_id')::uuid IS DISTINCT FROM run THEN RAISE EXCEPTION 'O servidor reiniciou sem ação explícita'; END IF;
 state:=public.lab_game_restart_completed();
 restarted:=(state->>'run_id')::uuid;
 IF restarted=run OR (state->>'day')::integer IS DISTINCT FROM 1
  OR (state->>'total_xp')::integer IS DISTINCT FROM 0 OR (state->>'best_days')::integer IS DISTINCT FROM 4
 THEN RAISE EXCEPTION 'Recomeço precisa iniciar etapa 1, XP 0 e preservar recorde'; END IF;
 IF has_function_privilege('anon','public.lab_game_life_action(uuid,timestamptz,boolean)','EXECUTE')
  OR has_function_privilege('authenticated','public.lab_debit_reading_life(uuid,date)','EXECUTE')
 THEN RAISE EXCEPTION 'Permissão indevida no uso de vidas'; END IF;
END;
$test$;

ROLLBACK;
SELECT 'READING LIFE RESCUE SMOKE PASSED' AS result;
