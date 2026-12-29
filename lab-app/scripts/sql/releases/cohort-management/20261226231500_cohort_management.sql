-- Candidate for reviewed manual application only. No competitive release,
-- personal XP, reader progress, lives, rankings, or previous rows are changed.
-- Supports an environment with the historical registry and one with drafts only.
begin;

-- A single registry: use the historical table if present; if absent install its
-- storage contract only (NOT the historical reader / release flag / enrollments).
create table if not exists lab_cup.reading_cohorts (
 id uuid primary key default gen_random_uuid(),
 gc_id uuid not null references public.reading_groups(id) on delete cascade,
 title text not null check (char_length(title) between 2 and 100),
 plan_id text not null default 'historica-2027-v1' check (plan_id='historica-2027-v1'),
 created_by uuid references auth.users(id) on delete set null,
 opened_at timestamptz not null default statement_timestamp(),
 closed_at timestamptz,
 outcome text check (outcome in ('completed','ended_early')),
 check ((closed_at is null)=(outcome is null)),
 check (closed_at is null or closed_at>=opened_at)
);
create index if not exists reading_cohorts_gc_history on lab_cup.reading_cohorts(gc_id,opened_at desc,id);
alter table lab_cup.reading_cohorts enable row level security;
revoke all on table lab_cup.reading_cohorts from public,anon,authenticated;

-- Existing rows remain competitive records, with NO management enrollment.
alter table lab_cup.reading_cohorts
 add column management_mode text not null default 'competitive' check(management_mode in ('competitive','administrative')),
 add column starts_on date,
 add column management_request_id uuid,
 add column management_close_reason text,
 add constraint reading_cohorts_management_metadata_check check (
  (management_mode='competitive' and starts_on is null and management_request_id is null and management_close_reason is null)
  or
  (management_mode='administrative' and starts_on is not null and isfinite(starts_on) and management_request_id is not null
    and ((closed_at is null and management_close_reason is null)
      or (closed_at is not null and management_close_reason is not null and management_close_reason in ('leader','group_archived') and outcome='ended_early')))
 );
create unique index reading_cohorts_management_request on lab_cup.reading_cohorts(gc_id,management_request_id)
 where management_mode='administrative';

-- Administrative admissions are intentionally NOT competitive enrollments.
create table lab_cup.reading_cohort_admissions(
 cohort_id uuid not null references lab_cup.reading_cohorts(id) on delete cascade,
 reader_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','approved','declined','left_gc','cancelled')),
 requested_at timestamptz not null default clock_timestamp(),
 status_at timestamptz not null default clock_timestamp(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id) on delete set null,
 primary key(cohort_id,reader_id),
 check(status_at>=requested_at),
 check(decided_at is null or (decided_at>=requested_at and decided_at<=status_at)),
 check((status in ('pending','cancelled') and decided_at is null)
   or (status in ('approved','declined') and decided_at is not null) or status='left_gc')
);
create index reading_cohort_admissions_reader on lab_cup.reading_cohort_admissions(reader_id,cohort_id);
alter table lab_cup.reading_cohort_admissions enable row level security;
revoke all on table lab_cup.reading_cohort_admissions from public,anon,authenticated;

