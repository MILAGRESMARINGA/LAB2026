-- Fase 1 da homologação das turmas DOT. Consulta APENAS o catálogo.
-- Pode ser executada mesmo antes de instalar as tabelas das turmas.
-- Zero linhas = contratos estruturais conhecidos presentes; NÃO autoriza ativação.
-- Não executa RPCs, não lê dados de participantes, não altera flags.
WITH
  client_roles(role_name) AS (
    VALUES ('anon'::text), ('authenticated'::text)
  ),
  core_tables(target) AS (
    VALUES
      ('lab_cup.reading_cohorts'),
      ('lab_cup.reading_cohort_enrollments'),
      ('lab_cup.reading_cohort_life_debits'),
      ('lab_cup.reading_cohort_reader_release'),
      ('lab_cup.reading_cohort_plan'),
      ('lab_cup.reading_cohort_chapter_sessions'),
      ('lab_cup.reading_cohort_stage_awards')
  ),
  cohort_tables AS (
    SELECT target, to_regclass(target) AS oid FROM core_tables
    UNION
    SELECT n.nspname||'.'||c.relname, c.oid FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='lab_cup' AND c.relname LIKE 'reading\_cohort%' ESCAPE '\'
      AND c.relkind IN ('r','p')
  ),
  public_rpc(target) AS (
    VALUES
      ('public.lab_reading_cohort_create(uuid,text)'),
      ('public.lab_reading_cohort_list(uuid)'),
      ('public.lab_reading_cohort_join(uuid)'),
      ('public.lab_reading_cohort_sync(uuid)'),
      ('public.lab_reading_cohort_reader_state(uuid)'),
      ('public.lab_reading_cohort_begin_chapter(uuid,integer,text)'),
      ('public.lab_reading_cohort_confirm_chapter(uuid,integer,text)'),
      ('public.lab_reading_cohort_leave(uuid)')
  ),
  required_private_helpers(target) AS (
    VALUES
      ('lab_cup.reading_cohort_resolve(uuid,uuid,timestamp with time zone)'),
      ('lab_cup.reading_cohort_chapter_step(uuid,integer,text,text,timestamp with time zone)'),
      ('lab_cup.reading_cohort_end_participation(uuid,uuid,text)'),
      ('lab_cup.reading_cohort_on_gc_membership_delete()')
  ),
  cohort_private_functions AS (
    SELECT target,to_regprocedure(target) AS oid FROM required_private_helpers
    UNION
    SELECT n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')', p.oid
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='lab_cup' AND p.proname LIKE 'reading\_cohort%' ESCAPE '\'
  ),
  issues AS (
    SELECT 'table_missing' AS issue,t.target,NULL::text AS role_name FROM cohort_tables t
    WHERE t.oid IS NULL
    UNION ALL
    SELECT 'table_rls_disabled',t.target,NULL FROM cohort_tables t
    JOIN pg_class c ON c.oid=t.oid WHERE NOT c.relrowsecurity
    UNION ALL
    SELECT 'table_access',t.target,r.role_name FROM cohort_tables t CROSS JOIN client_roles r
    WHERE t.oid IS NOT NULL AND has_table_privilege(r.role_name,t.oid,
      'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    UNION ALL
    SELECT 'rpc_missing',f.target,NULL FROM public_rpc f
    WHERE to_regprocedure(f.target) IS NULL
    UNION ALL
    SELECT 'rpc_anon_access',f.target,'anon' FROM public_rpc f
    WHERE has_function_privilege('anon',to_regprocedure(f.target),'EXECUTE')
    UNION ALL
    SELECT 'rpc_auth_access_missing',f.target,'authenticated' FROM public_rpc f
    WHERE to_regprocedure(f.target) IS NOT NULL
      AND NOT has_function_privilege('authenticated',to_regprocedure(f.target),'EXECUTE')
    UNION ALL
    SELECT 'security_definer_search_path',f.target,NULL
    FROM public_rpc f JOIN pg_proc p ON p.oid=to_regprocedure(f.target)
    WHERE p.prosecdef AND NOT coalesce('search_path=""'=ANY(p.proconfig),false)
    UNION ALL
    SELECT 'helper_missing',f.target,NULL FROM cohort_private_functions f WHERE f.oid IS NULL
    UNION ALL
    SELECT 'helper_access',f.target,r.role_name FROM cohort_private_functions f CROSS JOIN client_roles r
    WHERE f.oid IS NOT NULL AND has_function_privilege(r.role_name,f.oid,'EXECUTE')
    UNION ALL
    SELECT 'membership_exit_trigger_missing','public.reading_group_members',NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('public.reading_group_members')
       AND tgname='reading_cohort_on_gc_membership_delete' AND NOT tgisinternal AND tgenabled IN ('O','A')
       AND tgfoid=to_regprocedure('lab_cup.reading_cohort_on_gc_membership_delete()')
    )
    UNION ALL
    SELECT 'exclusive_active_enrollment_index_missing','lab_cup.reading_cohort_enrollments',NULL
    WHERE NOT EXISTS (
      SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid
      WHERE i.indrelid=to_regclass('lab_cup.reading_cohort_enrollments')
        AND c.relname='reading_cohort_one_active_per_reader' AND i.indisunique AND i.indisvalid
        AND i.indpred IS NOT NULL
    )
  )
SELECT DISTINCT issue,target,role_name FROM issues ORDER BY issue,target,role_name;
