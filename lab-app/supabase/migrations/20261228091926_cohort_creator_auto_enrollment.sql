begin;

create or replace function public.lab_reading_cohort_management_create(p_gc_id uuid,p_title text,p_starts_on date,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 normalized text:=btrim(coalesce(p_title,''));
 item lab_cup.reading_cohorts%rowtype;
 moment timestamptz;
begin
 perform lab_cup.cohort_management_require(p_gc_id,true);
 if char_length(normalized) not between 2 and 100 or normalized~'[[:cntrl:]]' or
    p_starts_on is null or not isfinite(p_starts_on) or p_request_id is null then
  raise exception using errcode='22023',message='Informe um nome válido, data de início e identificador da ação.';
 end if;
 perform from public.reading_groups g where g.id=p_gc_id for update;
 perform lab_cup.cohort_management_require(p_gc_id,true);
 select * into item from lab_cup.reading_cohorts c where c.gc_id=p_gc_id
   and c.management_mode='administrative' and c.management_request_id=p_request_id;
 if found then
  if item.title<>normalized or item.starts_on<>p_starts_on then
   raise exception using errcode='22023',message='Esta ação já foi registrada com outros dados.';
  end if;
  moment:=clock_timestamp();
  insert into lab_cup.reading_cohort_admissions(cohort_id,reader_id,status,requested_at,status_at,decided_at,decided_by)
   values(item.id,auth.uid(),'approved',moment,moment,moment,auth.uid())
   on conflict(cohort_id,reader_id) do update set status='approved',
    status_at=greatest(statement_timestamp(),lab_cup.reading_cohort_admissions.status_at),
    decided_at=greatest(statement_timestamp(),lab_cup.reading_cohort_admissions.status_at),decided_by=auth.uid();
  return lab_cup.cohort_management_record(item.id,auth.uid());
 end if;
 if p_starts_on<(statement_timestamp() at time zone 'America/Sao_Paulo')::date then
  raise exception using errcode='22023',message='A data de início não pode ser anterior a hoje.';
 end if;
 insert into lab_cup.reading_cohorts(gc_id,title,created_by,management_mode,starts_on,management_request_id)
 values(p_gc_id,normalized,auth.uid(),'administrative',p_starts_on,p_request_id)
 returning * into item;
 moment:=clock_timestamp();
 insert into lab_cup.reading_cohort_admissions(cohort_id,reader_id,status,requested_at,status_at,decided_at,decided_by)
  values(item.id,auth.uid(),'approved',moment,moment,moment,auth.uid());
 return lab_cup.cohort_management_record(item.id,auth.uid());
end;
$fn$;

commit;
