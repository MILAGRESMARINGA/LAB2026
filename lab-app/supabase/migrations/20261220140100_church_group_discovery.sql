-- Preserve institutional IDs, offices and group links when adding the legal identity.
alter table lab_cup.churches add column cnpj text, add column registry jsonb;
update lab_cup.churches set cnpj='17136313000174',
 registry='{"legal":"IGREJA CENTRO INTERNACIONAL DE AVIVAMENTO","trade":"CIA","cep":"87010470","street":"AVENIDA COMENDADOR AMORIM PEDROSA MOLEIRINHO","number":"2224","district":"ZONA 04","city":"MARINGA","state":"PR"}'
where lab_cup.church_name_key(name)='centro internacional de avivamento'
 and lab_cup.church_name_key(city)='maringa' and state='PR' and lab_cup.church_name_key(neighborhood)='novo horizonte';
alter table lab_cup.churches alter column cnpj set not null,
 add unique(cnpj), add check(cnpj ~ '^[A-Z0-9]{12}[0-9]{2}$');
drop index if exists lab_cup.cup_verified_church_identity;
create table lab_cup.congregacoes(
 id uuid primary key default gen_random_uuid(), igreja_id uuid not null references lab_cup.churches on delete cascade,
 nickname text not null check(length(trim(nickname)) between 2 and 100),
 cep text not null check(cep ~ '^[0-9]{8}$'), number text not null check(length(trim(number)) between 1 and 16),
 street text not null, district text not null, city text not null, state text not null,
 unique(igreja_id,cep,number), unique(igreja_id,id)
);
alter table lab_cup.memberships add column congregation_id uuid,
 add foreign key(church_id,congregation_id) references lab_cup.congregacoes(igreja_id,id);
alter table lab_cup.teams add column congregation_id uuid,
 add foreign key(church_id,congregation_id) references lab_cup.congregacoes(igreja_id,id);
create table lab_cup.registry_cache(kind text, key text, details jsonb not null, fetched timestamptz not null default now(),primary key(kind,key));
create table lab_cup.church_intro(user_id uuid primary key references auth.users on delete cascade);
insert into lab_cup.church_intro select id from auth.users;
create table lab_cup.discovery_limits(user_id uuid references auth.users on delete cascade, operation text,
 started timestamptz not null, hits int not null,primary key(user_id,operation));
create table lab_cup.person_invites(
 id uuid primary key default gen_random_uuid(),group_id uuid not null references public.reading_groups on delete cascade,
 sender uuid not null references auth.users on delete cascade, recipient uuid not null references auth.users on delete cascade,
 state text not null default 'pending' check(state in ('pending','accepted','declined')), claimed_at timestamptz, created_at timestamptz not null default now(),
 unique(group_id,recipient),check(sender<>recipient)
);
create index person_invites_inbox on lab_cup.person_invites(recipient) where state='pending';
alter table lab_cup.person_invites enable row level security;
alter table lab_cup.registry_cache enable row level security;
alter table lab_cup.church_intro enable row level security;
alter table lab_cup.discovery_limits enable row level security;
alter table lab_cup.congregacoes enable row level security;
revoke all on lab_cup.person_invites,lab_cup.registry_cache,lab_cup.church_intro,lab_cup.discovery_limits,lab_cup.congregacoes from public,anon,authenticated;
-- A private code book avoids exposing invitation codes through pre-existing SELECT grants on groups.
create table lab_cup.discovery_codes(group_id uuid primary key references public.reading_groups on delete cascade,
 code text unique not null, visible boolean not null default false);
alter table lab_cup.discovery_codes enable row level security;
revoke all on lab_cup.discovery_codes from public,anon,authenticated;
create function lab_cup.assign_discovery_code(g uuid) returns void language plpgsql set search_path='' as $$
begin
 loop
  insert into lab_cup.discovery_codes(group_id,code)
   values(g,upper(left(replace(gen_random_uuid()::text,'-',''),6))) on conflict do nothing;
  exit when found or exists(select from lab_cup.discovery_codes where group_id=g);
 end loop;
