-- Separate voluntary reading groups from the one church-team membership.
alter table public.reading_groups add column independent_open boolean not null default false;

create table lab_cup.group_coleaders (
 group_id uuid primary key references public.reading_groups(id) on delete cascade,
 user_id uuid not null references lab_cup.memberships(user_id) on delete cascade,
 assigned_by uuid references auth.users(id) on delete set null
);
alter table lab_cup.group_coleaders enable row level security;
revoke all on lab_cup.group_coleaders from public, anon, authenticated;

create function lab_cup.is_group_coleader(p_group uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
   select 1 from lab_cup.group_coleaders l
   join lab_cup.teams t on t.group_id=l.group_id
   join lab_cup.churches c on c.id=t.church_id and c.verified
   join lab_cup.memberships m on m.user_id=l.user_id and m.church_id=t.church_id
   join public.reading_group_members r on r.user_id=l.user_id and r.group_id=l.group_id
   where l.group_id=p_group and l.user_id=p_user
 )
$$;
revoke all on function lab_cup.is_group_coleader(uuid,uuid) from public, anon, authenticated;

create or replace function lab_cup.enforce_one_gc_membership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.reading_groups where id=new.group_id and archived_at is null for share;
 if not found then raise exception 'Este grupo está encerrado.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||new.user_id::text,0));
 if exists (select 1 from lab_cup.teams where group_id=new.group_id)
    and exists (select 1 from public.reading_group_members m join lab_cup.teams t on t.group_id=m.group_id
      where m.user_id=new.user_id and m.group_id<>new.group_id) then
   raise exception 'Você já participa de um grupo de igreja. Saia dele antes de entrar em outro.';
 end if;
 return new;
end;
$$;

create function lab_cup.check_reading_team_link()
returns trigger language plpgsql security definer set search_path='' as $$
declare reader uuid;
begin
 perform 1 from public.reading_groups where id=new.group_id and archived_at is null for update;
 if not found then raise exception 'Este grupo está encerrado.'; end if;
 for reader in select user_id from public.reading_group_members where group_id=new.group_id order by user_id loop
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||reader::text,0));
  if exists(select 1 from public.reading_group_members m join lab_cup.teams t on t.group_id=m.group_id
    where m.user_id=reader and m.group_id<>new.group_id) then
   raise exception 'Um participante já pertence a outro grupo de igreja. Revise os vínculos antes de continuar.';
  end if;
 end loop;
 return new;
end;
$$;
create trigger cup_check_reading_team_link before insert or update of group_id,church_id on lab_cup.teams
for each row execute function lab_cup.check_reading_team_link();
revoke all on function lab_cup.check_reading_team_link() from public, anon, authenticated;

-- Church uniqueness belongs to the linked team, regardless of the owner's other affiliations.
create or replace function lab_cup.enforce_gc_name_unique()
returns trigger language plpgsql security definer set search_path='' as $$
declare church_key uuid; canonical text:=lower(regexp_replace(btrim(new.name),'[[:space:]]+',' ','g'));
begin
 select church_id into church_key from lab_cup.teams where group_id=new.id;
 if church_key is not null then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.group-name:'||church_key::text||':'||canonical,0));
  if exists(select 1 from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
    where t.church_id=church_key and g.id<>new.id and g.archived_at is null
      and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=canonical) then
   raise exception 'Já existe um grupo com esse nome nesta igreja.';
  end if;
 elsif new.independent_open then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.independent-name:'||new.owner_id::text,0));
  if exists(select 1 from public.reading_groups g where g.owner_id=new.owner_id and g.id<>new.id
     and g.archived_at is null and not exists(select 1 from lab_cup.teams t where t.group_id=g.id)
     and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=canonical) then
   raise exception 'Você já tem um grupo independente com esse nome.';
  end if;
 end if;
 return new;
end;
$$;

create or replace function lab_cup.group_access(p_group uuid)
returns table (owner_access boolean, manager_access boolean, pastor_access boolean)
language sql stable security invoker set search_path='' as $$
  select
    coalesce(g.owner_id=u.id and c.verified and m.role in ('pastor','coordinator','leader')
      and (t.church_id is null or m.church_id=t.church_id)
      and (m.role<>'coordinator' or t.coordinator_id=u.id),false)
      or (g.independent_open and t.group_id is null and g.owner_id=u.id)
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


