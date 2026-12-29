-- Evidência read-only de integração (não executar as RPCs nem autorizar release).
-- Presença, MD5 do corpo e referência textual de dependências. Não são provas
-- de execução, chamada transitiva completa, idempotência, RLS ou ausência de corrida.
-- Esta consulta de catálogo pode ser executada em uma instalação sem turmas.
WITH contracts(target,dependent_tokens) AS (
  VALUES
    ('lab_cup.account_xp(uuid)',ARRAY['reading_cohort_stage_awards','personal_base_xp']::text[]),
    ('public.lab_my_account_xp()',ARRAY['auth.uid()','lab_cup.account_xp']::text[]),
    ('public.lab_account_xp_board(integer)',ARRAY['account_xp_visibility','lab_cup.account_xp','v.enabled']::text[]),
    ('public.lab_my_xp_visibility(boolean)',ARRAY['auth.uid()','account_xp_visibility','profile_public_id']::text[]),
    ('public.lab_my_journey_xp()',ARRAY['lab_v2_runs','lab_v2_chapter_checks']::text[]),
    ('lab_cup.ranking_historical_events(uuid[],timestamp with time zone,timestamp with time zone)',ARRAY['reading_cohort_stage_awards','personal_base_xp']::text[]),
    ('lab_cup.daily(date,date)',ARRAY['ranking_historical_events']::text[]),
    ('lab_cup.monthly_reading_lives_left(uuid,date)',ARRAY['lab_v2_monthly_lives','reading_cohort_life_debits']::text[]),
    ('public.lab_v2_resolve(uuid,timestamp with time zone)',ARRAY['monthly_reading_lives_left','42027']::text[]),
    ('public.lab_v2_sync(uuid)',ARRAY['monthly_reading_lives_left']::text[]),
    ('lab_cup.reading_cohort_resolve(uuid,uuid,timestamp with time zone)',ARRAY['monthly_reading_lives_left','42027']::text[]),
    ('public.lab_reading_cohort_reader_state(uuid)',ARRAY['monthly_reading_lives_left']::text[]),
    ('public.lab_reading_cohort_join(uuid)',ARRAY['reading_cohort_enrollments']::text[]),
    ('public.lab_v2_start_historical(boolean)',ARRAY['lab_v2_runs']::text[])
), defs AS (
  SELECT c.target,c.dependent_tokens,p.oid,p.prosecdef,
         pg_get_functiondef(p.oid) AS definition
  FROM contracts c
  LEFT JOIN pg_proc p ON p.oid=to_regprocedure(c.target)
)
SELECT target,oid IS NOT NULL AS present,
       md5(definition) AS definition_fingerprint,
       prosecdef AS security_definer,
       has_function_privilege('anon',oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',oid,'EXECUTE') AS authenticated_execute,
       CASE WHEN oid IS NOT NULL THEN
          ARRAY(SELECT token FROM unnest(dependent_tokens) AS token
                WHERE position(lower(token) IN lower(definition))>0)
       END AS tokens_found,
       CASE WHEN oid IS NOT NULL THEN
          ARRAY(SELECT token FROM unnest(dependent_tokens) AS token
                WHERE position(lower(token) IN lower(definition))=0)
       END AS tokens_not_found
FROM defs ORDER BY target;
