-- Group roles belong to group membership, including independent groups.
delete from lab_cup.group_coleaders c
where not exists (select from public.reading_group_members m where (m.group_id,m.user_id)=(c.group_id,c.user_id));

alter table lab_cup.group_coleaders drop constraint group_coleaders_user_id_fkey;
alter table lab_cup.group_coleaders add constraint group_coleaders_group_membership_fkey
 foreign key (group_id,user_id) references public.reading_group_members(group_id,user_id) on delete cascade;

create or replace function lab_cup.is_group_coleader(p_group uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from lab_cup.group_coleaders c where c.group_id=p_group and c.user_id=p_user)
$$;

-- The new creation flow grants group leadership without assigning church office.
-- Older formal groups retain their existing regularization controls.
alter table public.reading_groups add column self_managed boolean not null default false;

-- Church administration and leadership of the group are different permissions.
create or replace function lab_cup.group_access(p_group uuid)
returns table (owner_access boolean, manager_access boolean, pastor_access boolean)
language sql stable security invoker set search_path='' as $$
 select (g.owner_id=u.id and (g.self_managed or (g.independent_open and t.group_id is null)))
   or coalesce(g.owner_id=u.id and c.verified and m.role in ('pastor','coordinator','leader')
     and (t.church_id is null or m.church_id=t.church_id)
     and (m.role<>'coordinator' or t.coordinator_id=u.id),false)
   or lab_cup.is_group_coleader(g.id,u.id),
   coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
     or (g.independent_open and t.group_id is null and g.owner_id=u.id)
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

create table lab_cup.reading_group_hierarchy (
 group_id uuid primary key references public.reading_groups(id) on delete cascade,
 fields jsonb not null check (jsonb_typeof(fields)='object')
);
alter table lab_cup.reading_group_hierarchy enable row level security;
revoke all on lab_cup.reading_group_hierarchy from public,anon,authenticated;