create or replace function lab_cup.managed_groups()
returns setof uuid language sql stable security invoker set search_path='' as $$
 select g.id from public.reading_groups g where g.archived_at is null and
  (g.owner_id=auth.uid() or lab_cup.is_group_coleader(g.id,auth.uid())
  or exists(select 1 from lab_cup.teams t join lab_cup.memberships m on m.church_id=t.church_id
    join lab_cup.churches c on c.id=t.church_id and c.verified
    where t.group_id=g.id and m.user_id=auth.uid()
      and (m.role='pastor' or (m.role='coordinator' and t.coordinator_id=m.user_id)))
  or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb))
$$;

create function lab_cup.clear_reading_coleadership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_TABLE_NAME='teams' then
  if TG_OP='UPDATE' and old.church_id=new.church_id and old.group_id=new.group_id then return new; end if;
  delete from lab_cup.group_coleaders where group_id=old.group_id;
 else
  delete from lab_cup.group_coleaders where group_id=old.group_id and user_id=old.user_id;
 end if;
 return null;
end;
$$;
create trigger cup_clear_coleader_team after delete or update of church_id,group_id on lab_cup.teams
for each row execute function lab_cup.clear_reading_coleadership();
create trigger cup_clear_coleader_membership after delete on public.reading_group_members
for each row execute function lab_cup.clear_reading_coleadership();
revoke all on function lab_cup.clear_reading_coleadership() from public, anon, authenticated;

create function lab_cup.revoke_former_coleader_invites()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from lab_cup.gc_links where group_id=old.group_id;
 return null;
end;
$$;
create trigger cup_revoke_former_coleader_invites after delete or update of user_id on lab_cup.group_coleaders
for each row execute function lab_cup.revoke_former_coleader_invites();
revoke all on function lab_cup.revoke_former_coleader_invites() from public, anon, authenticated;

alter function lab_cup.church(text,jsonb) rename to church_before_community;
revoke all on function lab_cup.church_before_community(text,jsonb) from public, anon, authenticated;
create function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid;
 group_owner uuid;
 church_key uuid;
 member_role text;
 candidate uuid;
 name_in text:=btrim(coalesce(p_data->>'name',''));
 term text;
 linked boolean;
 response jsonb;
