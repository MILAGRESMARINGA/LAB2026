-- This storage is independent of the historical reader. A draft is not an
-- invitation, a seat, a live cohort, a start date, or scoring eligibility.
begin;
create table lab_cup.reading_cohort_drafts (
 group_id uuid primary key references public.reading_groups(id) on delete cascade,
 title text not null check (char_length(title) between 2 and 100 and title !~ '[[:cntrl:]]'),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default statement_timestamp()
);
alter table lab_cup.reading_cohort_drafts enable row level security;
revoke all on table lab_cup.reading_cohort_drafts from PUBLIC,anon,authenticated;

create function lab_cup.require_cohort_draft_leader(p_group_id uuid)
returns void language plpgsql stable security invoker set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
begin
 if caller is null or not coalesce(lab_cup.group_reader_available(caller),false) or not exists(
   select from public.reading_groups g
   join public.reading_group_members m on m.group_id=g.id and m.user_id=caller
   where g.id=p_group_id and g.archived_at is null
   and (m.role='leader' or lab_cup.is_group_coleader(g.id,caller))
 ) then
  raise exception using errcode='42501',message='Esta conta não pode administrar rascunhos neste grupo.';
 end if;
end;
$fn$;
revoke all on function lab_cup.require_cohort_draft_leader(uuid) from PUBLIC,anon,authenticated;

create function public.lab_reading_cohort_draft_get(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare payload jsonb;
begin
 perform lab_cup.require_cohort_draft_leader(p_group_id);
 select pg_catalog.jsonb_build_object('status','draft','group_id',d.group_id,'title',d.title,'created_at',d.created_at)
 into payload from lab_cup.reading_cohort_drafts d where d.group_id=p_group_id;
 return payload;
end;
$fn$;
revoke all on function public.lab_reading_cohort_draft_get(uuid) from PUBLIC,anon;
grant execute on function public.lab_reading_cohort_draft_get(uuid) to authenticated;

create function public.lab_reading_cohort_draft_create(p_group_id uuid,p_title text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare normalized text:=pg_catalog.btrim(coalesce(p_title,''));
begin
 perform lab_cup.require_cohort_draft_leader(p_group_id);
 if pg_catalog.char_length(normalized) not between 2 and 100 or normalized ~ '[[:cntrl:]]' then
  raise exception using errcode='22023',message='Use um nome de 2 a 100 caracteres.';
 end if;
 -- An accidental retry cannot overwrite a saved draft, even across leaders.
 insert into lab_cup.reading_cohort_drafts(group_id,title,created_by)
 values(p_group_id,normalized,auth.uid()) on conflict(group_id) do nothing;
 return public.lab_reading_cohort_draft_get(p_group_id);
end;
$fn$;
revoke all on function public.lab_reading_cohort_draft_create(uuid,text) from PUBLIC,anon;
grant execute on function public.lab_reading_cohort_draft_create(uuid,text) to authenticated;
commit;