end $$;
create function lab_cup.new_discovery_code() returns trigger language plpgsql security definer set search_path='' as $$
begin perform lab_cup.assign_discovery_code(new.id); return new; end $$;
create trigger group_discovery_code after insert on public.reading_groups for each row execute function lab_cup.new_discovery_code();
select lab_cup.assign_discovery_code(id) from public.reading_groups;
revoke all on function lab_cup.assign_discovery_code(uuid),lab_cup.new_discovery_code() from public,anon,authenticated;
create function lab_cup.limit_discovery(op text, maximum int) returns void language plpgsql set search_path='' as $$
declare n int;
begin
 insert into lab_cup.discovery_limits as l values(auth.uid(),op,clock_timestamp(),1)
 on conflict(user_id,operation) do update set started=case when l.started < now()-interval '1 minute' then now() else l.started end,
 hits=case when l.started < now()-interval '1 minute' then 1 else l.hits+1 end returning hits into n;
 if n>maximum then raise exception 'Muitas tentativas. Aguarde um minuto.'; end if;
end $$;
revoke all on function lab_cup.limit_discovery(text,int) from public,anon,authenticated;
create function public.lab_cache_registry(p_kind text,p_key text,p_details jsonb) returns void language sql security definer set search_path='' as $$
 insert into lab_cup.registry_cache values(p_kind,p_key,p_details,now())
 on conflict(kind,key) do update set details=excluded.details,fetched=now()
