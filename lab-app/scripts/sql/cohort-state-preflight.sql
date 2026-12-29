-- Fase 2 (somente se as tabelas centrais existem). Consulta APENAS totais.
-- Usa o plano canônico historica-2027-v1, em ordem de etapa/slot.
-- MD5 aqui é uma impressão digital de integridade editorial, NÃO mecanismo criptográfico.
-- Nenhuma conta é lida nominalmente, nenhum RPC ou alteração de flag é executado.
WITH plan AS (
 SELECT count(*) AS chapters,count(DISTINCT chapter_id) AS unique_chapters,
        count(DISTINCT stage_number) AS stages,
        md5(string_agg(stage_number::text||':'||slot::text||':'||chapter_id,'|' ORDER BY stage_number,slot)) AS checksum
 FROM lab_cup.reading_cohort_plan WHERE plan_id='historica-2027-v1'
), duplicate_active AS (
 SELECT count(*) AS total FROM (
  SELECT reader_id FROM lab_cup.reading_cohort_enrollments
  WHERE participation='active' GROUP BY reader_id HAVING count(*)>1
 ) readers
), overdrawn_month AS (
 SELECT count(*) AS total FROM (
  SELECT reader_id,incident_month FROM lab_cup.reading_cohort_life_debits
  GROUP BY reader_id,incident_month HAVING count(*)>3
 ) months
), awards AS (
 SELECT cohort_id,reader_id,count(*) AS days,
        sum(personal_base_xp+cohort_bonus_xp) AS xp
 FROM lab_cup.reading_cohort_stage_awards GROUP BY cohort_id,reader_id
), inconsistent_enrollment AS (
 SELECT count(*) AS total FROM lab_cup.reading_cohort_enrollments e
 LEFT JOIN awards a USING(cohort_id,reader_id)
 WHERE e.completed_stages<>coalesce(a.days,0) OR e.cohort_xp<>coalesce(a.xp,0)
)
SELECT
  coalesce((SELECT NOT enabled FROM lab_cup.reading_cohort_reader_release WHERE singleton),false) AS release_flag_closed,
  plan.chapters,plan.unique_chapters,plan.stages,plan.checksum,
  (plan.chapters=1189 AND plan.unique_chapters=1189 AND plan.stages=365
   AND coalesce(plan.checksum='bf32ddaddcc60730bd46596e5d19f2fd',false)) AS canonical_plan_exact,
  (SELECT count(*) FROM lab_cup.reading_cohorts) AS cohorts,
  (SELECT count(*) FROM lab_cup.reading_cohort_enrollments) AS enrollments,
  (SELECT count(*) FROM lab_cup.reading_cohort_enrollments WHERE participation='active') AS active_enrollments,
  (SELECT count(*) FROM lab_cup.reading_cohort_stage_awards) AS cohort_awards,
  (SELECT count(*) FROM lab_cup.reading_cohort_life_debits) AS cohort_life_debits,
  duplicate_active.total AS readers_with_multiple_active_enrollments,
  overdrawn_month.total AS months_over_three_life_debits,
  inconsistent_enrollment.total AS ledger_mismatches
FROM plan CROSS JOIN duplicate_active CROSS JOIN overdrawn_month CROSS JOIN inconsistent_enrollment;
