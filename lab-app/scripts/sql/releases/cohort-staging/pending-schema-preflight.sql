-- READ ONLY: precondições verificadas na linha de homologação 26/12/2026.
-- Zero linhas NÃO autoriza aplicar terminal_exit / pilot_family_groups;
-- é somente validação de compatibilidade das substituições conhecidas.
WITH expected_bodies(signature,body_fingerprint) AS (
 VALUES
 ('public.lab_reading_cohort_list(uuid)','4a0678b89705711cc9f42edd9bbf7df7'),
 ('lab_cup.reading_cohort_pilot_open_cap(uuid)','aef86bd137c22ef1d484e0788fcf931b')
), expected_absent(signature) AS (
 VALUES
 ('public.lab_reading_cohort_leave(uuid)'),
 ('lab_cup.reading_cohort_end_participation(uuid,uuid,text)'),
 ('lab_cup.reading_cohort_on_gc_membership_delete()')
), blockers AS (
 SELECT 'base_body_differs' AS reason,b.signature AS object FROM expected_bodies b
 LEFT JOIN pg_proc p ON p.oid=to_regprocedure(b.signature)
 WHERE md5(p.prosrc) IS DISTINCT FROM b.body_fingerprint
 UNION ALL
 SELECT 'object_exists_do_not_reapply',a.signature FROM expected_absent a
 WHERE to_regprocedure(a.signature) IS NOT NULL
 UNION ALL
 SELECT 'trigger_exists_do_not_reapply','public.reading_group_members'
 WHERE EXISTS (
   SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.reading_group_members')
   AND tgname='reading_cohort_on_gc_membership_delete'
 )
 UNION ALL
 SELECT 'base_constraint_differs','lab_cup.reading_cohort_enrollments_participation_check'
 WHERE NOT EXISTS (
   SELECT 1 FROM pg_constraint
   WHERE conrelid=to_regclass('lab_cup.reading_cohort_enrollments')
     AND conname='reading_cohort_enrollments_participation_check'
     AND pg_get_constraintdef(oid)='CHECK ((participation = ANY (ARRAY[''active''::text, ''eliminated''::text, ''completed''::text, ''left_gc''::text])))'
 )
 UNION ALL
 SELECT 'object_exists_do_not_reapply','reading_cohort_enrollments_participation_v2_check'
 WHERE EXISTS (
   SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('lab_cup.reading_cohort_enrollments')
   AND conname='reading_cohort_enrollments_participation_v2_check'
 )
)
SELECT reason,object FROM blockers ORDER BY reason,object;