$$;
revoke all on function public.lab_cache_registry(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_cache_registry(text,text,jsonb) to service_role;
create function lab_cup.registry_action(action text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); c lab_cup.churches; m lab_cup.memberships; branch uuid; info jsonb; addr jsonb;
 k text:=d->>'key'; category text:=d->>'kind'; num text:=upper(btrim(d->>'number')); result jsonb; fields jsonb;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 select * into m from lab_cup.memberships where user_id=me;
 case action
 when 'intro' then return to_jsonb(m.user_id is null and not exists(select from lab_cup.church_intro where user_id=me));
 when 'dismiss_intro' then insert into lab_cup.church_intro values(me) on conflict do nothing; return 'true';
 when 'lookup' then
  perform lab_cup.limit_discovery('registry',24);
  if category='cnpj' then
   select * into c from lab_cup.churches where cnpj=k;
   if found and c.registry is not null then info:=c.registry; end if;
  elsif category is distinct from 'cep' then raise exception 'Consulta inválida.'; end if;
  if info is null then select details into info from lab_cup.registry_cache where kind=category and key=k and fetched>now()-interval '7 days'; end if;
  if info is null then return null; end if;
  if category='cep' then return info; end if;
  return info||jsonb_build_object('branches',coalesce((select jsonb_agg(to_jsonb(b)-'igreja_id' order by nickname,id) from lab_cup.congregacoes b where igreja_id=c.id),'[]'));
 when 'link' then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
  select * into c from lab_cup.churches where cnpj=k;
  if c.id is null then
   select details into info from lab_cup.registry_cache where kind='cnpj' and key=k and fetched>now()-interval '7 days';
   if info is null then raise exception 'Consulte o CNPJ novamente.'; end if;
   insert into lab_cup.churches(cnpj,registry,name,city,state,neighborhood,address,verified)
   values(k,info,left(coalesce(nullif(info->>'trade',''),info->>'legal'),100),info->>'city',info->>'state',info->>'district',info->>'street',true)
   on conflict(cnpj) do update set cnpj=excluded.cnpj returning * into c;
  end if;
  if d ? 'cep' then
   select details into addr from lab_cup.registry_cache where kind='cep' and key=d->>'cep' and fetched>now()-interval '7 days';
   if addr is null or num is null or length(num) not between 1 and 16 or length(btrim(coalesce(d->>'nickname',''))) not between 2 and 100 then raise exception 'Confira o CEP, o número e o apelido.'; end if;
   insert into lab_cup.congregacoes(igreja_id,nickname,cep,number,street,district,city,state)
   values(c.id,btrim(d->>'nickname'),d->>'cep',num,addr->>'street',addr->>'district',addr->>'city',addr->>'state')
   on conflict(igreja_id,cep,number) do update set number=excluded.number returning id into branch;
  else branch:=(d->>'branch')::uuid;
   if branch is not null and not exists(select from lab_cup.congregacoes where igreja_id=c.id and id=branch) then raise exception 'Selecione um local desta igreja.'; end if;
  end if;
  insert into lab_cup.memberships as existing(user_id,church_id,congregation_id) values(me,c.id,branch)
   on conflict(user_id) do update set congregation_id=excluded.congregation_id where existing.church_id=excluded.church_id;
  if not found then raise exception 'Você já está vinculado a outra igreja.'; end if;
  insert into lab_cup.church_intro values(me) on conflict do nothing;
  return jsonb_build_object('church',c.name);
 when 'create_church_group' then
  fields:=lab_cup.clean_reading_group_hierarchy(jsonb_build_object('leader',d->>'leader','president',d->>'pastor'));
  if m.user_id is null or length(coalesce(fields->>'leader',''))<2 or length(coalesce(fields->>'president',''))<2 then raise exception 'Informe igreja, líder e pastor.'; end if;
  result:=lab_cup.create_group_with_hierarchy(d||jsonb_build_object('kind','church','linked',true,'hierarchy',fields));
  update lab_cup.teams set congregation_id=m.congregation_id where group_id=(result->>'id')::uuid and church_id=m.church_id;
  return result;
 else raise exception 'Opção inválida.';
 end case;
end $$;
revoke all on function lab_cup.registry_action(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.registry_action(text,jsonb) to authenticated;
-- All historical creation entry points call this helper.
alter function lab_cup.create_group_with_hierarchy(jsonb) rename to create_group_before_registry;
create function lab_cup.create_group_with_hierarchy(p_data jsonb) returns jsonb language plpgsql set search_path='' as $$
declare result jsonb; m lab_cup.memberships;
begin
 if p_data->>'kind'='church' or p_data->>'linked'='true' then
  select * into m from lab_cup.memberships where user_id=auth.uid() for share;
  if m.user_id is null then raise exception 'Entre em uma igreja verificada para criar um grupo vinculado.'; end if;
  if p_data->>'linked' is distinct from 'true' or length(btrim(coalesce(p_data#>>'{hierarchy,leader}','')))<2
   or length(btrim(coalesce(p_data#>>'{hierarchy,president}','')))<2 then raise exception 'Informe igreja, líder e pastor.'; end if;
 end if;
 result:=lab_cup.create_group_before_registry(p_data);
 if m.user_id is not null then update lab_cup.teams set congregation_id=m.congregation_id where group_id=(result->>'id')::uuid; end if;
 return result;
end $$;
revoke all on function lab_cup.create_group_with_hierarchy(jsonb),lab_cup.create_group_before_registry(jsonb) from public,anon,authenticated;
alter function lab_cup.church(text,jsonb) rename to church_before_cnpj;
create function lab_cup.church(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; fields jsonb; m lab_cup.memberships;
begin
 if p_action in ('church_register','church_register_pending') then raise exception 'Abra Grupos e vincule a igreja pelo CNPJ.'; end if;
 if p_action<>'church_create' then return lab_cup.church_before_cnpj(p_action,p_data); end if;
 fields:=lab_cup.clean_reading_group_hierarchy(p_data->'hierarchy');
 if length(coalesce(fields->>'leader',''))<2 or length(coalesce(fields->>'president',''))<2 then raise exception 'Informe igreja, líder e pastor.'; end if;
 select * into m from lab_cup.memberships where user_id=auth.uid() for share;
 result:=lab_cup.church_before_cnpj(p_action,p_data);
 insert into lab_cup.reading_group_hierarchy(group_id,fields)
 select t.group_id,fields from lab_cup.teams t join public.reading_groups g on g.id=t.group_id
 where t.church_id=m.church_id and g.owner_id=auth.uid() and g.archived_at is null
 and exists(select from jsonb_array_elements_text(p_data->'names') n where btrim(n)=g.name);
 update lab_cup.teams t set congregation_id=m.congregation_id from public.reading_groups g
 where g.id=t.group_id and t.church_id=m.church_id and g.owner_id=auth.uid() and g.archived_at is null
 and exists(select from jsonb_array_elements_text(p_data->'names') n where btrim(n)=g.name);
 return result;
end $$;
revoke all on function lab_cup.church_before_cnpj(text,jsonb) from public,anon,authenticated;
revoke all on function lab_cup.church(text,jsonb) from public,anon,authenticated;
create function lab_cup.safe_reader_name(value text) returns text language sql immutable set search_path='' as $$
 select case when value !~ '[@0-9[:cntrl:]]' then nullif(btrim(value),'') end
$$;
revoke all on function lab_cup.safe_reader_name(text) from public,anon,authenticated;
create function lab_cup.discovery_action(action text,d jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); grp uuid:=(d->>'group')::uuid; who uuid:=(d->>'reader')::uuid;
 term text:=lab_cup.church_name_key(d->>'name'); phone_query text:=regexp_replace(term,'[^0-9]','','g');
 mine lab_cup.memberships; inv lab_cup.person_invites; result jsonb; group_kind text;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 if action in ('people','invite_person','visibility','settings') and not exists(
  select from lab_cup.group_access(grp) where owner_access) then raise exception 'Apenas a liderança deste grupo.'; end if;
 case action
 when 'search','local_groups' then
  perform lab_cup.limit_discovery('groups',45);
  if action='search' and length(coalesce(term,'')) not between 2 and 100 then raise exception 'Informe o nome ou código.'; end if;
  select * into mine from lab_cup.memberships where user_id=me;
  return coalesce((select jsonb_agg(to_jsonb(x) order by lower(x.name),x.id) from (
   select g.id,g.name,coalesce(g.group_kind,case when t.church_id is null then 'independent' else 'church' end) kind,
    coalesce(b.nickname,c.name,g.church_label) church,
    coalesce(lab_cup.safe_reader_name(p.full_name),lab_cup.safe_reader_name(s.display_name),'Líder do grupo') leader,
    case when mb.user_id is not null then 'member' when r.state in ('pending','declined') then r.state end status
   from public.reading_groups g join lab_cup.discovery_codes k on k.group_id=g.id
   left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id
   left join lab_cup.congregacoes b on b.id=t.congregation_id
   left join public.lab_member_profiles p on p.user_id=g.owner_id left join public.lab_game_stats s on s.user_id=g.owner_id
   left join public.reading_group_members mb on mb.group_id=g.id and mb.user_id=me
   left join lab_cup.reading_group_requests r on r.group_id=g.id and r.user_id=me
   where g.archived_at is null and case when action='local_groups' then t.church_id=mine.church_id and t.congregation_id is not distinct from mine.congregation_id
    else upper(term)=k.code or ((c.id is not null or g.group_kind='church' or k.visible)
     and not exists(select from regexp_split_to_table(term,'[[:space:]]+') word where strpos(lab_cup.church_name_key(
     concat_ws(' ',g.name,c.name,c.registry->>'trade',c.registry->>'legal',b.nickname,g.church_label)),word)=0)) end
   order by lower(g.name),g.id limit 13 offset 12*greatest(0,least(1000,coalesce((d->>'page')::int,0)))
  ) x),'[]');
 when 'request' then
  perform 1 from public.reading_groups g join lab_cup.discovery_codes k on k.group_id=g.id
   left join lab_cup.teams t on t.group_id=g.id where g.id=grp and g.archived_at is null
   and (g.group_kind='church' or t.group_id is not null or k.visible or k.code=upper(btrim(d->>'code'))) for share of g;
  if not found then raise exception 'Localize este grupo pelo código.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||me::text,0));
  if exists(select from public.reading_group_members where group_id=grp and user_id=me) then return '{"state":"member"}'; end if;
  if exists(select from lab_cup.teams where group_id=grp) and exists(select from public.reading_group_members m join lab_cup.teams t using(group_id) where m.user_id=me) then raise exception 'Você já participa de um grupo de igreja.'; end if;
  if (select count(*) from lab_cup.reading_group_requests where user_id=me and state='pending')>=20 then raise exception 'Você já tem 20 pedidos em análise.'; end if;
  insert into lab_cup.reading_group_requests as r(group_id,user_id) values(grp,me) on conflict(group_id,user_id) do update set state='pending',created_at=now() where r.state='accepted';
  return (select jsonb_build_object('state',state) from lab_cup.reading_group_requests where group_id=grp and user_id=me);
 when 'settings','visibility' then
  if action='visibility' then update lab_cup.discovery_codes set visible=(d->>'visible')::boolean where group_id=grp; end if;
  return (select jsonb_build_object('code',code,'visible',visible) from lab_cup.discovery_codes where group_id=grp);
 when 'people' then
  perform lab_cup.limit_discovery('people',12);
  if length(coalesce(term,'')) not between 3 and 100 then raise exception 'Digite pelo menos três caracteres.'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.name,x.id) from (
   select u.id,coalesce(lab_cup.safe_reader_name(p.full_name),lab_cup.safe_reader_name(s.display_name),'Leitor LABGAME') name,lab_cup.safe_reader_name(a.alias) alias
   from auth.users u left join public.lab_member_profiles p on p.user_id=u.id
   left join public.lab_game_stats s on s.user_id=u.id left join lab_cup.players a on a.user_id=u.id and a.active
   where u.id<>me and lab_cup.group_reader_available(u.id) and not exists(select from lab_cup.reader_blocks bl
    where (bl.user_id,bl.target_id) in ((me,u.id),(u.id,me)))
   and not exists(select from public.reading_group_members where group_id=grp and user_id=u.id)
   and not exists(select from lab_cup.person_invites where group_id=grp and recipient=u.id and state in ('pending','declined'))
   and (strpos(lab_cup.church_name_key(concat_ws(' ',lab_cup.safe_reader_name(p.full_name),lab_cup.safe_reader_name(s.display_name),lab_cup.safe_reader_name(a.alias))),term)>0
    or (term ~ '^[+() 0-9.-]+$' and length(phone_query) in (10,11,12,13)
     and (case when length(phone_query) in (10,11) then '55'||phone_query else phone_query end)=
      (case when length(regexp_replace(p.phone,'[^0-9]','','g')) in (10,11) then '55' else '' end)||regexp_replace(p.phone,'[^0-9]','','g')))
   order by name,u.id limit 10
  ) x),'[]');
 when 'invite_person' then
  perform lab_cup.limit_discovery('invites',8);
  if not lab_cup.group_reader_available(who) or who=me or exists(select from public.reading_group_members where group_id=grp and user_id=who)
   or exists(select from lab_cup.reader_blocks where (user_id,target_id) in ((me,who),(who,me))) then raise exception 'Convite indisponível.'; end if;
  insert into lab_cup.person_invites as i(group_id,sender,recipient) values(grp,me,who) on conflict(group_id,recipient) do update
   set id=gen_random_uuid(),sender=me,state='pending',claimed_at=null,created_at=now() where i.state='accepted' returning * into inv;
  if not found then raise exception 'Já existe um convite para esta pessoa.'; end if;
  return jsonb_build_object('id',inv.id);
 when 'inbox' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'group',g.name,'sender',coalesce(lab_cup.safe_reader_name(p.full_name),lab_cup.safe_reader_name(s.display_name),'Liderança do grupo')) order by i.created_at desc)
   from lab_cup.person_invites i join public.reading_groups g on g.id=i.group_id and g.archived_at is null
   left join public.lab_member_profiles p on p.user_id=i.sender left join public.lab_game_stats s on s.user_id=i.sender
   where i.recipient=me and i.state='pending' and not exists(select from public.reading_group_members where group_id=g.id and user_id=me)
   and not exists(select from lab_cup.reader_blocks where (user_id,target_id) in ((me,i.sender),(i.sender,me)))),'[]');
 when 'respond' then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||me::text,0));
  select i.* into inv from lab_cup.person_invites i join public.reading_groups g on g.id=i.group_id and g.archived_at is null
   where i.recipient=me and i.id=(d->>'invite')::uuid and i.state='pending' for update of i;
  if not found or jsonb_typeof(d->'accept') is distinct from 'boolean' then raise exception 'Convite indisponível.'; end if;
  if (d->>'accept')::boolean then
   if exists(select from lab_cup.reader_blocks where (user_id,target_id) in ((me,inv.sender),(inv.sender,me)))
    or not exists(select from public.reading_groups where id=inv.group_id and (owner_id=inv.sender or lab_cup.is_group_coleader(id,inv.sender))) then raise exception 'Este convite perdeu a validade.'; end if;
   insert into public.reading_group_members(group_id,user_id,role) values(inv.group_id,me,'member') on conflict do nothing;
   update lab_cup.reading_group_requests set state='accepted' where group_id=inv.group_id and user_id=me;
  end if;
  update lab_cup.person_invites set state=case when (d->>'accept')::boolean then 'accepted' else 'declined' end where id=inv.id;
  return 'true';
 else raise exception 'Opção indisponível.';
 end case;
