-- Record the accountable administrator separately from pastoral roles.
create table lab_cup.church_administrators (
 church_id uuid primary key references lab_cup.churches(id) on delete cascade,
 administrator uuid references auth.users(id) on delete set null,
 assigned_at timestamptz not null default now()
);
create table lab_cup.church_administration_log (
 id bigint generated always as identity primary key,
 church_id uuid not null references lab_cup.churches(id) on delete cascade,
 actor uuid references auth.users(id) on delete set null,
 previous_administrator uuid references auth.users(id) on delete set null,
 administrator uuid references auth.users(id) on delete set null,
 reason text not null,
 recorded_at timestamptz not null default now()
);
alter table lab_cup.church_administrators enable row level security;
alter table lab_cup.church_administration_log enable row level security;
revoke all on lab_cup.church_administrators,lab_cup.church_administration_log from public,anon,authenticated;

create function lab_cup.church_name_key(value text) returns text
language sql immutable strict set search_path='' as $$
 select translate(lower(regexp_replace(btrim(value),'[[:space:]]+',' ','g')),
  'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc')
$$;
revoke all on function lab_cup.church_name_key(text) from public,anon,authenticated;

alter function lab_cup.church(text,jsonb) rename to church_before_registration;
revoke all on function lab_cup.church_before_registration(text,jsonb) from public,anon,authenticated;

create function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 me uuid:=auth.uid();
 church_key uuid;
 church_name text;
 city_name text;
 state_code text;
 neighborhood_name text;
 pastor_name text;
 address_in text;
 profile_name text;
 incoming_code text;
 verified_reason text;
 previous_user uuid;
 incoming_user uuid;
 target_membership lab_cup.memberships;
 old_request lab_cup.church_requests;
 result jsonb;
 master_access boolean;
