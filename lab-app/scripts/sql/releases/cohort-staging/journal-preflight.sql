-- READ ONLY: compara identidade lógica E versão, inclusive aliases gerados
-- pelo conector de migração. Nenhum resultado autoriza aplicar SQL.
WITH source_versions(version,logical_name) AS (
 VALUES
 ('20261221130301','historical_reading_cohort_registry'),
 ('20261221130537','historical_reading_cohort_reader'),
 ('20261221193422','historical_reader_study_release'),
 ('20261222144000','historical_cohort_pilot_limits'),
 ('20261222150100','historical_cohort_no_participant_cap'),
 ('20261222154500','historical_cohort_terminal_exit'),
 ('20261222172000','historical_cohort_pilot_family_groups')
)
SELECT s.version AS source_version,s.logical_name,
 count(j.version) AS journal_matches,
 coalesce(array_agg(j.version ORDER BY j.version) FILTER(WHERE j.version IS NOT NULL),'{}') AS journal_versions,
 CASE WHEN count(j.version)>0 THEN 'RECONCILE_ALREADY_RECORDED'
      ELSE 'NOT_RECORDED_REQUIRES_SCHEMA_PREFLIGHT' END AS decision
FROM source_versions s
LEFT JOIN supabase_migrations.schema_migrations j
 ON j.version=s.version OR regexp_replace(coalesce(j.name,''),'^[0-9]{14}_','')=s.logical_name
GROUP BY s.version,s.logical_name ORDER BY s.version;