end $$;
revoke all on function lab_cup.discovery_action(text,jsonb) from public,anon,authenticated;
grant execute on function lab_cup.discovery_action(text,jsonb) to authenticated;
-- Keep the stable public RPC. Its previous route map stays private.
alter function public.lab_reading_community(text,jsonb) set schema lab_cup;
alter function lab_cup.lab_reading_community(text,jsonb) rename to community_before_discovery;
create function public.lab_reading_community(p_action text,p_data jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select case when p_action like 'registry\_%' escape '\' then lab_cup.registry_action(substr(p_action,10),p_data)
 when p_action like 'discover\_%' escape '\' then lab_cup.discovery_action(substr(p_action,10),p_data)
 when p_action in ('search','request') then lab_cup.discovery_action(p_action,p_data)
 else lab_cup.community_before_discovery(p_action,p_data) end
$$;
revoke all on function public.lab_reading_community(text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_reading_community(text,jsonb) to authenticated;
-- Distinguish push payloads on the server; a browser cannot choose another recipient.
alter function public.lab_group_push_claim(uuid,uuid) rename to lab_reading_push_claim;
create function public.lab_group_push_claim(p_alert uuid,p_sender uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare recipient_id uuid; config jsonb;
begin
 update lab_cup.person_invites i set claimed_at=now() from public.reading_groups g
 where i.id=p_alert and i.sender=p_sender and i.group_id=g.id and g.archived_at is null and i.state='pending' and i.claimed_at is null
 and (g.owner_id=p_sender or lab_cup.is_group_coleader(g.id,p_sender)) returning i.recipient into recipient_id;
 if not found then return public.lab_reading_push_claim(p_alert,p_sender); end if;
 config:=lab_cup.group_push_config();
 if config is null then return null; end if;
 return jsonb_build_object('kind','group-invite','config',config,'devices',coalesce((select jsonb_agg(to_jsonb(v)) from (
 select d.endpoint,d.p256dh,d.auth_key from lab_cup.group_push_devices d join auth.sessions s on (s.id,s.user_id)=(d.session_id,d.reader_id)
 where d.reader_id=recipient_id and (s.not_after is null or s.not_after>now()) order by d.updated_at desc limit 5) v),'[]'));
end $$;
revoke all on function public.lab_group_push_claim(uuid,uuid) from public,anon,authenticated;
grant execute on function public.lab_group_push_claim(uuid,uuid) to service_role;
notify pgrst,'reload schema';
