-- End a reading group without cascading deletes into memberships and results.
alter table public.reading_groups
  add column archived_at timestamptz,
  add column reading_location text not null default '' check (char_length(reading_location) <= 120);

drop policy if exists "Owner deletes group" on public.reading_groups;
drop policy if exists "Owner updates group" on public.reading_groups;
drop policy if exists "Owner removes member" on public.reading_group_members;
revoke update, delete on public.reading_groups from public, anon, authenticated;

alter policy "Owner sees groups" on public.reading_groups
  using (archived_at is null and owner_id=(select auth.uid()));
alter policy "Members see joined groups" on public.reading_groups
  using (archived_at is null and public.is_reading_group_member(id));

create table lab_cup.group_lifecycle_log (
  id bigint generated always as identity primary key,
  group_id uuid not null,
  church_id uuid,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('rename','location','archive_request','archive','leader','link','unlink')),
  reason text not null,
  details jsonb not null default '{}',
  recorded_at timestamptz not null default now()
);
alter table lab_cup.group_lifecycle_log enable row level security;
revoke all on lab_cup.group_lifecycle_log from public, anon, authenticated;
create index group_lifecycle_log_group on lab_cup.group_lifecycle_log(group_id, id desc);

create table lab_cup.archived_group_members (
  group_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null,
  role text not null,
  primary key(group_id,user_id)
);
alter table lab_cup.archived_group_members enable row level security;
revoke all on lab_cup.archived_group_members from public, anon, authenticated;

create or replace function lab_cup.managed_groups() returns setof uuid
language sql stable security invoker set search_path='' as $$
  select g.id from public.reading_groups g where g.owner_id=auth.uid() and g.archived_at is null
  union
  select t.group_id from lab_cup.teams t
    join public.reading_groups g on g.id=t.group_id and g.archived_at is null
    join lab_cup.memberships m on m.church_id=t.church_id and m.user_id=auth.uid()
    join lab_cup.churches c on c.id=t.church_id and c.verified
  where m.role='pastor' or (m.role='coordinator' and t.coordinator_id=m.user_id)
  union
  select g.id from public.reading_groups g join auth.users u on u.id=auth.uid()
  where g.archived_at is null and u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb
$$;

-- A current, verified church appointment is required for owner operations.
create function lab_cup.group_access(p_group uuid)
returns table (owner_access boolean, manager_access boolean, pastor_access boolean)
language sql stable security invoker set search_path='' as $$
  select
    coalesce(g.owner_id=u.id and c.verified and m.role in ('pastor','coordinator','leader')
      and (t.church_id is null or m.church_id=t.church_id)
      and (m.role<>'coordinator' or t.coordinator_id=u.id),false),
    coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
      or coalesce(c.verified and t.church_id=m.church_id and
        (m.role='pastor' or (m.role='coordinator' and t.coordinator_id=u.id)),false),
    coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
      or coalesce(c.verified and t.church_id=m.church_id and m.role='pastor',false)
  from public.reading_groups g
  join auth.users u on u.id=auth.uid() and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
  left join lab_cup.teams t on t.group_id=g.id
  left join lab_cup.memberships m on m.user_id=u.id
  left join lab_cup.churches c on c.id=m.church_id
  where g.id=p_group and g.archived_at is null
$$;
revoke all on function lab_cup.group_access(uuid) from public, anon, authenticated;

create or replace function lab_cup.enforce_gc_name_unique()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  church_key uuid;
  canonical text:=lower(regexp_replace(btrim(new.name),'[[:space:]]+',' ','g'));