create function lab_cup.clean_reading_group_hierarchy(p_fields jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare field record;
 result jsonb:='{}';
 normalized text;
begin
 if p_fields is null then return result; end if;
 if jsonb_typeof(p_fields) is distinct from 'object' then raise exception 'Confira a hierarquia do grupo.'; end if;
 for field in select * from jsonb_each(p_fields) loop
  if field.key not in ('church','president','coordinator','advisor','leader','coleader')
    or jsonb_typeof(field.value) is distinct from 'string' then raise exception 'Confira a hierarquia do grupo.'; end if;
  normalized:=btrim(field.value#>>'{}');
  if char_length(normalized)>120 or normalized ~ '[@[:cntrl:]]' then
   raise exception 'Use até 120 caracteres por campo da hierarquia.';
  end if;
  if normalized<>'' then result:=result||jsonb_build_object(field.key,normalized); end if;
 end loop;
 return result;
end
$$;
revoke all on function lab_cup.clean_reading_group_hierarchy(jsonb) from public,anon,authenticated;

create function lab_cup.group_reader_available(p_reader uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from auth.users u where u.id=p_reader and u.deleted_at is null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now()))
$$;
revoke all on function lab_cup.group_reader_available(uuid) from public,anon,authenticated;

create function lab_cup.create_group_with_hierarchy(p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare me uuid:=auth.uid();
 group_key uuid;
 church_key uuid;
 name_in text:=btrim(regexp_replace(coalesce(p_data->>'name',''),'[[:space:]]+',' ','g'));
 linked boolean;
 fields jsonb;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 if char_length(name_in) not between 2 and 100 or name_in ~ '[@[:cntrl:]]'
   or jsonb_typeof(p_data->'linked') is distinct from 'boolean' then raise exception 'Confira o nome e o tipo de grupo.'; end if;
 fields:=lab_cup.clean_reading_group_hierarchy(p_data->'hierarchy');
 linked:=(p_data->>'linked')::boolean;
 if linked then
  select m.church_id into church_key from lab_cup.memberships m
   join lab_cup.churches c on c.id=m.church_id and c.verified
   where m.user_id=me for share of m,c;
  if church_key is null then raise exception 'Entre em uma igreja verificada para criar um grupo vinculado.'; end if;
 end if;
 insert into public.reading_groups(name,owner_id,independent_open,self_managed)
 values(name_in,me,not linked,true) returning id into group_key;
 if linked then insert into lab_cup.teams(group_id,church_id) values(group_key,church_key); end if;
 insert into public.reading_group_members(group_id,user_id,role) values(group_key,me,'leader')
  on conflict(group_id,user_id) do nothing;
 if fields<>'{}'::jsonb then insert into lab_cup.reading_group_hierarchy values(group_key,fields); end if;
 return jsonb_build_object('id',group_key);
end
$$;
revoke all on function lab_cup.create_group_with_hierarchy(jsonb) from public,anon,authenticated;

-- Current membership sets the cohort. A confirmed day belongs to the group
-- only when it was completed on or after entry, including after a journey restart.
create function lab_cup.group_reading_dashboard(p_group uuid,p_detailed boolean)
returns jsonb language sql stable security invoker set search_path='' as $$
 with dates as (select lab_cup.today() as today),
 roster as materialized (
  select m.user_id,m.joined_at,(m.joined_at at time zone 'America/Sao_Paulo')::date as joined_day,
   coalesce(nullif(btrim(p.full_name),''),
     case when strpos(coalesce(s.display_name,''),'@')=0 then nullif(btrim(s.display_name),'') end,'Leitor LABGAME') as name,
   case when g.owner_id=m.user_id then 'Líder'
        when c.user_id is not null then 'Colíder' else 'Participante' end as role
  from public.reading_group_members m
  join public.reading_groups g on g.id=m.group_id and g.archived_at is null
  left join lab_cup.group_coleaders c on (c.group_id,c.user_id)=(m.group_id,m.user_id)
  left join public.lab_member_profiles p on p.user_id=m.user_id
  left join public.lab_game_stats s on s.user_id=m.user_id
  where m.group_id=p_group and lab_cup.group_reader_available(m.user_id)
 ),
 completions as (
  select m.user_id,m.joined_at,coalesce(max(c.confirmed_at),
    (r.started_on+n.day_number-1)::timestamp at time zone 'America/Sao_Paulo') as completed_at
  from roster m join public.lab_game_runs r on r.user_id=m.user_id and r.completed_days>0
  cross join lateral generate_series(1,r.completed_days) as n(day_number)
  left join public.lab_game_chapter_checks c on c.run_id=r.id and c.day_number=n.day_number
  group by m.user_id,m.joined_at,r.id,r.started_on,n.day_number
  union all
  select m.user_id,m.joined_at,s.completed_at
  from roster m join public.lab_v2_runs r on r.user_id=m.user_id
  join public.lab_v2_stages s on s.run_id=r.id and s.completed_at is not null
 ),
 daily_reads as materialized (
  select distinct c.user_id,(c.completed_at at time zone 'America/Sao_Paulo')::date as day
  from completions c cross join dates d
  where c.completed_at>=greatest(c.joined_at,(d.today-59)::timestamp at time zone 'America/Sao_Paulo')
    and c.completed_at<=now()
 ),
 members as materialized (
  select m.user_id,m.name,m.role,
   count(r.day) filter(where r.day>=d.today-6)::int as days,
   max(r.day) as last_reading,
   coalesce(bool_or(r.day=d.today),false) as read_today
  from roster m cross join dates d left join daily_reads r on r.user_id=m.user_id
  group by m.user_id,m.name,m.role
 ),
 totals as (
  select count(*)::int as member_count,count(*) filter(where days>0)::int as active,
   count(*) filter(where days=0)::int as inactive,coalesce(round(avg(days),1),0) as consistency,
   coalesce(bool_or(role='Líder' and days>0),false)
    and coalesce(bool_or(role='Colíder' and days>0),false)
    and count(*) filter(where role='Participante' and days>0)>=3 as official,
   coalesce(jsonb_agg(name order by lower(name),user_id)
    filter(where role='Participante' and days>0),'[]'::jsonb) as participants,
   case when p_detailed then coalesce(jsonb_agg(
    jsonb_build_object('id',user_id,'name',name,'role',role,'days',days,'last_reading',last_reading,'read_today',read_today)
    order by case role when 'Líder' then 0 when 'Colíder' then 1 else 2 end,lower(name),user_id),'[]'::jsonb)
   end as members
  from members
 ),
 calendar as (
  select d.today-n as day,n as age from dates d cross join generate_series(0,59) n
 ),
 counts as (
  select d.day,d.age,count(m.user_id) as eligible,count(r.user_id) as read
  from calendar d left join roster m on m.joined_day<=d.day
  left join daily_reads r on (r.user_id,r.day)=(m.user_id,d.day)
  group by d.day,d.age
 ),
 metrics as (
  select coalesce(round(100.0*sum(read) filter(where age=0)/nullif(sum(eligible) filter(where age=0),0),1),0) as day,
   coalesce(round(100.0*sum(read) filter(where age<7)/nullif(sum(eligible) filter(where age<7),0),1),0) as week,
   coalesce(round(100.0*sum(read) filter(where age<30)/nullif(sum(eligible) filter(where age<30),0),1),0) as month,
   coalesce(round(100.0*sum(read) filter(where age between 7 and 13)/nullif(sum(eligible) filter(where age between 7 and 13),0),1),0) as previous_week,
   coalesce(round(100.0*sum(read) filter(where age>=30)/nullif(sum(eligible) filter(where age>=30),0),1),0) as previous_month,
   jsonb_agg(jsonb_build_object('date',day,'percent',coalesce(round(100.0*read/nullif(eligible,0),1),0)) order by day)
    filter(where age<30) as trend
  from counts
 )
 select jsonb_build_object('name',g.name,'hierarchy',coalesce(h.fields,'{}'::jsonb),
   'official',t.official,'participants',t.participants)
   || case when p_detailed then to_jsonb(t)-'official'-'participants'||to_jsonb(k) else '{}'::jsonb end
 from public.reading_groups g left join lab_cup.reading_group_hierarchy h on h.group_id=g.id
 cross join totals t cross join metrics k where g.id=p_group and g.archived_at is null
$$;
revoke all on function lab_cup.group_reading_dashboard(uuid,boolean) from public,anon,authenticated;

create function lab_cup.manage_reading_group(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare me uuid:=auth.uid();
 group_key uuid:=(p_data->>'group')::uuid;
 reader_key uuid:=(p_data->>'reader')::uuid;
 owner_key uuid;
 result jsonb;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 if p_action='dashboard' then
  select lab_cup.group_reading_dashboard(group_key,true) into result
  from lab_cup.group_access(group_key) a where a.owner_access;
  if result is null then raise exception 'Somente a liderança deste grupo pode abrir o painel.'; end if;
  return result;
 end if;

 select g.owner_id into owner_key from public.reading_groups g where g.id=group_key and g.archived_at is null for update;
 if not found or not exists(select from lab_cup.group_access(group_key) a where a.owner_access) then
  raise exception 'Somente a liderança deste grupo pode gerenciá-lo.';
 end if;
 if p_action='save_group_hierarchy' then
  insert into lab_cup.reading_group_hierarchy values(group_key,lab_cup.clean_reading_group_hierarchy(p_data->'hierarchy'))
  on conflict(group_id) do update set fields=excluded.fields;
 elsif p_action='set_group_coleader' then
  if owner_key<>me then raise exception 'Somente o líder pode definir a co-liderança.'; end if;
  if reader_key is null then
   delete from lab_cup.group_coleaders where group_id=group_key;
  else
   if reader_key=owner_key or not lab_cup.group_reader_available(reader_key)
     or not exists(select from public.reading_group_members m where (m.group_id,m.user_id)=(group_key,reader_key)) then
    raise exception 'Selecione um participante deste grupo.';
   end if;
   insert into lab_cup.group_coleaders(group_id,user_id,assigned_by) values(group_key,reader_key,me)
    on conflict(group_id) do update set user_id=excluded.user_id,assigned_by=excluded.assigned_by
    where group_coleaders.user_id is distinct from excluded.user_id;
  end if;
 elsif p_action='remove_group_reader' then
  if reader_key is null or reader_key=owner_key or (owner_key<>me and lab_cup.is_group_coleader(group_key,reader_key)) then
   raise exception 'Esta pessoa não pode ser removida por você.';
  end if;
  delete from public.reading_group_members where (group_id,user_id)=(group_key,reader_key);
  if found then
   update lab_cup.reading_group_requests set state='declined' where (group_id,user_id)=(group_key,reader_key);
   delete from lab_cup.gc_links where group_id=group_key;
   update public.reading_group_invites set invite_token=gen_random_uuid(),created_at=now() where group_id=group_key;
  end if;
 else
  raise exception 'Ação indisponível.';
 end if;
 return '{"ok":true}'::jsonb;
end
$$;
revoke all on function lab_cup.manage_reading_group(text,jsonb) from public,anon,authenticated;

alter function lab_cup.church(text,jsonb) rename to church_before_leader_dashboard;
create function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare legacy_reader uuid;
begin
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
revoke all on function lab_cup.church(text,jsonb) from public,anon,authenticated;

create function lab_cup.reading_groups_with_status()
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(g.item||case when (g.item->>'is_member')::boolean or (g.item->>'can_invite')::boolean then
   coalesce(lab_cup.group_reading_dashboard((g.item->>'id')::uuid,false)-'name','{}'::jsonb) else '{}'::jsonb end
   order by g.position),'[]'::jsonb)
 from jsonb_array_elements(lab_cup.reading_group_directory_for_member()) with ordinality g(item,position)
$$;
revoke all on function lab_cup.reading_groups_with_status() from public,anon,authenticated;

-- The wrapper keeps existing actions on their original permission paths.
create function lab_cup.group_dashboard_action(p_action text,p_data jsonb)
returns jsonb language sql security definer set search_path='' as $$
 select case when p_action='my_groups' then lab_cup.reading_groups_with_status()
  else lab_cup.manage_reading_group(p_action,p_data) end
$$;
revoke all on function lab_cup.group_dashboard_action(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.group_dashboard_action(text,jsonb) to authenticated;

create or replace function public.lab_reading_community(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' as $$
 select case
  when p_action in ('my_groups','dashboard','save_group_hierarchy','set_group_coleader','remove_group_reader')
   then lab_cup.group_dashboard_action(p_action,p_data)
  when p_action='board' then lab_cup.private_reading_standings(p_action,p_data)
  when p_action in ('group_board','performance_group_board','reader_performance','leadership','leadership_overview','leader_visibility','my_points')
   then lab_cup.reading_performance(p_action,p_data)
  else lab_cup.reading_community(p_action,p_data)
 end
$$;
notify pgrst,'reload schema';
