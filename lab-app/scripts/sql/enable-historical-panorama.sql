-- Apply only after the historical-solo schema: both existing video entry points
-- must judge eligibility from the actual owned active run and its release toggle.
-- No XP amounts, playback timing, comprehension, or award idempotency are changed.
begin;

create function lab_cup.v2_panorama_run_allowed(p_run uuid,p_reader uuid)
returns boolean language sql stable security invoker set search_path='' as $gate$
 select exists(
  select 1 from public.lab_v2_runs r
  where r.id=p_run and r.user_id=p_reader and r.status='active'
    and case when r.plan_key='historica-2027-v1'
       then lab_cup.v2_historical_run_allowed(r.id,p_reader)
       when r.plan_key='legacy-v2'
       then exists(select 1 from public.lab_v2_release_controls where enabled)
       else false end
 )
$gate$;
revoke all on function lab_cup.v2_panorama_run_allowed(uuid,uuid) from public,anon,authenticated;

-- Modify exactly the legacy release check in both watched-video functions.
-- Check the predecessor before replacement so a drifted routine is not overwritten.
do $patch$
declare
 signature regprocedure;
 definition text;
 old_gate constant text:='NOT EXISTS(SELECT 1 FROM public.lab_v2_release_controls WHERE enabled)';
begin
 foreach signature in array array[
  'lab_agent_private.lab_video_watch(text,uuid,text,double precision,integer,jsonb,uuid)'::regprocedure,
  'public.lab_v2_video_confirm(uuid,text)'::regprocedure
 ]
 loop
  definition:=pg_get_functiondef(signature);
  if (length(definition)-length(replace(definition,old_gate,'')))<>length(old_gate) then
   raise exception 'Unexpected Panorama routine revision: %',signature;
  end if;
  execute replace(definition,old_gate,'NOT lab_cup.v2_panorama_run_allowed(p_run,u)');
 end loop;
end $patch$;

commit;