begin
  select t.church_id into church_key from lab_cup.teams t where t.group_id=new.id;
  if church_key is null then
    select m.church_id into church_key from lab_cup.memberships m
      join lab_cup.churches c on c.id=m.church_id and c.verified
      where m.user_id=new.owner_id and m.role in ('pastor','leader');
  end if;
  if church_key is not null then
    perform pg_advisory_xact_lock(hashtextextended('lab_cup.group-name:'||church_key::text||':'||canonical,0));
    if exists(select 1 from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
      where t.church_id=church_key and g.id is distinct from new.id and g.archived_at is null
      and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=canonical) then
      raise exception 'Já existe um grupo com esse nome nesta igreja.';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.lab_game_set_gc_competition(p_group_id uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.reading_groups where id=p_group_id for update;
  if not exists (select 1 from lab_cup.group_access(p_group_id) a where a.owner_access) then
    raise exception 'A participação na liga exige um proprietário com função aprovada.';
  end if;
  update public.reading_groups set competition_opt_in=coalesce(p_enabled,false)
  where id=p_group_id;
end;
$$;

create or replace function lab_cup.enforce_one_gc_membership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  -- Serialize joining against an archive operation before locking the reader.
  perform 1 from public.reading_groups where id=new.group_id and archived_at is null for share;
  if not found then raise exception 'Este grupo está encerrado.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||new.user_id::text,0));
  if exists (select 1 from public.reading_group_members m where m.user_id=new.user_id and m.group_id<>new.group_id)
    then raise exception 'Você já participa de outro grupo de leitura.'; end if;
  return new;
end;
$$;

-- Preserve the tested church workflows and gate group mutations centrally.
alter function lab_cup.church(text,jsonb) rename to church_before_lifecycle;
revoke all on function lab_cup.church_before_lifecycle(text,jsonb) from public, anon, authenticated;

create function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  me uuid := auth.uid();
  grp uuid;
  group_row public.reading_groups;
  team_row lab_cup.teams;
  replacement lab_cup.memberships;
  role_flags record;
  collection jsonb;
  result jsonb;
  snapshot jsonb;
  reason text := btrim(coalesce(p_data->>'reason',''));
  proposed text := btrim(coalesce(p_data->>'value',''));
  link_row lab_cup.team_requests;
  is_master boolean;
  destination uuid;
  candidate_code text;
begin
  if me is null then raise exception 'Entre na sua conta.'; end if;
  if p_action='church_home' then
    result:=lab_cup.church_before_lifecycle(p_action,p_data);
    select coalesce(jsonb_agg(item || jsonb_build_object(
      'can_edit',a.owner_access or a.manager_access,'owner_approved',a.owner_access,
      'can_manage',a.manager_access,'can_transfer',a.pastor_access,
      'location',g.reading_location,
      'archive_request',(select l.reason from lab_cup.group_lifecycle_log l
        where l.group_id=g.id and l.action='archive_request' order by l.id desc limit 1)
    ) order by pos), '[]'::jsonb) into collection
    from jsonb_array_elements(coalesce(nullif(result->'groups','null'::jsonb),'[]'::jsonb)) with ordinality as items(item,pos)
    join public.reading_groups g on g.id=(item->>'id')::uuid
    cross join lateral lab_cup.group_access(g.id) a;
    result:=jsonb_set(result,'{groups}',collection);
    if (result->>'admin')::boolean then
      select coalesce(jsonb_agg(item order by item->>'at' desc),'[]'::jsonb) into collection
      from (select jsonb_build_object('id',l.group_id,'name',l.details->>'name',
        'count',l.details->'members','at',l.recorded_at) item
        from lab_cup.group_lifecycle_log l where l.action='archive' order by l.id desc limit 50) recent;
      result:=jsonb_set(result,'{archives}',collection);
    end if;
    return result;
  elsif p_action in ('church_preview','church_accept') then
    select i.group_id into grp from lab_cup.gc_links i where i.token=(p_data->>'token')::uuid;
    perform 1 from public.reading_groups where id=grp and archived_at is null for share;
    if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
    return lab_cup.church_before_lifecycle(p_action,p_data);
  elsif p_action='church_link_review' then
    select * into link_row from lab_cup.team_requests where id=(p_data->>'target')::uuid;
    grp:=link_row.group_id;
  elsif p_action in ('church_link','church_unlink','church_leader','church_coord','church_invite','church_revoke',
                     'church_group_rename','church_group_location','church_group_archive_request','church_group_archive','church_group_reassign') then
    grp:=(p_data->>'group')::uuid;
  else
    return lab_cup.church_before_lifecycle(p_action,p_data);
  end if;

  select * into group_row from public.reading_groups where id=grp and archived_at is null for update;
  if not found then raise exception 'Grupo indisponível.'; end if;
  select * into role_flags from lab_cup.group_access(grp);
  if not found then raise exception 'Sessão inválida.'; end if;
  select * into team_row from lab_cup.teams where group_id=grp;
  select coalesce(raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
    into is_master from auth.users where id=me;

  if p_action in ('church_link','church_unlink','church_leader','church_group_location','church_group_archive_request','church_group_archive','church_group_reassign')
    and (char_length(reason) not between 3 and 300 or reason ~ '[[:cntrl:]]') then
    raise exception 'Informe um motivo entre 3 e 300 caracteres.';
  end if;

  case p_action
    when 'church_group_rename' then
      if not (role_flags.owner_access or role_flags.manager_access) then raise exception 'Ação restrita à liderança aprovada.'; end if;
      if char_length(proposed) not between 2 and 100 or proposed ~ '[@[:cntrl:]]' then raise exception 'Informe um nome de 2 a 100 caracteres.'; end if;
      update public.reading_groups set name=proposed where id=grp;
      insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
        values(grp,team_row.church_id,me,'rename','Edição do nome',jsonb_build_object('before',group_row.name,'after',proposed));
    when 'church_group_location' then
      if not role_flags.manager_access then raise exception 'Ação restrita à gestão do grupo.'; end if;
      if char_length(proposed)>120 or proposed ~ '[[:cntrl:]]' then raise exception 'Informe uma localização de até 120 caracteres.'; end if;
      update public.reading_groups set reading_location=proposed where id=grp;
      insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
        values(grp,team_row.church_id,me,'location',reason,jsonb_build_object('before',group_row.reading_location,'after',proposed));
    when 'church_group_archive_request' then
      if not role_flags.owner_access then raise exception 'Ação restrita ao proprietário aprovado.'; end if;
      insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason)
        values(grp,team_row.church_id,me,'archive_request',reason);
    when 'church_group_archive' then
      if not role_flags.manager_access then raise exception 'O encerramento deve ser aprovado pela gestão.'; end if;
      select jsonb_build_object(
        'name',group_row.name,
        'members',(select count(*) from public.reading_group_members where group_id=grp),
        'league',group_row.competition_opt_in,
        'history',coalesce((select jsonb_agg(to_jsonb(r) order by r.starts desc)
          from lab_cup.season_results r where r.entity_id=grp),'[]'::jsonb)
      ) into snapshot;
      insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
        values(grp,team_row.church_id,me,'archive',reason,snapshot);
      insert into lab_cup.archived_group_members(group_id,user_id,joined_at,role)
        select group_id,user_id,joined_at,role from public.reading_group_members where group_id=grp;
      update public.reading_groups set archived_at=now(),competition_opt_in=false where id=grp;
      delete from lab_cup.teams where group_id=grp;
      delete from lab_cup.gc_links where group_id=grp;
      delete from lab_cup.team_requests where group_id=grp;
      delete from public.reading_group_invites where group_id=grp;
      delete from public.reading_group_members where group_id=grp;
    when 'church_leader','church_group_reassign' then
      if p_action='church_group_reassign' then
        if not is_master then raise exception 'Regularização restrita ao administrador master.'; end if;
        destination:=(p_data->>'church')::uuid;
        candidate_code:=lower(btrim(coalesce(p_data->>'code','')));
        if candidate_code !~ '^[a-f0-9]{8}-[a-f0-9]{3}$' then raise exception 'Confira o código pessoal do novo líder.'; end if;
        if not exists(select 1 from lab_cup.churches where id=destination and verified) then raise exception 'Igreja de destino indisponível.'; end if;
        if (select count(*) from lab_cup.memberships where church_id=destination and left(handle::text,12)=candidate_code)<>1
          then raise exception 'Código de liderança indisponível nesta igreja.'; end if;
        select * into replacement from lab_cup.memberships
          where church_id=destination and left(handle::text,12)=candidate_code and available for update;
      else
        if not role_flags.pastor_access or team_row.church_id is null then raise exception 'Ação restrita à gestão pastoral desta igreja.'; end if;
        destination:=team_row.church_id;
        select * into replacement from lab_cup.memberships
          where handle=(p_data->>'target')::uuid and church_id=destination and available and user_id<>group_row.owner_id
          for update;
      end if;
      if not found then raise exception 'Escolha um participante desta igreja que aceitou assumir uma função.'; end if;
      if replacement.role not in ('pastor','coordinator') and exists(
        select 1 from public.reading_groups g where g.owner_id=replacement.user_id and g.archived_at is null and g.id<>grp
      ) then raise exception 'O novo líder já administra outro grupo.'; end if;
      insert into public.reading_group_members(group_id,user_id,role) values(grp,replacement.user_id,'leader')
        on conflict(group_id,user_id) do update set role='leader';
      update public.reading_groups set owner_id=replacement.user_id where id=grp;
      delete from public.reading_group_members where group_id=grp and user_id=group_row.owner_id and user_id<>replacement.user_id;
      update lab_cup.memberships set role=case when role='member' then 'leader' else role end,available=false where user_id=replacement.user_id;
      if p_action='church_group_reassign' then
        insert into lab_cup.teams(group_id,church_id,coordinator_id)
          values(grp,destination,case when replacement.role='coordinator' then replacement.user_id end)
          on conflict(group_id) do update set church_id=excluded.church_id,coordinator_id=excluded.coordinator_id;
        delete from lab_cup.team_requests where group_id=grp;
        insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
          values(grp,destination,me,'link',reason,jsonb_build_object('previous_church',team_row.church_id));
      elsif replacement.role='coordinator' then
        update lab_cup.teams set coordinator_id=replacement.user_id where group_id=grp;
      end if;
      delete from lab_cup.gc_links where group_id=grp;
      insert into public.reading_group_invites(group_id) values(grp)
      on conflict(group_id) do update set invite_token=gen_random_uuid(),created_at=now();
      insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
        values(grp,team_row.church_id,me,'leader',reason,jsonb_build_object('previous_member',group_row.owner_id,'new_member',replacement.user_id));
    when 'church_link' then
      if not role_flags.owner_access then raise exception 'Somente o proprietário aprovado pode solicitar vínculo.'; end if;
      result:=lab_cup.church_before_lifecycle(p_action,p_data);
      if exists (select 1 from lab_cup.teams where group_id=grp) then
        insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason)
          select grp,church_id,me,'link',reason from lab_cup.teams where group_id=grp;
      end if;
    when 'church_link_review' then
      if p_data->'approve'='true'::jsonb and (char_length(reason) not between 3 and 300 or reason ~ '[[:cntrl:]]')
        then raise exception 'Informe um motivo entre 3 e 300 caracteres.'; end if;
      result:=lab_cup.church_before_lifecycle(p_action,p_data);
      if p_data->'approve'='true'::jsonb then
        insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason)
          values(grp,link_row.church_id,me,'link',reason);
      end if;
    when 'church_unlink' then
      if team_row.church_id is not null then
        if not role_flags.pastor_access then raise exception 'Somente a gestão pastoral pode desvincular este grupo.'; end if;
        delete from lab_cup.teams where group_id=grp;
        delete from lab_cup.team_requests where group_id=grp;
        insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason)
          values(grp,team_row.church_id,me,'unlink',reason);
      else
        result:=lab_cup.church_before_lifecycle(p_action,p_data);
      end if;
    when 'church_invite','church_revoke' then
      if not role_flags.owner_access then raise exception 'Ação restrita ao proprietário aprovado.'; end if;
      result:=lab_cup.church_before_lifecycle(p_action,p_data);
    else
      result:=lab_cup.church_before_lifecycle(p_action,p_data);
  end case;
  return coalesce(result,'{"ok":true}'::jsonb);
end;
$$;
revoke all on function lab_cup.church(text,jsonb) from public, anon, authenticated;
