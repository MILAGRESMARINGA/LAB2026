begin;
-- Fail closed if the current permissions/routing code differs from the audited base.
do $invite_preflight$
declare expected record; current_body text;
begin
 for expected in select * from (values
  ('lab_cup.reading_community(text,jsonb)','114e84027020395f7ba7e525251d4dab'),
  ('lab_cup.church(text,jsonb)','ff18d2ae70a683c4c45f00d2336217a8'),
  ('public.join_reading_group(uuid)','ae6dd478a1992f1331a7c0b8b95b2515'),
  ('public.lab_reading_community(text,jsonb)','efb24f0a97ebb84bd32d2c5932f0f0cd'),
  ('public.lab_cup(text,jsonb)','3fdfd9b0619b0ab586524f1526a51d1e'),
  ('lab_cup.church_before_cnpj(text,jsonb)','2cb708f8bbbd3d0a38d3c73e526033fd'),
  ('lab_cup.discovery_action(text,jsonb)','354215cd0bbeebee68f6bf31a72248f4'),
  ('lab_cup.enforce_one_gc_membership()','d06121cb95dd6ad14dd4dae11c853c62')
 ) as v(signature,body_fingerprint) loop
  select pg_catalog.md5(p.prosrc) into current_body
  from pg_catalog.pg_proc p where p.oid=pg_catalog.to_regprocedure(expected.signature);
  if current_body is distinct from expected.body_fingerprint then
   raise exception 'Base auditada de convite diferente: %',expected.signature;
  end if;
 end loop;
end
$invite_preflight$;
-- Shared invitation RSVP uses the existing manual approval queue.
-- The enrollment trigger already rechecks church GC uniqueness during approval.
create function lab_cup.enqueue_shared_group_request(p_group uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare me uuid:=auth.uid(); request_state text;
begin
 if not lab_cup.group_reader_available(me) then raise exception 'Entre na sua conta.'; end if;
 perform 1 from public.reading_groups where id=p_group and archived_at is null for share;
 if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||me::text,0));

 if exists(select 1 from public.reading_group_members where group_id=p_group and user_id=me)
 then return 'member'; end if;
 if exists(select 1 from lab_cup.teams where group_id=p_group)
 and exists(select 1 from public.reading_group_members m join lab_cup.teams t using(group_id)
  where m.user_id=me and m.group_id<>p_group)
 then raise exception 'Você já participa de um grupo de igreja. Saia dele antes de entrar em outro.'; end if;

 -- Repeated clicks are idempotent and cannot override a refusal.
 select r.state into request_state from lab_cup.reading_group_requests r
 where r.group_id=p_group and r.user_id=me;
 if request_state in ('pending','declined') then return request_state; end if;
 if (select count(*) from lab_cup.reading_group_requests r where r.user_id=me and r.state='pending')>=20
 then raise exception 'Você já tem 20 pedidos em análise.'; end if;

 insert into lab_cup.reading_group_requests as r(group_id,user_id) values(p_group,me)
 on conflict(group_id,user_id) do update set state='pending',created_at=now() where r.state='accepted';
 return (select r.state from lab_cup.reading_group_requests r where r.group_id=p_group and r.user_id=me);
end $$;
revoke all on function lab_cup.enqueue_shared_group_request(uuid) from public,anon,authenticated;

