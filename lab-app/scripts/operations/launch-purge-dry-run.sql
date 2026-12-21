-- REVIEW/STAGING ONLY. No mutation, no identity or raw backup data returned.
-- Run independently against the exact target or a restored rehearsal database.
begin transaction isolation level repeatable read read only;

with accounts as (
 select u.id, u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb as app_admin,
        u.email_confirmed_at is not null as verified, u.deleted_at is not null as already_deleted
 from auth.users u
), candidates as (
 -- Necessary inventory, NOT sufficient proof these accounts are disposable.
 select id from accounts where not already_deleted and app_admin is distinct from true
), inventory as (
 select jsonb_build_object(
  'auth_total',(select count(*) from accounts where not already_deleted),
  'confirmed_app_admins',(select count(*) from accounts where verified and app_admin and not already_deleted),
  'non_admin_candidates',(select count(*) from candidates),
  'active_gc_total',(select count(*) from public.reading_groups where archived_at is null),
  'archived_gc_total',(select count(*) from public.reading_groups where archived_at is not null),
  'church_total',(select count(*) from lab_cup.churches),
  'verified_church_total',(select count(*) from lab_cup.churches where verified),
  'church_link_total',(select count(*) from lab_cup.teams),
  'congregation_total',(select count(*) from lab_cup.congregacoes),
  'gc_owned_by_candidates',(select count(*) from public.reading_groups g join candidates c on c.id=g.owner_id),
  'active_gc_owned_by_candidates',(select count(*) from public.reading_groups g join candidates c on c.id=g.owner_id where g.archived_at is null),
  'archived_gc_owned_by_candidates',(select count(*) from public.reading_groups g join candidates c on c.id=g.owner_id where g.archived_at is not null),
  'active_memberships_from_candidates',(select count(*) from public.reading_group_members m join candidates c on c.id=m.user_id),
  'archived_memberships_from_candidates',(select count(*) from lab_cup.archived_group_members m join candidates c on c.id=m.user_id),
  'v1_runs',(select count(*) from public.lab_game_runs),
  'v2_runs',(select count(*) from public.lab_v2_runs),
  'v1_score_rows',(select count(*) from public.lab_game_stats),
  'v2_awards',(select count(*) from public.lab_v2_cycle_awards),
  'v1_score_rows_of_retained_admins',(select count(*) from public.lab_game_stats s join accounts a on a.id=s.user_id where a.app_admin and not a.already_deleted),
  'account_video_awards',(select count(*) from lab_agent_private.video_account_awards),
  'ranking_entries',(select count(*) from lab_cup.players),
  'bible_editions',(select count(*) from public.lab_bible_editions),
  'bible_verses',(select count(*) from public.lab_bible_verses),
  'v1_plan_rows',(select count(*) from public.lab_game_plan_chapters),
  'v2_plan_rows',(select count(*) from public.lab_v2_plan_chapters),
  'published_daily_bread_rows',(select count(*) from public.chapter_daily_bread),
  'panorama_catalog_rows',(select count(*) from public.lab_video_catalog)
 ) result
)
select result, false as authorizes_mutation, false as backup_verified_by_this_script from inventory;

-- Review every direct FK from/to these roots; report metadata, never user rows.
select conrelid::regclass as referencing_table,confrelid::regclass as referenced_table,
       pg_get_constraintdef(oid) as dependency
from pg_constraint
where contype='f' and (
 conrelid in ('auth.users'::regclass,'public.reading_groups'::regclass,'lab_cup.churches'::regclass)
 or confrelid in ('auth.users'::regclass,'public.reading_groups'::regclass,'lab_cup.churches'::regclass))
order by referenced_table,referencing_table;
rollback;
