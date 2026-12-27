-- Somente para homologação após confirmar que todas as tabelas referidas existem.
-- Conta leitores com percursos ativos nos dois motores; não retorna identificadores.
-- Zero simultâneos não comprova exclusão mútua nem corridas futuras.
WITH active_cohorts AS (
  SELECT DISTINCT reader_id FROM lab_cup.reading_cohort_enrollments WHERE participation='active'
), active_individual AS (
  SELECT user_id AS reader_id FROM public.lab_v2_runs WHERE status='active'
  UNION
  SELECT user_id AS reader_id FROM public.lab_game_runs WHERE status='active'
)
SELECT (SELECT count(*) FROM active_cohorts) AS active_cohort_readers,
       (SELECT count(*) FROM active_individual) AS active_individual_readers,
       (SELECT count(*) FROM active_cohorts c JOIN active_individual s USING(reader_id)) AS simultaneous_active_readers;
