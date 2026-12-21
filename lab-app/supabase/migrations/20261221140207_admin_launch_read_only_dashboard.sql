-- Read-only LABGAME operations dashboard. Never provisions or promotes an
-- Auth user and intentionally exposes no action for deleting/resetting data.
begin;

create function public.lab_admin_dashboard(p_action text default 'overview')
returns jsonb language plpgsql stable security definer set search_path='' as $dashboard$
declare
 caller uuid:=auth.uid();
 session_id_claim text:=auth.jwt()->>'session_id';
 checked_at timestamptz:=statement_timestamp();
begin
 if caller is null or session_id_claim is null or not exists(
  select from auth.users u join auth.sessions s on s.user_id=u.id
  where u.id=caller and s.id::text=session_id_claim
    and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<checked_at)
    and coalesce(s.not_after>checked_at,true)
    and u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb
 ) then
  return jsonb_build_object('allowed',false);
 end if;
 if p_action='access' then return jsonb_build_object('allowed',true); end if;
 if p_action is distinct from 'overview' then
  raise exception using errcode='22023',message='Ação indisponível no painel administrativo.';
 end if;
 return jsonb_build_object(
  'allowed',true,'server_at',checked_at,
  'counts',jsonb_build_object(
   'auth_total',(select count(*) from auth.users u where u.deleted_at is null),
   'non_admin_users',(select count(*) from auth.users u where u.deleted_at is null
      and u.raw_app_meta_data->'labgame_orchestrator_admin' is distinct from 'true'::jsonb),
   'test_users',null,
   'churches',(select count(*) from lab_cup.churches),
   'active_gcs',(select count(*) from public.reading_groups where archived_at is null),
   'archived_gcs',(select count(*) from public.reading_groups where archived_at is not null),
   'reading_runs_v1',(select count(*) from public.lab_game_runs),
   'reading_runs_v2',(select count(*) from public.lab_v2_runs),
   'cohorts',(select count(*) from lab_cup.reading_cohorts)
  ),
  'purge',jsonb_build_object('enabled',false,'backup_verified',false)
 );
end;
$dashboard$;
revoke all on function public.lab_admin_dashboard(text) from public,anon;
grant execute on function public.lab_admin_dashboard(text) to authenticated;

commit;