-- Only application-confirmed current members; never a church-level manager or
-- mere GC request. The lead/co-lead rule matches the existing private draft.
create function lab_cup.cohort_management_member(p_gc uuid,p_reader uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select p_reader is not null and coalesce(lab_cup.group_reader_available(p_reader),false) and exists(
  select from public.reading_groups g join public.reading_group_members m on m.group_id=g.id
  where g.id=p_gc and g.archived_at is null and m.user_id=p_reader
 );
$fn$;
create function lab_cup.cohort_management_leader(p_gc uuid,p_reader uuid)
returns boolean language sql stable security invoker set search_path='' as $fn$
 select lab_cup.cohort_management_member(p_gc,p_reader) and (
  exists(select from public.reading_group_members m where m.group_id=p_gc and m.user_id=p_reader and m.role='leader')
  or coalesce(lab_cup.is_group_coleader(p_gc,p_reader),false)
 );
$fn$;

create function lab_cup.cohort_management_require(p_gc uuid,p_leader boolean)
returns void language plpgsql stable security invoker set search_path='' as $fn$
begin
 if not (case when p_leader then lab_cup.cohort_management_leader(p_gc,auth.uid())
   else lab_cup.cohort_management_member(p_gc,auth.uid()) end) then
  raise exception using errcode='42501',message='Turmas indisponíveis para esta conta.';
 end if;
end;
$fn$;

-- Keep name filtering local to this release: some older homol databases do
-- not yet contain the directory migration's shared helper.
create function lab_cup.cohort_management_safe_name(value text)
returns text language sql immutable set search_path='' as $fn$
 select case when value !~ '[@0-9[:cntrl:]]' then nullif(btrim(value),'') end
$fn$;
revoke all on function lab_cup.cohort_management_safe_name(text) from public,anon,authenticated;

-- Future promotion to competitive mode must be a separate reviewed release.
create function lab_cup.cohort_management_immutable_mode()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if new.management_mode<>old.management_mode or (old.management_mode='administrative' and
    (new.gc_id<>old.gc_id or new.management_request_id is distinct from old.management_request_id)) then
  raise exception using errcode='23514',message='O ciclo não pode mudar de registro ou habilitar o motor de leitura.';
 end if;
 return new;
end;
$fn$;
create trigger reading_cohort_management_immutable_mode
 before update of management_mode,gc_id,management_request_id on lab_cup.reading_cohorts
 for each row execute function lab_cup.cohort_management_immutable_mode();

-- An enrollment cannot be inserted into an administrative cohort EVEN if a
-- later operator enables the old reader release or calls a legacy join RPC.
create function lab_cup.cohort_management_block_engine_admission()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if exists(select from lab_cup.reading_cohorts c where c.id=new.cohort_id and c.management_mode='administrative') then
  raise exception using errcode='23514',message='Turma administrativa: motor competitivo não liberado.';
 end if;
 return new;
end;
$fn$;
-- Conversely, never attach management admissions to an earlier competitive row.
create function lab_cup.cohort_management_require_administrative()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if not exists(select from lab_cup.reading_cohorts c where c.id=new.cohort_id and c.management_mode='administrative') then
  raise exception using errcode='23514',message='Registro não pertence à gestão administrativa.';
 end if;
 return new;
end;
$fn$;
create trigger reading_cohort_management_admission_scope
 before insert or update of cohort_id on lab_cup.reading_cohort_admissions
 for each row execute function lab_cup.cohort_management_require_administrative();

-- Homologation has a competitive pilot trigger. Exclude administrative cycles
-- from its limit WITHOUT disabling the pilot, modifying historical rows or
-- changing the public RPCs. Refuse an unknown prior guard.
do $do$
declare old_guard oid:=to_regprocedure('lab_cup.reading_cohort_pilot_check_creation()');
begin
 if to_regclass('lab_cup.reading_cohort_enrollments') is not null then
  execute 'create trigger reading_cohort_00_management_block_engine
    before insert or update of cohort_id on lab_cup.reading_cohort_enrollments
    for each row execute function lab_cup.cohort_management_block_engine_admission()';
 end if;
 if old_guard is not null then
  if (select md5(prosrc) from pg_proc where oid=old_guard) is distinct from 'dc5d436d5984b9bf3ec3e54c71d8c602'
    or not exists(select from pg_trigger where tgrelid='lab_cup.reading_cohorts'::regclass
       and tgname='reading_cohort_pilot_creation' and tgfoid=old_guard and tgenabled='O') then
   raise exception 'cohort_management: prior pilot creation guard differs; review required';
  end if;
  execute $sql$
   create or replace function lab_cup.reading_cohort_pilot_check_creation()
   returns trigger language plpgsql security definer set search_path='' as $fn$
   declare lim smallint;
   begin
    if new.management_mode='administrative' then return new; end if;
    perform 1 from public.reading_groups g where g.id=new.gc_id for update;
    lim:=coalesce(lab_cup.reading_cohort_pilot_open_cap(new.gc_id),0);
    if lim=0 then raise exception using errcode='23514',message='lab_pilot_group_not_allowed'; end if;
    if (select count(*) from lab_cup.reading_cohorts c
         where c.gc_id=new.gc_id and c.management_mode='competitive' and c.closed_at is null)>=lim then
     raise exception using errcode='23514',message='lab_pilot_cohort_limit';
    end if;
    return new;
   end;
   $fn$;
  $sql$;
 end if;
end;
$do$;

create function lab_cup.cohort_management_admission_json(p_cohort uuid,p_reader uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('status',a.status,'requested_at',a.requested_at,'status_at',a.status_at,'decided_at',a.decided_at)
 from lab_cup.reading_cohort_admissions a where a.cohort_id=p_cohort and a.reader_id=p_reader
$fn$;

-- Only the leadership sees named applications. Other group members receive
-- their own inscription and collective counts, not third-party reader IDs.
create function lab_cup.cohort_management_record(p_cohort uuid,p_reader uuid)
returns jsonb language sql stable security invoker set search_path='' as $fn$
 select jsonb_build_object('id',c.id,'gc_id',c.gc_id,'title',c.title,'starts_on',c.starts_on,
  'created_at',c.opened_at,'closed_at',c.closed_at,'close_reason',c.management_close_reason,
  'status',case when c.closed_at is not null then 'closed'
    when c.starts_on>(statement_timestamp() at time zone 'America/Sao_Paulo')::date then 'scheduled' else 'open' end,
  'mine',lab_cup.cohort_management_admission_json(c.id,p_reader),
  'totals',(select jsonb_build_object(
    'pending',count(*) filter(where a.status='pending'),
    'approved',count(*) filter(where a.status='approved'),
    'declined',count(*) filter(where a.status='declined'),
    'left_gc',count(*) filter(where a.status='left_gc'),
    'cancelled',count(*) filter(where a.status='cancelled'))
    from lab_cup.reading_cohort_admissions a where a.cohort_id=c.id),
  'requests',case when lab_cup.cohort_management_leader(c.gc_id,p_reader) then
    (select coalesce(jsonb_agg(jsonb_build_object(
      'reader_id',a.reader_id,
      'name',case when a.status='left_gc' then 'Ex-participante' else
       coalesce(lab_cup.cohort_management_safe_name(p.full_name),lab_cup.cohort_management_safe_name(s.display_name),'Leitor LABGAME') end,
      'status',a.status,'requested_at',a.requested_at,'status_at',a.status_at,'decided_at',a.decided_at)
      order by case when a.status='pending' then 0 else 1 end,a.requested_at,a.reader_id),'[]'::jsonb)
     from lab_cup.reading_cohort_admissions a
     left join public.lab_member_profiles p on p.user_id=a.reader_id
     left join public.lab_game_stats s on s.user_id=a.reader_id
     where a.cohort_id=c.id)
   else null end)
 from lab_cup.reading_cohorts c where c.id=p_cohort and c.management_mode='administrative'
$fn$;

create function public.lab_reading_cohort_management_list(p_gc_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
declare payload jsonb;
begin
 perform lab_cup.cohort_management_require(p_gc_id,false);
 select coalesce(jsonb_agg(lab_cup.cohort_management_record(c.id,auth.uid())
   order by c.closed_at nulls first,c.starts_on desc,c.id),'[]'::jsonb)
 into payload from lab_cup.reading_cohorts c where c.gc_id=p_gc_id and c.management_mode='administrative';
 return payload;
end;
$fn$;

create function public.lab_reading_cohort_management_create(p_gc_id uuid,p_title text,p_starts_on date,p_request_id uuid)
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
 -- Same group row lock as competitive pilot creation and archive.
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
   on conflict(cohort_id,reader_id) do update set status='approved',status_at=greatest(statement_timestamp(),lab_cup.reading_cohort_admissions.status_at),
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

-- No registration from a GC invite, a leader insertion, or an implicit date.
-- Use the same reader lock as the historical membership exit trigger.
create function public.lab_reading_cohort_management_request(p_cohort_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 caller uuid:=auth.uid();
 item lab_cup.reading_cohorts%rowtype;
 existing jsonb;
 moment timestamptz;
begin
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative';
 perform lab_cup.cohort_management_require(item.gc_id,false);
 perform pg_advisory_xact_lock(hashtextextended(caller::text,42027));
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative' for update;
 perform lab_cup.cohort_management_require(item.gc_id,false);
 existing:=lab_cup.cohort_management_admission_json(item.id,caller);
 if existing is not null then return existing; end if;
 if item.closed_at is not null then raise exception using errcode='55000',message='Esta turma está encerrada.'; end if;
 moment:=clock_timestamp();
 insert into lab_cup.reading_cohort_admissions(cohort_id,reader_id,requested_at,status_at)
 values(item.id,caller,moment,moment);
 return lab_cup.cohort_management_admission_json(item.id,caller);
end;
$fn$;

create function public.lab_reading_cohort_management_decide(p_cohort_id uuid,p_reader_id uuid,p_approve boolean)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 item lab_cup.reading_cohorts%rowtype;
 admission lab_cup.reading_cohort_admissions%rowtype;
 target text:=case when p_approve then 'approved' else 'declined' end;
 moment timestamptz;
begin
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative';
 perform lab_cup.cohort_management_require(item.gc_id,true);
 if p_reader_id is null or p_approve is null then raise exception using errcode='22023',message='Informe a decisão do pedido.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_reader_id::text,42027));
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative' for update;
 perform lab_cup.cohort_management_require(item.gc_id,true);
 select * into admission from lab_cup.reading_cohort_admissions a
  where a.cohort_id=item.id and a.reader_id=p_reader_id for update;
 if not found then raise exception using errcode='55000',message='Não há solicitação de inscrição.'; end if;
 if admission.status=target then return lab_cup.cohort_management_admission_json(item.id,p_reader_id); end if;
 if admission.status<>'pending' or item.closed_at is not null then
  raise exception using errcode='55000',message='Este pedido não está mais pendente.';
 end if;
 if not lab_cup.cohort_management_member(item.gc_id,p_reader_id) then
  raise exception using errcode='42501',message='A pessoa não participa mais deste grupo.';
 end if;
 moment:=greatest(clock_timestamp(),admission.requested_at,admission.status_at);
 update lab_cup.reading_cohort_admissions a set status=target,status_at=moment,decided_at=moment,decided_by=auth.uid()
  where a.cohort_id=item.id and a.reader_id=p_reader_id;
 return lab_cup.cohort_management_admission_json(item.id,p_reader_id);
end;
$fn$;

create function lab_cup.cohort_management_close_record(p_cohort uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $fn$
declare moment timestamptz:=clock_timestamp();
begin
 if p_reason not in ('leader','group_archived') then raise exception using errcode='22023',message='Motivo inválido.'; end if;
 -- outcome is a legacy constraint on storage, NOT a gameplay result.
 update lab_cup.reading_cohorts c set closed_at=greatest(moment,c.opened_at),
   outcome='ended_early',management_close_reason=p_reason
 where c.id=p_cohort and c.management_mode='administrative' and c.closed_at is null;
 if found then
  update lab_cup.reading_cohort_admissions a set status='cancelled',status_at=greatest(moment,a.status_at)
   where a.cohort_id=p_cohort and a.status='pending';
 end if;
end;
$fn$;

create function public.lab_reading_cohort_management_close(p_cohort_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare item lab_cup.reading_cohorts%rowtype;
begin
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative';
 perform lab_cup.cohort_management_require(item.gc_id,true);
 select * into item from lab_cup.reading_cohorts c where c.id=p_cohort_id and c.management_mode='administrative' for update;
 perform lab_cup.cohort_management_require(item.gc_id,true);
 perform lab_cup.cohort_management_close_record(item.id,'leader');
 return lab_cup.cohort_management_record(item.id,auth.uid());
end;
$fn$;

-- A GC departure terminates pending/approved participation while the cohort is
-- open, even when the game flag is off. No new request on GC re-entry.
create function lab_cup.cohort_management_on_gc_leave()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 perform pg_advisory_xact_lock(hashtextextended(old.user_id::text,42027));
 update lab_cup.reading_cohort_admissions a set status='left_gc',status_at=greatest(clock_timestamp(),a.status_at)
 from lab_cup.reading_cohorts c
 where a.cohort_id=c.id and c.gc_id=old.group_id and c.management_mode='administrative'
  and c.closed_at is null and a.reader_id=old.user_id and a.status in ('pending','approved');
 return old;
end;
$fn$;
create trigger reading_cohort_management_gc_leave after delete on public.reading_group_members
 for each row execute function lab_cup.cohort_management_on_gc_leave();

-- Defer for the existing archive flow, which removes group memberships before
-- commit. Administrative history survives an archived (not deleted) GC.
create function lab_cup.cohort_management_on_gc_archive()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare item uuid;
begin
 for item in select c.id from lab_cup.reading_cohorts c where c.gc_id=new.id
  and c.management_mode='administrative' and c.closed_at is null order by c.id loop
  perform lab_cup.cohort_management_close_record(item,'group_archived');
 end loop;
 return new;
end;
$fn$;
create constraint trigger reading_cohort_management_gc_archive after update on public.reading_groups
 deferrable initially deferred for each row when (old.archived_at is null and new.archived_at is not null)
 execute function lab_cup.cohort_management_on_gc_archive();

revoke all on function lab_cup.cohort_management_member(uuid,uuid),lab_cup.cohort_management_leader(uuid,uuid),
 lab_cup.cohort_management_require(uuid,boolean),lab_cup.cohort_management_immutable_mode(),
 lab_cup.cohort_management_block_engine_admission(),lab_cup.cohort_management_require_administrative(),
 lab_cup.cohort_management_admission_json(uuid,uuid),lab_cup.cohort_management_record(uuid,uuid),
 lab_cup.cohort_management_close_record(uuid,text),lab_cup.cohort_management_on_gc_leave(),
 lab_cup.cohort_management_on_gc_archive() from public,anon,authenticated;
revoke all on function public.lab_reading_cohort_management_list(uuid),
 public.lab_reading_cohort_management_create(uuid,text,date,uuid),
 public.lab_reading_cohort_management_request(uuid),public.lab_reading_cohort_management_decide(uuid,uuid,boolean),
 public.lab_reading_cohort_management_close(uuid) from public,anon;
grant execute on function public.lab_reading_cohort_management_list(uuid),
 public.lab_reading_cohort_management_create(uuid,text,date,uuid),
 public.lab_reading_cohort_management_request(uuid),public.lab_reading_cohort_management_decide(uuid,uuid,boolean),
 public.lab_reading_cohort_management_close(uuid) to authenticated;
commit;
