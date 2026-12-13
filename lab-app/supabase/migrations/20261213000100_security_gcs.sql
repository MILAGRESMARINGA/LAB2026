-- Security hardening for groups, identities, church metadata and role limits.
alter table lab_cup.churches
 add column if not exists city text not null default '',
 add column if not exists state text not null default '',
 add column if not exists neighborhood text not null default '',
 add column if not exists pastor text not null default '',
 add column if not exists address text not null default '';
alter table lab_cup.church_requests
 add column if not exists proposed_city text not null default '',
 add column if not exists proposed_state text not null default '',
 add column if not exists proposed_neighborhood text not null default '',
 add column if not exists proposed_pastor text not null default '',
 add column if not exists proposed_address text not null default '';
create table if not exists lab_cup.pastor_requests(
 id uuid primary key default gen_random_uuid(),
 church_id uuid not null references lab_cup.churches(id) on delete cascade,
 candidate uuid not null references auth.users(id) on delete cascade,
 nominated_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(church_id,candidate)
);
alter table lab_cup.pastor_requests enable row level security;
revoke all on lab_cup.pastor_requests from anon,authenticated,public;

drop index if exists lab_cup.cup_verified_name;
create unique index if not exists cup_verified_church_identity
 on lab_cup.churches(lower(btrim(name)),lower(btrim(city)),lower(btrim(neighborhood)),lower(btrim(pastor)),lower(btrim(address))) where verified;
create unique index if not exists cup_player_alias_unique on lab_cup.players(lower(btrim(alias))) where active;
create unique index if not exists cup_one_coordinator_per_church on lab_cup.memberships(church_id) where role='coordinator';

create or replace function lab_cup.enforce_role_caps()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role not in ('pastor','coordinator') then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.role-cap:'||new.church_id::text,0));
 if new.role='coordinator' and exists(select 1 from lab_cup.memberships m where m.church_id=new.church_id and m.role='coordinator' and m.user_id<>new.user_id) then
  raise exception 'Esta igreja já tem um coordenador. Transfira a função antes.';
 end if;
 if new.role='pastor' and (select count(*) from lab_cup.memberships m where m.church_id=new.church_id and m.role='pastor' and m.user_id<>new.user_id)>=10 then
  raise exception 'Esta igreja já atingiu o limite de 10 pastores.';
 end if;
 return new;
end $$;
drop trigger if exists cup_enforce_role_caps on lab_cup.memberships;
create trigger cup_enforce_role_caps before insert or update of church_id,role on lab_cup.memberships for each row execute function lab_cup.enforce_role_caps();

create or replace function public.register_reading_group_owner()
returns trigger language plpgsql security definer set search_path='' as $body$
begin
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||new.owner_id::text,0));
 if not exists(select 1 from public.reading_group_members m where m.user_id=new.owner_id) then
  insert into public.reading_group_members(group_id,user_id,role) values(new.id,new.owner_id,'leader')
   on conflict(group_id,user_id) do nothing;
 end if;
 insert into public.reading_group_invites(group_id) values(new.id) on conflict(group_id) do nothing;
 return new;
end $body$;

create or replace function lab_cup.enforce_one_gc_membership()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||new.user_id::text,0));
 if exists(select 1 from public.reading_group_members m where m.user_id=new.user_id and m.group_id<>new.group_id) then
  raise exception 'Você já participa de outro GC. Saia dele antes de aceitar um novo convite.';
 end if;
 return new;
end $$;
drop trigger if exists cup_one_gc_per_user on public.reading_group_members;
create trigger cup_one_gc_per_user before insert or update of group_id,user_id on public.reading_group_members for each row execute function lab_cup.enforce_one_gc_membership();

