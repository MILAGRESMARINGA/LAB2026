-- A church owns many reading groups; each group already owns its own cohort rows.
-- Permit the group creator to assign any number of member co-leaders.
alter table lab_cup.group_coleaders drop constraint if exists group_coleaders_pkey;
alter table lab_cup.group_coleaders add constraint group_coleaders_pkey primary key(group_id,user_id);

create function lab_cup.assign_group_coleaders(p_group uuid,p_readers jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); owner uuid; target uuid[]; reader uuid;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 if jsonb_typeof(p_readers) is distinct from 'array' then raise exception 'Selecione os colíderes do grupo.'; end if;
 select g.owner_id into owner from public.reading_groups g
  where g.id=p_group and g.archived_at is null for update;
 if not found then raise exception 'Este grupo não está disponível.'; end if;
 if owner is distinct from me then raise exception 'Somente quem criou o grupo pode definir os colíderes.'; end if;
 if exists(select from jsonb_array_elements_text(p_readers) as item(value) group by value having count(*)>1) then
  raise exception 'A lista contém pessoas repetidas.';
 end if;
 select coalesce(array_agg(value::uuid),array[]::uuid[]) into target
  from jsonb_array_elements_text(p_readers) as item(value);
 foreach reader in array target loop
  if reader=me or not exists(select from public.reading_group_members m where m.group_id=p_group and m.user_id=reader) then
   raise exception 'Todos os colíderes precisam participar deste grupo.';
  end if;
 end loop;
 delete from lab_cup.group_coleaders c where c.group_id=p_group and not (c.user_id=any(target));
 insert into lab_cup.group_coleaders(group_id,user_id,assigned_by)
  select p_group,reader,me from unnest(target) as picked(reader)
  on conflict(group_id,user_id) do update set assigned_by=excluded.assigned_by;
 return jsonb_build_object('ok',true,'co_leaders',cardinality(target));
end $$;
revoke all on function lab_cup.assign_group_coleaders(uuid,jsonb) from public,anon;
grant execute on function lab_cup.assign_group_coleaders(uuid,jsonb) to authenticated;

-- The stable RPC preserves legacy single-colíder calls while adding bulk assignment.
create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action='set_group_coleaders' then
   lab_cup.assign_group_coleaders((p_data->>'group')::uuid,p_data->'readers')
  when p_action='set_group_coleader' then
   lab_cup.assign_group_coleaders((p_data->>'group')::uuid,
    case when p_data->>'reader' is null then '[]'::jsonb else jsonb_build_array(p_data->>'reader') end)
  when p_action like 'registry\_%' escape '\' then lab_cup.registry_action(substr(p_action,10),p_data)
  when p_action like 'discover\_%' escape '\' then lab_cup.discovery_action(substr(p_action,10),p_data)
  when p_action in ('search','request') then lab_cup.discovery_action(p_action,p_data)
  else lab_cup.community_before_discovery(p_action,p_data)
 end
$$;
revoke all on function public.lab_reading_community(text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_reading_community(text,jsonb) to authenticated;