create or replace function lab_cup.reading_community(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid;
 church_key uuid;
 reader_key uuid;
 invite_key uuid;
 term text;
 page_no int;
 period_start date;
 found_groups uuid[];
 response jsonb;
begin
 if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
    and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;

 if p_action in ('invite','accept','request_shared_invite','decline') then
  invite_key:=(p_data->>'token')::uuid;
  if p_action<>'invite' then
   perform pg_advisory_xact_lock(hashtextextended('lab_cup.invite-reply:'||me::text||':'||invite_key::text,0));
  end if;
  if exists(select 1 from lab_cup.reading_invite_declines d where d.token=invite_key and d.user_id=me) then
   return jsonb_build_object('dismissed',true);
  end if;
  response:=lab_cup.church('church_preview',p_data);
  select i.group_id into group_key from lab_cup.gc_links i where i.token=invite_key;
  if exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=me) then
   return response || jsonb_build_object('joined',true);
  end if;
  if p_action in ('accept','request_shared_invite') then
   term:=lab_cup.enqueue_shared_group_request(group_key);
   if term='member' then return response || jsonb_build_object('joined',true); end if;
   return response || jsonb_build_object('joined',false,'request_state',term);
  elsif p_action='decline' then
   insert into lab_cup.reading_invite_declines(token,user_id) values(invite_key,me) on conflict do nothing;
   return jsonb_build_object('dismissed',true);
  end if;
  select r.state into term from lab_cup.reading_group_requests r
   where r.group_id=group_key and r.user_id=me and r.state in ('pending','declined');
  if term is not null then return response || jsonb_build_object('joined',false,'request_state',term); end if;
  return response;
 end if;

 if p_action='mine' then
  return coalesce((select jsonb_agg(to_jsonb(g) order by g.church nulls last,lower(g.name),g.id) from (
   select g.id,g.name,c.name church,
    case when g.owner_id=me then 'Líder' when lab_cup.is_group_coleader(g.id,me) then 'Colíder'
    else 'Participante' end as role,
    (g.owner_id=me or lab_cup.is_group_coleader(g.id,me)) and
     exists(select 1 from lab_cup.group_access(g.id) a where a.owner_access) as can_invite
   from public.reading_groups g
   left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   where g.archived_at is null and (g.owner_id=me or exists(
    select 1 from public.reading_group_members m where m.group_id=g.id and m.user_id=me))
  ) g),'[]'::jsonb);
 end if;

 if p_action='search' then
  term:=lab_cup.church_name_key(btrim(p_data->>'name'));
  if term is null or char_length(term) not between 2 and 100 then raise exception 'Digite pelo menos duas letras.'; end if;
  page_no:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
  return coalesce((select jsonb_agg(to_jsonb(g) order by lower(g.name),g.id) from (
   select g.id,g.name,c.name church,c.city,c.state,
    case when m.user_id is not null then 'member' when r.state='accepted' then null else r.state end as status
   from public.reading_groups g
   left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   left join public.reading_group_members m on m.group_id=g.id and m.user_id=me
   left join lab_cup.reading_group_requests r on r.group_id=g.id and r.user_id=me
   where g.archived_at is null and (c.id is not null or (t.group_id is null and g.independent_open))
   and not exists (select from regexp_split_to_table(term,'[[:space:]]+') word
    where strpos(lab_cup.church_name_key(concat_ws(' ',g.name,c.name,c.city,c.state)),word)=0)
   order by lower(g.name),g.id limit 13 offset page_no*12
  ) g),'[]'::jsonb);
 end if;

 if p_action='board' then
  select t.church_id into church_key from public.reading_group_members m
  join lab_cup.teams t on t.group_id=m.group_id
  join public.reading_groups g on g.id=t.group_id and g.archived_at is null
  join lab_cup.churches c on c.id=t.church_id and c.verified where m.user_id=me limit 1;
  if church_key is null then
   select m.church_id into church_key from lab_cup.memberships m
   join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=me;
  end if;
  if church_key is null then return jsonb_build_object('church',null,'entries','[]'::jsonb,'total',0); end if;
  period_start:=lab_cup.start_day(case when p_data->>'period'='week' then 'week' else 'month' end);
  page_no:=greatest(0,least(1000,coalesce((p_data->>'page')::int,0)));
  select array_agg(g.id) into found_groups from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
  where t.church_id=church_key and g.archived_at is null;
  with totals as (
   select s.group_id,sum(s.points) points,sum(s.days) days
   from lab_cup.group_trail_scores(found_groups,period_start) s group by s.group_id
  ), standings as materialized (
   select g.name,coalesce(p.points,0) points,coalesce(p.days,0) days,
    exists(select 1 from public.reading_group_members m where m.group_id=g.id and m.user_id=me) mine,
    rank() over(order by coalesce(p.points,0) desc,coalesce(p.days,0) desc) place
   from public.reading_groups g left join totals p on p.group_id=g.id
   where g.id=any(found_groups)
  ), visible as (
   select * from standings order by place,lower(name),name limit 12 offset page_no*12
  )
  select jsonb_build_object('church',(select c.name from lab_cup.churches c where c.id=church_key),
   'total',(select count(*) from standings),'mine',(select to_jsonb(s) from standings s where s.mine limit 1),
   'entries',coalesce((select jsonb_agg(to_jsonb(v) order by v.place,lower(v.name),v.name) from visible v),'[]'::jsonb))
  into response;
  return response;
 end if;

 if p_action='my_points' then
  group_key:=(p_data->>'group')::uuid;
  if not exists(select 1 from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
   where m.group_id=group_key and m.user_id=me and g.archived_at is null) then
   raise exception 'Você não participa deste grupo.';
  end if;
  select to_jsonb(s) - 'user_id' - 'group_id' into response from
   lab_cup.group_trail_scores(array[group_key],lab_cup.start_day('month')) s where s.user_id=me;
  return coalesce(response,'{"points":0,"days":0}'::jsonb);
 end if;

 if p_action not in ('request','requests','review') or p_action is null then raise exception 'Ação indisponível.'; end if;
 group_key:=(p_data->>'group')::uuid;
 select t.church_id into church_key from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
 where g.id=group_key and g.archived_at is null for share of g;
 if not found then raise exception 'Este grupo está encerrado.'; end if;
 if p_action='request' then
  if not exists(select 1 from public.reading_groups g left join lab_cup.teams t on t.group_id=g.id
   left join lab_cup.churches c on c.id=t.church_id and c.verified
   where g.id=group_key and (c.id is not null or (t.group_id is null and g.independent_open))) then
    raise exception 'Este grupo só recebe novos leitores por convite.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||me::text,0));
  if exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=me) then
   return jsonb_build_object('state','member');
  end if;
  if church_key is not null and exists(select 1 from public.reading_group_members m
   join lab_cup.teams t on t.group_id=m.group_id where m.user_id=me) then
   raise exception 'Você já participa de um grupo de igreja. Para entrar em outro, saia do grupo atual.';
  end if;
  if (select count(*) from lab_cup.reading_group_requests r where r.user_id=me and r.state='pending')>=20 then
   raise exception 'Você já tem 20 pedidos em análise.';
  end if;
  insert into lab_cup.reading_group_requests(group_id,user_id) values(group_key,me)
   on conflict (group_id,user_id) do update set state='pending',created_at=now()
   where reading_group_requests.state='accepted';
  select r.state into term from lab_cup.reading_group_requests r where r.group_id=group_key and r.user_id=me;
  return jsonb_build_object('state',term);
 end if;

 if not exists(select 1 from lab_cup.group_access(group_key) a where a.owner_access)
 or not exists(select 1 from public.reading_groups g where g.id=group_key
   and (g.owner_id=me or lab_cup.is_group_coleader(g.id,me))) then
  raise exception 'Somente o líder e o colíder podem analisar pedidos.';
 end if;
 if p_action='requests' then
  return coalesce((select jsonb_agg(jsonb_build_object('reader',r.user_id,'name',r.name) order by r.created_at,r.user_id) from (
   select r.user_id,r.created_at,coalesce(nullif(p.alias,''),nullif(s.display_name,''),'Leitor LABGAME') as name
   from lab_cup.reading_group_requests r
   left join lab_cup.players p on p.user_id=r.user_id and p.active
   left join public.lab_game_stats s on s.user_id=r.user_id
   where r.group_id=group_key and r.state='pending'
   order by r.created_at,r.user_id limit 30
  ) r),'[]'::jsonb);
 end if;

 reader_key:=(p_data->>'reader')::uuid;
 if jsonb_typeof(p_data->'approve') is distinct from 'boolean' then raise exception 'Escolha aceitar ou recusar o pedido.'; end if;
 -- Match the lock order of invitation acceptance (membership, then request).
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.member-gc:'||reader_key::text,0));
 perform 1 from lab_cup.reading_group_requests r
 where r.group_id=group_key and r.user_id=reader_key and r.state='pending' for update;
 if not found then raise exception 'Este pedido já foi respondido.'; end if;
 if (p_data->>'approve')::boolean then
  if not exists(select 1 from auth.users u where u.id=reader_key and u.deleted_at is null
   and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
   raise exception 'Esta conta não está disponível.';
  end if;
  if not exists(select 1 from public.reading_group_members m where m.group_id=group_key and m.user_id=reader_key) then
   insert into public.reading_group_members(group_id,user_id,role) values(group_key,reader_key,'member')
   on conflict do nothing;
  end if;
 end if;
 update lab_cup.reading_group_requests set state=case when (p_data->>'approve')::boolean then 'accepted' else 'declined' end
 where group_id=group_key and user_id=reader_key;
 return jsonb_build_object('ok',true);
end
$$;

create or replace function lab_cup.church(p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; fields jsonb; m lab_cup.memberships;
begin
 if p_action in ('church_register','church_register_pending') then raise exception 'Abra Grupos e vincule a igreja pelo CNPJ.'; end if;
 if p_action='church_accept' then return lab_cup.reading_community('accept',p_data); end if;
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

-- Keep the legacy token RPC signature, but do not grant membership when it is called.
create or replace function public.join_reading_group(p_invite_token uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare group_key uuid; request_state text;
begin
 if not lab_cup.group_reader_available(auth.uid()) then raise exception 'Entre na sua conta.'; end if;
 select i.group_id into group_key from public.reading_group_invites i where i.invite_token=p_invite_token;
 perform 1 from public.reading_groups g where g.id=group_key and g.archived_at is null for share;
 if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;
 perform 1 from public.reading_group_invites i where i.invite_token=p_invite_token and i.group_id=group_key for share;
 if not found then raise exception 'Convite inválido, cancelado ou expirado.'; end if;

 request_state:=lab_cup.enqueue_shared_group_request(group_key);
 if request_state='declined' then raise exception 'Pedido recusado pela liderança do grupo.'; end if;
 return group_key;
end $$;
revoke all on function public.join_reading_group(uuid) from public,anon;
grant execute on function public.join_reading_group(uuid) to authenticated;


commit;