create or replace function lab_cup.enforce_gc_name_unique()
returns trigger language plpgsql security definer set search_path='' as $$
declare church_key uuid; canonical text;
begin
 canonical:=lower(regexp_replace(btrim(new.name),'[[:space:]]+',' ','g'));
 select m.church_id into church_key from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
 where m.user_id=new.owner_id and m.role in ('pastor','leader');
 if church_key is not null then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.group-name:'||church_key::text||':'||canonical,0));
  if exists(select 1 from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
    where t.church_id=church_key and g.id is distinct from new.id
    and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=canonical) then
   raise exception 'Já existe um GC com esse nome nesta igreja.';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists cup_gc_name_unique on public.reading_groups;
create trigger cup_gc_name_unique before insert or update of name,owner_id on public.reading_groups for each row execute function lab_cup.enforce_gc_name_unique();

create or replace function lab_cup.enforce_team_gc_name_unique()
returns trigger language plpgsql security definer set search_path='' as $$
declare canonical text; group_name text;
begin
 select lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g')) into group_name from public.reading_groups g where g.id=new.group_id;
 if group_name is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.group-name:'||new.church_id::text||':'||group_name,0));
 if exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id
  where t.church_id=new.church_id and t.group_id<>new.group_id
  and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=group_name) then
  raise exception 'Já existe um GC com esse nome nesta igreja.';
 end if;
 return new;
end $$;
drop trigger if exists cup_team_gc_name_unique on lab_cup.teams;
create trigger cup_team_gc_name_unique before insert or update of church_id,group_id on lab_cup.teams for each row execute function lab_cup.enforce_team_gc_name_unique();

drop policy if exists "Owner creates groups" on public.reading_groups;
revoke insert on public.reading_groups from authenticated,anon,public;