begin
 select coalesce(u.raw_app_meta_data->'labgame_orchestrator_admin'='true'::jsonb,false)
 into master_access from auth.users u where u.id=me and u.deleted_at is null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now());
 if not found then raise exception 'Entre na sua conta.'; end if;

 if p_action='church_home' then
  result:=lab_cup.church_before_registration(p_action,p_data);
  return result || jsonb_build_object('direct_registration',true,
    'pending_registration',exists(select 1 from lab_cup.church_requests r where r.applicant=me and r.church_id is null),
    'responsible',exists(select 1 from lab_cup.church_administrators a where a.administrator=me));
 elsif p_action='church_my_groups' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'church',c.name) order by g.name,g.id)
    from public.reading_group_members r join public.reading_groups g on g.id=r.group_id and g.archived_at is null
    left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified
    where r.user_id=me),'[]'::jsonb);
 elsif p_action in ('church_register','church_register_pending') then
  if p_data->'consent' is distinct from 'true'::jsonb then raise exception 'Confirme que você tem autorização para cadastrar e administrar esta igreja.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
  if exists(select 1 from lab_cup.memberships where user_id=me) then raise exception 'Você já tem vínculo com uma igreja. Fale com o suporte para alterar o responsável.'; end if;
  select * into old_request from lab_cup.church_requests where applicant=me for update;
  if p_action='church_register_pending' and (old_request.id is null or old_request.church_id is not null) then
   raise exception 'Nenhum cadastro de igreja pendente. Preencha o formulário.';
  end if;
  church_name:=btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_name else p_data->>'name' end,''));
  city_name:=btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_city else p_data->>'city' end,''));
  state_code:=upper(btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_state else p_data->>'state' end,'')));
  neighborhood_name:=btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_neighborhood else p_data->>'neighborhood' end,''));
  pastor_name:=btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_pastor else p_data->>'pastor' end,''));
  address_in:=btrim(coalesce(case when p_action='church_register_pending' then old_request.proposed_address else p_data->>'address' end,''));
  profile_name:=btrim(coalesce(case when p_action='church_register_pending' then old_request.label else p_data->>'label' end,''));
  if char_length(church_name) not between 2 and 100 or char_length(city_name) not between 2 and 80
     or char_length(neighborhood_name) not between 2 and 80 or char_length(pastor_name) not between 2 and 80
     or char_length(profile_name) not between 2 and 60 or char_length(address_in)>160
     or state_code !~ '^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$'
     or concat(church_name,city_name,neighborhood_name,pastor_name,profile_name,address_in) ~ '[@[:cntrl:]]'
  then raise exception 'Confira nome da igreja, cidade, UF, bairro, pastor responsável e seu nome de apresentação.'; end if;

  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church-identity:'||
   lab_cup.church_name_key(church_name)||':'||lab_cup.church_name_key(city_name)||':'||state_code||':'||lab_cup.church_name_key(neighborhood_name),0));
  if exists(select 1 from lab_cup.churches c where c.verified
      and lab_cup.church_name_key(c.name)=lab_cup.church_name_key(church_name)
      and lab_cup.church_name_key(c.city)=lab_cup.church_name_key(city_name)
      and c.state=state_code
      and lab_cup.church_name_key(c.neighborhood)=lab_cup.church_name_key(neighborhood_name)) then
   raise exception 'Já existe uma igreja com esse nome no mesmo bairro e cidade. Localize o cadastro ou fale com o suporte.';
  end if;
  -- verified is the existing visibility flag; this action does not certify the institution.
  insert into lab_cup.churches(name,city,state,neighborhood,pastor,address,verified)
   values(church_name,city_name,state_code,neighborhood_name,pastor_name,address_in,true) returning id into church_key;
  insert into lab_cup.memberships(user_id,church_id,role,label) values(me,church_key,'pastor',profile_name);
  insert into lab_cup.church_administrators(church_id,administrator) values(church_key,me);
  insert into lab_cup.church_administration_log(church_id,actor,administrator,reason)
   values(church_key,me,me,'Cadastro com declaração de autorização');
  delete from lab_cup.church_requests where applicant=me;
  return jsonb_build_object('id',church_key,'name',church_name);
 elsif p_action='church_admin_transfer' then
  if not master_access then raise exception 'Transferência restrita ao suporte LABGAME.'; end if;
  church_key:=(p_data->>'church')::uuid;
  incoming_code:=lower(btrim(coalesce(p_data->>'code','')));
  verified_reason:=btrim(coalesce(p_data->>'reason',''));
  if incoming_code !~ '^[a-f0-9]{8}-[a-f0-9]{3}$' or char_length(verified_reason) not between 3 and 300
     or verified_reason ~ '[[:cntrl:]]' or p_data->'verified' is distinct from 'true'::jsonb
  then raise exception 'Confirme a documentação e informe código e motivo.'; end if;
  perform 1 from lab_cup.churches where id=church_key and verified for update;
  if not found then raise exception 'Igreja indisponível.'; end if;
  select administrator into previous_user from lab_cup.church_administrators where church_id=church_key for update;
  if (select count(*) from lab_cup.memberships m where m.church_id=church_key and left(m.handle::text,12)=incoming_code)<>1
  then raise exception 'Código indisponível nesta igreja.'; end if;
  select m.* into target_membership from lab_cup.memberships m join auth.users u on u.id=m.user_id
   where m.church_id=church_key and left(m.handle::text,12)=incoming_code and m.available
     and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
   for update of m;
  if not found then raise exception 'O novo responsável precisa estar na igreja e aceitar receber uma função.'; end if;
  incoming_user:=target_membership.user_id;
  if previous_user=incoming_user then raise exception 'Este participante já é o responsável pelo cadastro.'; end if;
  update lab_cup.memberships m set role=case when exists(
   select 1 from lab_cup.teams t join public.reading_groups g on g.id=t.group_id
   where t.church_id=church_key and g.owner_id=previous_user and g.archived_at is null
  ) then 'leader' else 'member' end,available=false
   where m.church_id=church_key and m.user_id=previous_user and m.role='pastor';
  update lab_cup.memberships set role='pastor',available=false where user_id=incoming_user;
  insert into lab_cup.church_administrators(church_id,administrator) values(church_key,incoming_user)
   on conflict(church_id) do update set administrator=excluded.administrator,assigned_at=now();
  insert into lab_cup.church_administration_log(church_id,actor,previous_administrator,administrator,reason)
   values(church_key,me,previous_user,incoming_user,verified_reason);
  return '{"ok":true}'::jsonb;
 elsif p_action='church_leave' then
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
  if exists(select 1 from lab_cup.church_administrators where administrator=me) then
   raise exception 'O suporte precisa transferir a administração antes que você saia da igreja no app.';
  end if;
 end if;
 return lab_cup.church_before_registration(p_action,p_data);
end;
$$;
revoke all on function lab_cup.church(text,jsonb) from public,anon,authenticated;