begin
 if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;
 if p_action='church_home' then
  response:=lab_cup.church_before_community(p_action,p_data);
  return response || jsonb_build_object(
   'reading_groups_enabled',true,
   'joined_groups',coalesce((
     select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'church',c.name,
       'role',case when g.owner_id=me then 'Líder' when lab_cup.is_group_coleader(g.id,me) then 'Co-líder' else 'Participante' end)
       order by g.name,g.id)
     from public.reading_group_members r join public.reading_groups g on g.id=r.group_id and g.archived_at is null
     left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified
     where r.user_id=me),'[]'::jsonb),
   'groups',coalesce((
     select jsonb_agg(item || jsonb_build_object('church_name',c.name,
       'coleader',(select cm.label from lab_cup.group_coleaders k
         join lab_cup.memberships cm on cm.user_id=k.user_id and cm.church_id=t.church_id
         where k.group_id=t.group_id and lab_cup.is_group_coleader(k.group_id,k.user_id)),
       'co_candidates',coalesce((select jsonb_agg(m.handle order by m.label,m.handle)
         from lab_cup.memberships m join public.reading_group_members r on r.user_id=m.user_id and r.group_id=g.id
         where m.church_id=t.church_id and m.available and m.user_id<>g.owner_id
           and exists(select 1 from lab_cup.group_access(g.id) a where a.pastor_access)),'[]'::jsonb))
       order by item->>'name',g.id)
     from jsonb_array_elements(coalesce(response->'groups','[]'::jsonb)) item
     join public.reading_groups g on g.id=(item->>'id')::uuid
     left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified),'[]'::jsonb));
 elsif p_action='church_find' then
  if char_length(name_in) not between 2 and 100 then raise exception 'Digite pelo menos duas letras.'; end if;
  term:=lower(translate(name_in,'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç','AAAAEEIOOOUCaaaaeeiooouc'));
  return coalesce((select jsonb_agg(to_jsonb(hit)) from (
   select id,name,city,state,neighborhood,pastor from lab_cup.churches c where c.verified
   and not exists(select 1 from regexp_split_to_table(term,'[[:space:]]+') as words(word)
     where strpos(lower(translate(concat_ws(' ',c.name,c.city,c.state,c.neighborhood,c.pastor),
       'ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúç','AAAAEEIOOOUCaaaaeeiooouc')),words.word)=0)
   order by name,city,neighborhood,id limit 30) hit),'[]'::jsonb);
 elsif p_action='church_create_reading_group' then
  if char_length(name_in) not between 2 and 100 or name_in ~ '[@[:cntrl:]]'
     or jsonb_typeof(p_data->'linked') is distinct from 'boolean' then raise exception 'Confira o nome e o tipo de grupo.'; end if;
  linked:=(p_data->>'linked')::boolean;
  if linked then
   select m.church_id,m.role into church_key,member_role from lab_cup.memberships m
    join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=me for share of m;
   if church_key is null or member_role not in ('leader','pastor') then
    raise exception 'Peça à gestão da igreja para aprovar sua liderança antes de criar um grupo vinculado.';
   end if;
  end if;
  insert into public.reading_groups(name,owner_id,independent_open) values(name_in,me,not linked) returning id into group_key;
  if linked then insert into lab_cup.teams(group_id,church_id) values(group_key,church_key); end if;
  insert into public.reading_group_members(group_id,user_id,role) values(group_key,me,'leader')
    on conflict(group_id,user_id) do nothing;
  return jsonb_build_object('id',group_key);
 elsif p_action='church_coleader' then
  group_key:=(p_data->>'group')::uuid;
  select g.owner_id,t.church_id into group_owner,church_key from public.reading_groups g
    join lab_cup.teams t on t.group_id=g.id where g.id=group_key and g.archived_at is null for update of g;
  if not found or not exists(select 1 from lab_cup.group_access(group_key) a where a.pastor_access)
    then raise exception 'Somente a gestão pastoral pode definir a co-liderança.'; end if;
  if p_data->>'target' is null then
   delete from lab_cup.group_coleaders where group_id=group_key;
  else
   select m.user_id into candidate from lab_cup.memberships m
    join public.reading_group_members r on r.user_id=m.user_id and r.group_id=group_key
    where m.church_id=church_key and m.handle=(p_data->>'target')::uuid and m.available and m.user_id<>group_owner for update of m;
   if not found then raise exception 'Selecione um participante da igreja que aceitou receber uma função.'; end if;
   insert into lab_cup.group_coleaders(group_id,user_id,assigned_by) values(group_key,candidate,me)
    on conflict(group_id) do update set user_id=excluded.user_id,assigned_by=excluded.assigned_by;
   update lab_cup.memberships set available=false where user_id=candidate;
  end if;
  delete from lab_cup.gc_links where group_id=group_key;
  insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason,details)
   values(group_key,church_key,me,'leader','Alteração da co-liderança',jsonb_build_object('coleader',candidate));
  return '{"ok":true}'::jsonb;
 elsif p_action in ('church_invite','church_revoke') then
  group_key:=(p_data->>'group')::uuid;
  select owner_id into group_owner from public.reading_groups where id=group_key and archived_at is null for update;
  if not found or not exists(select 1 from lab_cup.group_access(group_key) a where a.owner_access)
    then raise exception 'Somente a liderança do grupo pode gerenciar convites.'; end if;
  delete from lab_cup.gc_links where group_id=group_key;
  if p_action='church_invite' then
   -- The invitation is issued on behalf of the current owner and is reset when leadership changes.
   insert into lab_cup.gc_links(group_id,issuer) values(group_key,group_owner)
     returning jsonb_build_object('token',token,'expires',expires_at) into response;
   return response;
  end if;
  return '{"ok":true}'::jsonb;
 end if;
 return lab_cup.church_before_community(p_action,p_data);
