alter table public.reading_groups
 add column group_kind text check (group_kind in ('family','independent','church'));

-- Reuse legacy creation for installed clients. The new wizard records the type
-- and uses its own group UUID to allow a safe retry after an interrupted response.
create or replace function lab_cup.create_group_with_hierarchy(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare me uuid:=auth.uid();
 group_key uuid:=coalesce((p_data->>'request')::uuid,gen_random_uuid());
 church_key uuid;
 name_in text:=btrim(regexp_replace(coalesce(p_data->>'name',''),'[[:space:]]+',' ','g'));
 kind text:=p_data->>'kind';
 linked boolean;
 fields jsonb;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 if char_length(name_in) not between 2 and 100 or name_in ~ '[@[:cntrl:]]'
   or jsonb_typeof(p_data->'linked') is distinct from 'boolean'
   or (kind is not null and kind not in ('family','independent','church')) then
  raise exception 'Confira o nome e o tipo de grupo.';
 end if;
 linked:=(p_data->>'linked')::boolean;
 if linked and kind is not null and kind<>'church' then
  raise exception 'Somente grupos de Igreja podem ser vinculados.';
 end if;
 fields:=lab_cup.clean_reading_group_hierarchy(p_data->'hierarchy');
 if p_data ? 'request' then
  perform pg_advisory_xact_lock(hashtextextended('group-create:'||group_key::text,0));
  if exists (select from public.reading_groups g where g.id=group_key) then
   if exists (select from public.reading_groups g where g.id=group_key and g.owner_id=me
     and g.archived_at is null and g.name=name_in and g.group_kind is not distinct from kind) then
    return jsonb_build_object('id',group_key);
   end if;
   raise exception 'Este cadastro já foi usado. Abra Criar grupo novamente.';
  end if;
 end if;
 if linked then
  select m.church_id into church_key from lab_cup.memberships m
   join lab_cup.churches c on c.id=m.church_id and c.verified
   where m.user_id=me for share of m,c;
  if church_key is null then raise exception 'Entre em uma igreja verificada para criar um grupo vinculado.'; end if;
 end if;
 insert into public.reading_groups(id,name,owner_id,independent_open,self_managed,group_kind)
 values(group_key,name_in,me,not linked,true,coalesce(kind,case when linked then 'church' else 'independent' end));
 if linked then insert into lab_cup.teams(group_id,church_id) values(group_key,church_key); end if;
 insert into public.reading_group_members(group_id,user_id,role) values(group_key,me,'leader')
  on conflict(group_id,user_id) do nothing;
 if fields<>'{}'::jsonb then insert into lab_cup.reading_group_hierarchy values(group_key,fields); end if;
 return jsonb_build_object('id',group_key);
end
$$;

create function lab_cup.group_list_card(p_group uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with roster as materialized (select * from lab_cup.group_performance_roster(p_group)),
 ranked as (
  select r.mine,rank() over(order by coalesce(s.points,0) desc,coalesce(s.days,0) desc) as place
  from roster r left join lab_cup.group_trail_scores(array[p_group],lab_cup.start_day('month')) s on s.user_id=r.user_id
  where r.shared and not r.hidden
 )
 select jsonb_build_object('kind',coalesce(g.group_kind,case when t.church_id is null then 'independent' else 'church' end),
  'member_count',(select count(*) from roster),'formed',(select count(*)>=3 from roster),
  'my_points',case when exists(select from roster where mine) then coalesce((
    select points from lab_cup.reading_trail_totals(array[auth.uid()],lab_cup.start_day('month'))),0) end,
  'my_place',(select place from ranked where mine))
 from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
 where g.id=p_group and g.archived_at is null
$$;
revoke all on function lab_cup.group_list_card(uuid) from public,anon,authenticated;

-- Read existing rewards and XP ledgers. No score, life, or enrollment is awarded here.
create function lab_cup.group_achievement_totals(p_group uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 with roster as materialized (
  select r.user_id,coalesce(s.total_xp,0) legacy_xp,coalesce(s.best_days,0) legacy_best
  from lab_cup.group_performance_roster(p_group) r
  left join public.lab_game_stats s on s.user_id=r.user_id
 ), v2 as materialized (
  select v.user_id,v.id,v.started_at,count(s.day_number) filter(where s.completed_at is not null) as days,
   coalesce(sum(s.late_penalty),0) as penalties
  from roster r join public.lab_v2_runs v on v.user_id=r.user_id
  left join public.lab_v2_stages s on s.run_id=v.id
  group by v.user_id,v.id,v.started_at
 ), best as (
  select user_id,max(days) days from v2 group by user_id
 ), latest as (
  select distinct on (user_id) user_id,id,penalties from v2 order by user_id,started_at desc,id desc
 )
 select jsonb_build_object(
  'medals',(select count(*) from lab_cup.prizes p join roster r on r.user_id=p.owner_id where p.title like 'Medalha %'),
  'galardoes',(select count(*) from roster r cross join lateral lab_cup.legacy_reading_cycle_awards(r.user_id))
   +(select count(*) from public.lab_v2_cycle_awards a join roster r on r.user_id=a.user_id),
  'talents',(select coalesce(sum(least(365,greatest(r.legacy_best,coalesce(b.days,0)))/7),0)
   from roster r left join best b using(user_id)),
  'xp',(select coalesce(sum(legacy_xp),0) from roster)+(select coalesce(sum(
   greatest(0,10*(select count(*) from public.lab_v2_chapter_checks c where c.run_id=v.id)-v.penalties)
    +(select coalesce(sum(awarded_xp),0) from public.lab_v2_study_rewards s where s.run_id=v.id)
    +(select coalesce(sum(awarded_xp),0) from public.lab_v2_video_rewards s where s.run_id=v.id)
    +(select coalesce(sum(bonus_xp),0) from public.lab_v2_cycle_awards a where a.run_id=v.id)
   ),0) from latest v))
$$;
revoke all on function lab_cup.group_achievement_totals(uuid) from public,anon,authenticated;

create function lab_cup.group_workspace_settings(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare me uuid:=auth.uid();
 group_key uuid:=(p_data->>'group')::uuid;
 group_row public.reading_groups%rowtype;
 recipient uuid:=(p_data->>'reader')::uuid;
 church_key uuid;
 name_in text;
 archive_reason text;
 link jsonb;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 select * into group_row from public.reading_groups where id=group_key and archived_at is null for update;
 if not found or not exists(select from lab_cup.group_access(group_key) where owner_access) then
  raise exception 'Somente a liderança deste grupo pode gerenciá-lo.';
 end if;
 select t.church_id into church_key from lab_cup.teams t where t.group_id=group_key;
 if p_action='group_share_link' then
  select jsonb_build_object('token',l.token,'expires',l.expires_at) into link from lab_cup.gc_links l
   where l.group_id=group_key and l.expires_at>now() order by l.expires_at desc limit 1;
  return coalesce(link,lab_cup.church('church_invite',jsonb_build_object('group',group_key)));
 elsif p_action='group_revoke_link' then
  perform lab_cup.church('church_revoke',jsonb_build_object('group',group_key));
  update public.reading_group_invites set invite_token=gen_random_uuid(),created_at=now() where group_id=group_key;
 elsif p_action='group_rename' then
  name_in:=btrim(regexp_replace(coalesce(p_data->>'name',''),'[[:space:]]+',' ','g'));
  if char_length(name_in) not between 2 and 100 or name_in~'[@[:cntrl:]]' then
   raise exception 'Informe um nome de 2 a 100 caracteres.';
  end if;
  update public.reading_groups set name=name_in where id=group_key;
  insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
   values(group_key,church_key,me,'rename','Edição do nome',jsonb_build_object('before',group_row.name,'after',name_in));
 elsif p_action='group_transfer' then
  if group_row.owner_id<>me then raise exception 'Somente o líder pode transferir a liderança.'; end if;
  if recipient is null or recipient=me or not lab_cup.group_reader_available(recipient) then
   raise exception 'Selecione outro integrante deste grupo.';
  end if;
  perform 1 from public.reading_group_members where (group_id,user_id)=(group_key,recipient) for update;
  if not found then raise exception 'Selecione outro integrante deste grupo.'; end if;
  if not group_row.self_managed and church_key is not null and not exists (
   select from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
   where m.user_id=recipient and m.church_id=church_key and m.role in ('leader','coordinator','pastor')
  ) then raise exception 'Neste grupo, escolha um integrante com função de liderança na igreja.'; end if;
  delete from lab_cup.group_coleaders where (group_id,user_id)=(group_key,recipient);
  update public.reading_group_members set role=case when user_id=recipient then 'leader' else 'member' end
   where group_id=group_key and user_id in (me,recipient);
  update public.reading_groups set owner_id=recipient,self_managed=true where id=group_key;
  delete from lab_cup.gc_links where group_id=group_key;
  update public.reading_group_invites set invite_token=gen_random_uuid(),created_at=now() where group_id=group_key;
  insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
   values(group_key,church_key,me,'leader','Transferência de liderança',jsonb_build_object('previous',me,'next',recipient));
 elsif p_action='group_delete' then
  if group_row.owner_id<>me then raise exception 'Somente o líder pode excluir o grupo.'; end if;
  archive_reason:=btrim(coalesce(p_data->>'reason','Exclusão pelo líder'));
  if char_length(archive_reason) not between 3 and 300 or archive_reason~'[[:cntrl:]]' then
   raise exception 'Confira o motivo de encerramento.';
  end if;
  insert into lab_cup.archived_group_members(group_id,user_id,joined_at,role)
   select group_id,user_id,joined_at,role from public.reading_group_members where group_id=group_key;
  insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
   values(group_key,church_key,me,'archive',archive_reason,jsonb_build_object('name',group_row.name,
    'members',(select count(*) from lab_cup.archived_group_members where group_id=group_key),
    'league',group_row.competition_opt_in,
    'history',coalesce((select jsonb_agg(to_jsonb(r) order by r.starts desc) from lab_cup.season_results r where r.entity_id=group_key),'[]'::jsonb)));
  update public.reading_groups set archived_at=now(),competition_opt_in=false where id=group_key;
  delete from lab_cup.gc_links where group_id=group_key;
  delete from lab_cup.team_requests where group_id=group_key;
  delete from lab_cup.reading_group_requests where group_id=group_key;
  delete from lab_cup.teams where group_id=group_key;
  delete from public.reading_group_invites where group_id=group_key;
  delete from public.reading_group_members where group_id=group_key;
 else
  raise exception 'Ação indisponível.';
 end if;
 return '{"ok":true}'::jsonb;
end
$$;
revoke all on function lab_cup.group_workspace_settings(text,jsonb) from public,anon,authenticated;

-- Installed clients must pass the same ownership check when archiving a group.
create or replace function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare legacy_reader uuid;
begin
 if p_action='church_group_archive' then return lab_cup.group_workspace_settings('group_delete',p_data); end if;
 if p_action='church_create_reading_group' then return lab_cup.create_group_with_hierarchy(p_data); end if;
 if p_action='church_coleader' then
  if p_data->>'target' is not null then
   select user_id into legacy_reader from lab_cup.memberships where handle=(p_data->>'target')::uuid;
   if not found then raise exception 'Selecione um participante deste grupo.'; end if;
  end if;
  return lab_cup.manage_reading_group('set_group_coleader',p_data||jsonb_build_object('reader',legacy_reader));
 end if;
 return lab_cup.church_before_leader_dashboard(p_action,p_data);
end
$$;

create function lab_cup.group_workspace_action(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not lab_cup.group_reader_available(auth.uid()) then raise exception 'Entre na sua conta.'; end if;
 case p_action
 when 'groups_home' then
  select jsonb_build_object('groups',coalesce(jsonb_agg(g.item||lab_cup.group_list_card((g.item->>'id')::uuid)
    ||coalesce(lab_cup.group_reading_dashboard((g.item->>'id')::uuid,false)-'name','{}'::jsonb)
    order by g.position),'[]'::jsonb),'church',(
    select c.name from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
    where m.user_id=auth.uid())) into result
  from jsonb_array_elements(lab_cup.reading_group_directory_for_member()) with ordinality g(item,position)
  where (g.item->>'is_member')::boolean or (g.item->>'can_invite')::boolean;
  return result;
 when 'group_create' then
  if p_data->>'kind' is null or p_data->>'request' is null then raise exception 'Escolha o tipo de grupo.'; end if;
  return lab_cup.create_group_with_hierarchy(p_data-'hierarchy');
 when 'group_report' then
  result:=lab_cup.manage_reading_group('dashboard',p_data);
  return result||jsonb_build_object('achievements',lab_cup.group_achievement_totals((p_data->>'group')::uuid));
 else
  return lab_cup.group_workspace_settings(p_action,p_data);
 end case;
end
$$;
revoke all on function lab_cup.group_workspace_action(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.group_workspace_action(text,jsonb) to authenticated;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action in ('groups_home','group_create','group_report','group_share_link','group_revoke_link','group_rename','group_transfer','group_delete')
   then lab_cup.group_workspace_action(p_action,p_data)
  when p_action in ('my_groups','dashboard','save_group_hierarchy','set_group_coleader','remove_group_reader')
   then lab_cup.group_dashboard_action(p_action,p_data)
  when p_action='board' then lab_cup.private_reading_standings(p_action,p_data)
  when p_action in ('group_board','performance_group_board','reader_performance','leadership','leadership_overview','leader_visibility','my_points')
   then lab_cup.reading_performance(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data)
 end
$$;
notify pgrst,'reload schema';