CREATE OR REPLACE FUNCTION lab_cup.church(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 me uuid:=auth.uid();
 ch uuid;
 my_role text;
 grp uuid:=(p_data->>'group')::uuid;
 target uuid:=(p_data->>'target')::uuid;
 token_in uuid:=(p_data->>'token')::uuid;
 title text:=btrim(coalesce(p_data->>'name',''));
 person text:=btrim(coalesce(p_data->>'label',''));
 requested text:=p_data->>'role';
 is_admin boolean;
 res jsonb;
 req lab_cup.church_requests;
 link_req lab_cup.team_requests;
 other lab_cup.memberships;
 owner_uid uuid;
 city_in text:=btrim(coalesce(p_data->>'city',''));
 state_in text:=upper(btrim(coalesce(p_data->>'state','')));
 neighborhood_in text:=btrim(coalesce(p_data->>'neighborhood',''));
 pastor_in text:=btrim(coalesce(p_data->>'pastor',''));
 address_in text:=btrim(coalesce(p_data->>'address',''));
begin
 if me is null then raise exception 'Entre na sua conta.'; end if;
 select coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
 into is_admin from auth.users u where u.id=me;
 if not found then raise exception 'Sessão inválida.'; end if;
 if p_action not in ('church_home','church_find','church_preview') then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
  perform 1 from lab_cup.memberships where user_id=me for update;
 end if;
 select m.church_id,m.role into ch,my_role from lab_cup.memberships m
 join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=me;
 if p_action='church_home' then
  return jsonb_build_object(
   'church',(select name from lab_cup.churches where id=ch),'role',my_role,'admin',is_admin,
   'protocol',(select left(r.id::text,12) from lab_cup.church_requests r where r.applicant=me),
   'available',(select available from lab_cup.memberships where user_id=me),
   'personal',(select left(handle::text,12) from lab_cup.memberships where user_id=me),
   'pending',(select coalesce(r.proposed_name,c.name) from lab_cup.church_requests r left join lab_cup.churches c on c.id=r.church_id where applicant=me),
   'applications',case when is_admin then (select jsonb_agg(jsonb_build_object('id',r.id,'name',r.proposed_name,'label',r.label,'location',concat_ws(' · ',r.proposed_city,r.proposed_neighborhood,case when r.proposed_pastor<>'' then 'Pr. '||r.proposed_pastor end,r.proposed_address)) order by r.created_at)
     from lab_cup.church_requests r where r.church_id is null and r.applicant<>me) end,
   'nominations',case when is_admin or my_role='pastor' then
    (select jsonb_agg(jsonb_build_object('id',r.id,'name',c.name,'label',m.label,
      'location',concat_ws(' · ',c.city,c.neighborhood,'Pr. '||c.pastor,'Indicado por '||sponsor.label,'Código '||left(m.handle::text,12))) order by r.created_at)
     from lab_cup.pastor_requests r join lab_cup.churches c on c.id=r.church_id
     join lab_cup.memberships m on m.user_id=r.candidate and m.church_id=r.church_id
     join lab_cup.memberships sponsor on sponsor.user_id=r.nominated_by and sponsor.church_id=r.church_id
     where is_admin or (my_role='pastor' and r.church_id=ch)) end,
   'requests',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',r.id,'label',r.label) order by r.created_at)
     from lab_cup.church_requests r where r.church_id=ch) end,
   'links',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',r.id,'label',m.label,'name',g.name) order by g.name)
     from lab_cup.team_requests r join public.reading_groups g on g.id=r.group_id join lab_cup.memberships m on m.user_id=r.applicant where r.church_id=ch) end,
   'members',case when my_role='pastor' then (select jsonb_agg(jsonb_build_object('id',m.handle,'label',m.label,'role',m.role,'available',m.available) order by m.label,m.handle)
     from lab_cup.memberships m where m.church_id=ch and m.user_id<>me) end,
   'groups',(select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'mine',g.owner_id=me,'league',g.competition_opt_in,
     'linked',t.group_id is not null,'pending',r.group_id is not null,'protocol',left(r.id::text,12),'coordinator',coord.label,'owner',lead.label,
     'count',(select count(*) from public.reading_group_members gm where gm.group_id=g.id)) order by g.name,g.id)
     from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
     left join lab_cup.team_requests r on r.group_id=g.id
     left join lab_cup.memberships coord on coord.user_id=t.coordinator_id and coord.church_id=ch
     left join lab_cup.memberships lead on lead.user_id=g.owner_id and lead.church_id=ch
     where g.id in(select lab_cup.managed_groups()))
  );
 elsif p_action='church_find' then
  if length(title) not between 2 and 100 then raise exception 'Digite pelo menos duas letras.'; end if;
  return coalesce((select jsonb_agg(z) from (select id,name,city,neighborhood,pastor from lab_cup.churches where verified and strpos(lower(name),lower(title))>0 order by name,city,neighborhood limit 30) z),'[]'::jsonb);
 elsif p_action='church_request' then
  if ch is not null or length(person) not between 2 and 60 or person ~ '[@[:cntrl:]]' then raise exception 'Verifique sua igreja e o nome de apresentação.'; end if;
  if target is null then
   if length(title) not between 2 and 100 or title ~ '[@[:cntrl:]]' or length(city_in) not between 2 and 80 or length(state_in)<>2 or length(neighborhood_in) not between 2 and 80 or length(pastor_in) not between 2 and 80 or length(address_in)>160 then raise exception 'Informe igreja, cidade, estado, bairro e pastor responsável.'; end if;
   insert into lab_cup.church_requests(applicant,proposed_name,label,proposed_city,proposed_state,proposed_neighborhood,proposed_pastor,proposed_address) values(me,title,person,city_in,state_in,neighborhood_in,pastor_in,address_in);
  else
   if not exists(select 1 from lab_cup.churches where id=target and verified) then raise exception 'Igreja indisponível.'; end if;
   insert into lab_cup.church_requests(applicant,church_id,label) values(me,target,person);
  end if;
 elsif p_action='church_cancel' then
  delete from lab_cup.church_requests where applicant=me;
 elsif p_action='church_review' then
  select * into req from lab_cup.church_requests where id=target for update;
  if not found or req.applicant=me then raise exception 'Pedido indisponível.'; end if;
  if req.church_id is null then
   if not is_admin then raise exception 'Verificação restrita à administração.'; end if;
   if p_data->'approve'='true'::jsonb then
    insert into lab_cup.churches(name,verified,city,state,neighborhood,pastor,address) values(req.proposed_name,true,req.proposed_city,req.proposed_state,req.proposed_neighborhood,req.proposed_pastor,req.proposed_address) returning id into ch;
    insert into lab_cup.memberships(user_id,church_id,role,label) values(req.applicant,ch,'pastor',req.label);
   end if;
  else
   if my_role is distinct from 'pastor' or req.church_id is distinct from ch then raise exception 'Acesso restrito ao gestor.'; end if;
   if p_data->'approve'='true'::jsonb then
    insert into lab_cup.memberships(user_id,church_id,role,label) values(req.applicant,ch,'member',req.label);
   end if;
  end if;
  delete from lab_cup.church_requests where id=target;
 elsif p_action='church_leave' then
  if ch is null then raise exception 'Nenhum vínculo ativo.'; end if;
  perform 1 from lab_cup.churches where id=ch for update;
  if my_role='pastor' and not exists(select 1 from lab_cup.memberships where church_id=ch and role='pastor' and user_id<>me) then
   raise exception 'Nomeie outro gestor antes de sair.';
  end if;
  if exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=me) then
   raise exception 'Desvincule seus GCs da igreja antes de sair.';
  end if;
  delete from lab_cup.memberships where user_id=me;
 elsif p_action='church_available' then
  update lab_cup.memberships set available=coalesce(p_data->'available'='true'::jsonb,false) where user_id=me and church_id=ch;
  if not found then raise exception 'Nenhum vínculo ativo.'; end if;
 elsif p_action='church_role' then
  if my_role is distinct from 'pastor' or requested is null or requested not in ('member','leader','coordinator','remove') then raise exception 'Função indisponível. A promoção a pastor exige aprovação do administrador master.'; end if;
  select * into other from lab_cup.memberships where church_id=ch and handle=target and user_id<>me and role<>'pastor' for update;
  if not found then raise exception 'Participante indisponível.'; end if;
  if requested in ('leader','coordinator','pastor') and not other.available then raise exception 'Peça que a pessoa aceite receber uma função em Minha igreja.'; end if;
  perform 1 from lab_cup.churches where id=ch for update;
  if requested='coordinator' and exists(select 1 from lab_cup.memberships where church_id=ch and role='coordinator' and user_id<>other.user_id) then raise exception 'Esta igreja já tem um coordenador. Transfira a função antes.'; end if;
  if requested='pastor' and (select count(*) from lab_cup.memberships where church_id=ch and role='pastor')>=10 then raise exception 'Esta igreja já atingiu o limite de 10 pastores.'; end if;
  if requested='remove' and exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=other.user_id)
   then raise exception 'Desvincule os GCs do líder primeiro.'; end if;
  if requested<>'coordinator' then
   update lab_cup.teams set coordinator_id=null where church_id=ch and coordinator_id=other.user_id;
  end if;
  if requested='remove' then
   delete from lab_cup.memberships where user_id=other.user_id;
  else
   if requested='member' and exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where g.owner_id=other.user_id and t.church_id=ch) then requested:='leader'; end if;
   update lab_cup.memberships set role=requested,available=false where user_id=other.user_id;
  end if;
 elsif p_action='church_nominate_pastor' then
  if my_role is distinct from 'pastor' or target is null then raise exception 'Indicação restrita ao gestor desta igreja.'; end if;
  select * into other from lab_cup.memberships where church_id=ch and handle=target and user_id<>me and role<>'pastor' for update;
  if not found or not other.available then raise exception 'O membro precisa aceitar receber uma função antes da indicação.'; end if;
  perform 1 from lab_cup.churches where id=ch and verified for update;
  if (select count(*) from lab_cup.memberships where church_id=ch and role='pastor')>=10 then raise exception 'Esta igreja já atingiu o limite de 10 pastores.'; end if;
  insert into lab_cup.pastor_requests(church_id,candidate,nominated_by) values(ch,other.user_id,me)
   on conflict(church_id,candidate) do update set nominated_by=excluded.nominated_by,created_at=now();
 elsif p_action='church_pastor_review' then
  if not is_admin then raise exception 'Aprovação restrita ao administrador master.'; end if;
  if target is null then raise exception 'Indicação indisponível.'; end if;
  perform 1 from lab_cup.pastor_requests where id=target for update;
  if not found then raise exception 'Indicação indisponível.'; end if;
  if p_data->'approve'='true'::jsonb then
   select r.church_id into ch from lab_cup.pastor_requests r where r.id=target;
   perform 1 from lab_cup.churches where id=ch and verified for update;
   if not found then raise exception 'Igreja indisponível.'; end if;
   if (select count(*) from lab_cup.memberships where church_id=ch and role='pastor')>=10 then raise exception 'Esta igreja já atingiu o limite de 10 pastores.'; end if;
   update lab_cup.memberships set role='pastor',available=false
    where church_id=ch and user_id=(select candidate from lab_cup.pastor_requests where id=target)
     and role<>'pastor' and available;
   if not found then raise exception 'Candidato sem vínculo ou autorização atual.'; end if;
  end if;
  delete from lab_cup.pastor_requests where id=target;
 elsif p_action='church_create' then
  if ch is null or my_role not in ('pastor','leader') then raise exception 'Somente pastores e líderes aprovados podem criar GCs.'; end if;
  if jsonb_typeof(p_data->'names') is distinct from 'array' then raise exception 'Informe os nomes.'; end if;
  if jsonb_array_length(p_data->'names') not between 1 and (case when my_role='pastor' then 250 else 1 end)
     or exists(select 1 from jsonb_array_elements_text(p_data->'names') n where n is null or n ~ '[@[:cntrl:]]' or length(btrim(n)) not between 2 and 100)
     or exists(select 1 from jsonb_array_elements_text(p_data->'names') n group by lower(regexp_replace(btrim(n),'[[:space:]]+',' ','g')) having count(*)>1) then
    raise exception 'Use nomes únicos com 2 a 100 caracteres. Apenas pastores aprovados podem criar vários GCs.'; end if;
  if my_role='leader' and exists(select 1 from public.reading_groups g join lab_cup.teams t on t.group_id=g.id where t.church_id=ch and g.owner_id=me) then raise exception 'Um líder pode administrar apenas um GC.'; end if;
  if my_role='leader' and exists(select 1 from public.reading_group_members where user_id=me) then raise exception 'Saia do GC atual antes de criar o seu.'; end if;
  for title in select btrim(n) from jsonb_array_elements_text(p_data->'names') n loop
   perform pg_advisory_xact_lock(hashtextextended('lab_cup.group-name:'||ch::text||':'||lower(regexp_replace(title,'[[:space:]]+',' ','g')),0));
   if exists(select 1 from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
     where (g.owner_id=me or t.church_id=ch) and lower(regexp_replace(btrim(g.name),'[[:space:]]+',' ','g'))=lower(regexp_replace(title,'[[:space:]]+',' ','g'))) then raise exception 'Já existe um GC com esse nome nesta igreja.'; end if;
   insert into public.reading_groups(name,owner_id) values(title,me) returning id into grp;
   insert into lab_cup.teams(group_id,church_id) values(grp,ch);
   if my_role='leader' then insert into public.reading_group_members(group_id,user_id,role) values(grp,me,'leader'); end if;
  end loop;
 elsif p_action='church_link' then
  if ch is null or not exists(select 1 from public.reading_groups where id=grp and owner_id=me)
   or exists(select 1 from lab_cup.teams where group_id=grp) then raise exception 'Vínculo indisponível.'; end if;
  if my_role='pastor' then insert into lab_cup.teams(group_id,church_id) values(grp,ch);
  else insert into lab_cup.team_requests(applicant,group_id,church_id) values(me,grp,ch); end if;
 elsif p_action='church_unlink' then
  if ch is null or (my_role<>'pastor' and not exists(select 1 from public.reading_groups where id=grp and owner_id=me)) then raise exception 'Vínculo indisponível.'; end if;
  delete from lab_cup.team_requests where church_id=ch and group_id=grp;
  delete from lab_cup.teams where church_id=ch and group_id=grp;
  select owner_id into owner_uid from public.reading_groups where id=grp;
  if not exists(select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id where t.church_id=ch and g.owner_id=owner_uid)
   then update lab_cup.memberships set role='member' where church_id=ch and user_id=owner_uid and role='leader'; end if;
 elsif p_action='church_link_review' then
  if my_role is distinct from 'pastor' then raise exception 'Acesso restrito ao gestor.'; end if;
  select * into link_req from lab_cup.team_requests where id=target and church_id=ch for update;
  if not found then raise exception 'Pedido indisponível.'; end if;
  if p_data->'approve'='true'::jsonb then
   if not exists(select 1 from public.reading_groups where id=link_req.group_id and owner_id=link_req.applicant) then raise exception 'Liderança alterada.'; end if;
   insert into lab_cup.teams(group_id,church_id) values(link_req.group_id,ch);
   update lab_cup.memberships set role='leader' where user_id=link_req.applicant and role='member' and church_id=ch;
  end if;
  delete from lab_cup.team_requests where id=target;
 elsif p_action='church_coord' then
  if my_role is distinct from 'pastor' then raise exception 'Acesso restrito ao gestor.'; end if;
  if target is not null then
   select user_id into owner_uid from lab_cup.memberships where church_id=ch and role='coordinator' and handle=target for update;
   if not found then raise exception 'Escolha um coordenador da igreja.'; end if;
  end if;
  update lab_cup.teams set coordinator_id=owner_uid where group_id=grp and church_id=ch;
  if not found then raise exception 'GC indisponível.'; end if;
 elsif p_action='church_leader' then
  if my_role is distinct from 'pastor' or not exists(select 1 from lab_cup.teams where group_id=grp and church_id=ch) then raise exception 'Acesso restrito ao gestor.'; end if;
  select * into other from lab_cup.memberships where church_id=ch and handle=target and user_id<>me for update;
  if not found then raise exception 'Escolha um membro da igreja.'; end if;
  if not other.available then raise exception 'Peça que a pessoa aceite receber uma função em Minha igreja.'; end if;
  -- Existing groups are never taken from another leader.
  update public.reading_groups set owner_id=other.user_id where id=grp and owner_id=me;
  if not found then raise exception 'Apenas o proprietário pode transferir a liderança.'; end if;
  insert into public.reading_group_members(group_id,user_id,role) values(grp,other.user_id,'leader')
   on conflict(group_id,user_id) do update set role='leader';
  delete from public.reading_group_members where group_id=grp and user_id=me;
  update lab_cup.memberships set role=case when role='member' then 'leader' else role end,available=false where user_id=other.user_id;
  delete from lab_cup.gc_links where group_id=grp;
  update public.reading_group_invites set invite_token=gen_random_uuid(),created_at=now() where group_id=grp;
 elsif p_action in ('church_invite','church_revoke') then
  if not exists(select 1 from public.reading_groups where id=grp and owner_id=me for update) then raise exception 'Apenas o líder pode gerar convites.'; end if;
  delete from lab_cup.gc_links where group_id=grp;
  if p_action='church_invite' then
   insert into lab_cup.gc_links(group_id,issuer) values(grp,me)
    returning jsonb_build_object('token',token,'expires',expires_at) into res;
   return res;
  end if;
 elsif p_action in ('church_preview','church_accept') then
  select g.id,jsonb_build_object('name',g.name,'church',c.name) into grp,res
   from lab_cup.gc_links i join public.reading_groups g on g.id=i.group_id and g.owner_id=i.issuer
   left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified
   where i.token=token_in and i.expires_at>clock_timestamp() for share of i;
  if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
  if p_action='church_preview' then return res; end if;
  insert into public.reading_group_members(group_id,user_id,role) values(grp,me,'member') on conflict(group_id,user_id) do nothing;
 else
  raise exception 'Ação não reconhecida.';
 end if;
 return jsonb_build_object('ok',true);
end
$function$