end;
$$;
revoke all on function lab_cup.church(text,jsonb) from public, anon, authenticated;

create or replace function lab_cup.page(p_data jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
 me uuid:=auth.uid(); sc text:=p_data->>'scope'; per text:=p_data->>'period';
 ctx uuid:=(p_data->>'context')::uuid; dt date:=lab_cup.start_day(per);
 n int:=greatest(1,least(10,coalesce((p_data->>'size')::int,4)));
 collective boolean:=sc in ('teams','churches','church_teams','coord');
 pg int:=greatest(0,least(1000000,coalesce((p_data->>'page')::int,0))); payload jsonb;
begin
 if (sc in ('church','church_teams','gc','coord'))<>(ctx is not null) or dt is null then raise exception 'Escolha a comunidade e o período.'; end if;
 perform lab_cup.settle_due_duels(null,sc,per,ctx,dt);
 with standings as materialized (
  select b.*,row_number() over(order by b.place,b.label,b.entity_id) num,
    case when sc='churches' then exists(select 1 from lab_cup.memberships m where m.church_id=b.entity_id and m.user_id=me)
    when sc in ('teams','church_teams','coord') then exists(select 1 from public.reading_group_members m where m.group_id=b.entity_id and m.user_id=me)
    else b.entity_id=me end mine,
    case when collective then exists(select 1 from lab_cup.duel_representatives(sc,b.entity_id) r where r.user_id=me)
      else b.entity_id=me end represents
  from lab_cup.board(sc,per,ctx,dt) b
 ), mine as materialized (select * from standings where mine order by num limit 1),
 bounds as (select count(*) total,least(pg,greatest(0,(count(*)-1)/n)) page from standings),
 entries as (
  select s.num,jsonb_build_object('name',s.label,'place',s.place,'score',s.score,'mine',s.mine,'days',s.days,
   'members',s.members,'rate',s.rate,
   'player',case when not collective then p.public_id end,
   'origin',case when sc='world' then nullif(concat_ws(' · ',nullif(p.city,''),nullif(p.state,''),nullif(p.country,'')),'') end,
   'church',case when sc='world' then (
     select c.name from lab_cup.social_preferences s_p
     join lab_cup.memberships m on m.user_id=s_p.user_id
     join lab_cup.churches c on c.id=m.church_id and c.verified
     where s_p.user_id=p.user_id and s_p.show_community
   ) end,
   'opponent',case when source.entity_id is not null then
     case when collective then s.entity_id else p.public_id end end,
   'source',case when collective then source.entity_id end) item
  from standings s cross join bounds t left join lab_cup.players p on p.user_id=s.entity_id
  left join lateral (
    select m.entity_id from standings m
    where m.represents and not s.represents and m.score=s.score and s.score>0
      and (not collective or exists(
        select 1 from lab_cup.duel_representatives(sc,s.entity_id) r where r.user_id<>me))
      and not exists(
        select 1 from lab_cup.matches g where g.scope=sc and g.period=per and g.start_day=dt
         and g.context_id is not distinct from ctx
         and least(coalesce(g.host_entity,g.host),coalesce(g.guest_entity,g.guest))=least(m.entity_id,s.entity_id)
         and greatest(coalesce(g.host_entity,g.host),coalesce(g.guest_entity,g.guest))=greatest(m.entity_id,s.entity_id))
    order by m.place limit 1
  ) source on true
  where s.num>t.page*n and s.num<=(t.page+1)*n
 )
 select jsonb_build_object('start',dt,'total',t.total,'page',t.page,'entries',coalesce((select jsonb_agg(item order by num) from entries),'[]'),
    'mine',(select jsonb_build_object('place',m.place,'score',m.score,'page',(m.num-1)/n,'name',m.label,
    'gap',case when m.place>3 then (select min(s.score)-m.score from standings s where s.place<=3) end) from mine m))
 into payload from bounds t;
 return payload;
end $$;



