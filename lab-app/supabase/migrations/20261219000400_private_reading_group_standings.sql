create function lab_cup.private_reading_standings(p_action text,p_data jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid;
 group_name text;
 period_start date;
 page_no int;
 response jsonb;
begin
 if not exists (select 1 from auth.users u where u.id=me and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;
 if p_action='board' then
  response:=lab_cup.reading_community(p_action,p_data);
  if jsonb_typeof(response->'mine') is distinct from 'object' then return response; end if;
  select m.group_id into group_key
  from public.reading_group_members m
  join public.reading_groups g on g.id=m.group_id and g.archived_at is null
  join lab_cup.teams t on t.group_id=m.group_id
  join lab_cup.churches c on c.id=t.church_id and c.verified
  where m.user_id=me;
  return response || jsonb_build_object('my_group_id',group_key);
 end if;
 if p_action is distinct from 'group_board' then raise exception 'Ação indisponível.'; end if;

 group_key:=(p_data->>'group')::uuid;
 select g.name into group_name from public.reading_groups g
 join public.reading_group_members m on m.group_id=g.id and m.user_id=me
 where g.id=group_key and g.archived_at is null;
 if not found then raise exception 'Apenas integrantes podem ver a classificação deste grupo.'; end if;

 period_start:=lab_cup.start_day(case when p_data->>'period'='week' then 'week' else 'month' end);
 page_no:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
 with scores as materialized (
  select * from lab_cup.group_trail_scores(array[group_key],period_start)
 ), standings as materialized (
  select s.display_name name,coalesce(p.points,0) points,coalesce(p.days,0) days,m.user_id=me mine,
   rank() over(order by coalesce(p.points,0) desc,coalesce(p.days,0) desc) place,m.user_id
  from public.reading_group_members m
  join public.lab_game_stats s on s.user_id=m.user_id and s.leaderboard_opt_in
  join auth.users u on u.id=m.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
   and (u.banned_until is null or u.banned_until<now())
  left join scores p on p.user_id=m.user_id
  where m.group_id=group_key
 ), visible as (
  select * from standings order by place,lower(name),user_id limit 12 offset page_no*12
 )
 select jsonb_build_object(
  'name',group_name,
  'total',(select count(*) from standings),
  'entries',coalesce((select jsonb_agg(to_jsonb(v)-'user_id' order by v.place,lower(v.name),v.user_id) from visible v),'[]'::jsonb)
 ) into response;
 return response;
end
$$;
revoke all on function lab_cup.private_reading_standings(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.private_reading_standings(text,jsonb) to authenticated;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_action in ('board','group_board') then lab_cup.private_reading_standings(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data) end
$$;
notify pgrst,'reload schema';
