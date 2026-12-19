create function lab_cup.reading_group_directory_for_member()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 result jsonb;
begin
 if not exists (select 1 from auth.users u where u.id=me and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;

 with my_memberships as materialized (
  select m.group_id from public.reading_group_members m where m.user_id=me
 ), managed as materialized (
  select g.id as group_id from public.reading_groups g where g.owner_id=me
  union
  select k.group_id from lab_cup.group_coleaders k where k.user_id=me and lab_cup.is_group_coleader(k.group_id,me)
  union
  select t.group_id from lab_cup.memberships m
  join lab_cup.teams t on t.church_id=m.church_id
  join lab_cup.churches c on c.id=m.church_id and c.verified
  where m.user_id=me and (m.role='pastor' or (m.role='coordinator' and t.coordinator_id=me))
 ), visible as (
  select group_id from my_memberships
  union
  select group_id from managed
 ), groups as (
  select g.id,g.name,c.name church,m.group_id is not null as is_member,
   case when g.owner_id=me then 'Líder'
        when a.owner_access and g.owner_id<>me then 'Colíder'
        when d.group_id is not null and a.manager_access then 'Gestão'
        else 'Participante' end as role,
   a.owner_access as can_invite,
   a.owner_access or (d.group_id is not null and a.manager_access) as can_manage
  from visible v
  join public.reading_groups g on g.id=v.group_id and g.archived_at is null
  cross join lateral lab_cup.group_access(g.id) a
  left join my_memberships m on m.group_id=g.id
  left join managed d on d.group_id=g.id
  left join lab_cup.teams t on t.group_id=g.id
  left join lab_cup.churches c on c.id=t.church_id and c.verified
  where m.group_id is not null or a.owner_access or (d.group_id is not null and a.manager_access)
 )
 select coalesce(jsonb_agg(to_jsonb(g) order by g.church nulls last,lower(g.name),g.id),'[]'::jsonb)
 into result from groups g;
 return result;
end
$$;

revoke all on function lab_cup.reading_group_directory_for_member() from public,anon,authenticated;
grant execute on function lab_cup.reading_group_directory_for_member() to authenticated;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action='my_groups' then lab_cup.reading_group_directory_for_member()
  when p_action in ('board','group_board') then lab_cup.private_reading_standings(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data)
 end
$$;
notify pgrst,'reload schema';
