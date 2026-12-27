-- Staging-only. A GC membership is separate from a reading cohort's permanent attempt.
-- No backfill, flag change, XP change, or deletion of history.
begin;

alter table lab_cup.reading_cohort_enrollments
 add constraint reading_cohort_enrollments_participation_v2_check
 check (participation in ('active','eliminated','completed','left_gc','left_cohort'));
alter table lab_cup.reading_cohort_enrollments
 drop constraint reading_cohort_enrollments_participation_check;

create function lab_cup.reading_cohort_end_participation(p_cohort uuid,p_reader uuid,p_reason text)
 returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 ended_at_server timestamptz;
begin
 if p_reason is null or p_reason not in ('left_gc','left_cohort') then
  raise exception using errcode='22023',message='Motivo de saída inválido.';
 end if;
 -- Never permit an authenticated caller to contend on a cohort they do not belong to.
 if not exists(select from lab_cup.reading_cohort_enrollments e
  where e.cohort_id=p_cohort and e.reader_id=p_reader) then return null; end if;

 -- Same lock ordering as joining and confirming a reading: reader before cohort.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_reader::text,42027));
 perform 1 from lab_cup.reading_cohorts c where c.id=p_cohort for update;
 ended_at_server:=clock_timestamp();
 update lab_cup.reading_cohort_enrollments e set
  participation=p_reason,ended_at=greatest(ended_at_server,e.enrolled_at,e.stage_activated_at)
  where e.cohort_id=p_cohort and e.reader_id=p_reader and e.participation='active';
 if found then
  update lab_cup.reading_cohorts c
   set closed_at=greatest(ended_at_server,c.opened_at),
       outcome=case when exists(select from lab_cup.reading_cohort_enrollments e
        where e.cohort_id=p_cohort and e.participation='completed') then 'completed' else 'ended_early' end
   where c.id=p_cohort and c.closed_at is null and not exists(
    select from lab_cup.reading_cohort_enrollments e where e.cohort_id=p_cohort and e.participation='active');
 end if;
 return lab_cup.reading_cohort_enrollment_json(p_cohort,p_reader);
end;
$fn$;
revoke all on function lab_cup.reading_cohort_end_participation(uuid,uuid,text) from public,anon,authenticated;

create function lab_cup.reading_cohort_on_gc_membership_delete()
 returns trigger language plpgsql security definer set search_path='' as $fn$
declare
 active_cohort uuid;
begin
 -- Check active rows only after acquiring the reader lock. A join concurrent with a departure
 -- either sees the now-missing membership or is made terminal here in the same transaction.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.user_id::text,42027));
 select e.cohort_id into active_cohort
 from lab_cup.reading_cohort_enrollments e
 join lab_cup.reading_cohorts c on c.id=e.cohort_id
 where c.gc_id=old.group_id and e.reader_id=old.user_id and e.participation='active';
 if found then
  perform lab_cup.reading_cohort_end_participation(active_cohort,old.user_id,'left_gc');
 end if;
 return old;
end;
$fn$;
revoke all on function lab_cup.reading_cohort_on_gc_membership_delete() from public,anon,authenticated;
create trigger reading_cohort_on_gc_membership_delete
 after delete on public.reading_group_members for each row
 execute function lab_cup.reading_cohort_on_gc_membership_delete();

create function public.lab_reading_cohort_leave(p_cohort_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 enrollment jsonb;
begin
 if not lab_cup.group_reader_available(caller) then
  raise exception using errcode='42501',message='Entre na sua conta para continuar.';
 end if;
 if not exists(select from lab_cup.reading_cohort_reader_release where singleton and enabled) then
  return jsonb_build_object('code','reader_disabled');
 end if;
 enrollment:=lab_cup.reading_cohort_end_participation(p_cohort_id,caller,'left_cohort');
 if enrollment is null then return jsonb_build_object('code','enrollment_required'); end if;
 return jsonb_build_object('code',case when enrollment->>'participation'='left_cohort' then 'left_cohort'
   else 'enrollment_terminal' end,'enrollment',enrollment);
end;
$fn$;
revoke all on function public.lab_reading_cohort_leave(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_leave(uuid) to authenticated;

create or replace function public.lab_reading_cohort_list(p_gc_id uuid)
 returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 can_see_roster boolean;
 payload jsonb;
begin
 if not lab_cup.reading_cohort_member(p_gc_id,caller) then
  raise exception using errcode='42501',message='GC indisponível para esta conta.';
 end if;
 can_see_roster:=lab_cup.reading_cohort_leader(p_gc_id,caller);
 select coalesce(jsonb_agg(
    (to_jsonb(c)-'created_by')||jsonb_build_object(
    'mine',lab_cup.reading_cohort_enrollment_json(c.id,caller),
    'totals',counts.data,
    'roster',case when can_see_roster then counts.roster else null end)
    order by c.opened_at desc,c.id),'[]'::jsonb)
 into payload from lab_cup.reading_cohorts c
 cross join lateral (
  select jsonb_build_object('enrolled',count(*),'active',count(*) filter(where participation='active'),
    'completed',count(*) filter(where participation='completed'),
    'not_completed',count(*) filter(where participation in ('eliminated','left_gc','left_cohort'))) data,
    (select jsonb_agg(to_jsonb(r) order by r.enrolled_at,r.reader_id)
      from lab_cup.reading_cohort_enrollments r where can_see_roster and r.cohort_id=c.id) roster
  from lab_cup.reading_cohort_enrollments e where e.cohort_id=c.id
 ) counts where c.gc_id=p_gc_id;
 return payload;
end;
$fn$;

commit;
