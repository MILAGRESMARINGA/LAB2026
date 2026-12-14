alter function lab_cup.church(text,jsonb) rename to church_before_existing_group_link;
revoke all on function lab_cup.church_before_existing_group_link(text,jsonb) from public,anon,authenticated;

create function lab_cup.church(p_action text,p_data jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 me uuid:=auth.uid();
 group_key uuid;
 church_key uuid;
 membership_role text;
 request_key uuid;
 current_church uuid;
 result jsonb;
 why text:=btrim(coalesce(p_data->>'reason',''));
 search_term text:=lab_cup.church_name_key(p_data->>'name');
begin
 if p_action not in ('church_find','church_link','church_home','church_my_groups') then
  return lab_cup.church_before_existing_group_link(p_action,p_data);
 end if;
 if not exists(select 1 from auth.users u where u.id=me and u.deleted_at is null
     and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())) then
  raise exception 'Entre na sua conta.';
 end if;

 if p_action='church_home' then
  result:=lab_cup.church_before_existing_group_link(p_action,p_data);
  return result || jsonb_build_object('church_groups',coalesce((
   select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name) order by g.name,g.id)
   from lab_cup.memberships m join lab_cup.teams t on t.church_id=m.church_id
   join public.reading_groups g on g.id=t.group_id
   join lab_cup.churches c on c.id=m.church_id and c.verified
   where m.user_id=me and g.id in (select lab_cup.managed_groups())
  ),'[]'::jsonb));
 elsif p_action='church_find' then
  if search_term is null or char_length(search_term) not between 2 and 100 then
   raise exception 'Digite pelo menos duas letras.';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(hit)) from (
   select c.id,c.name,c.city,c.state,c.neighborhood,c.pastor
   from lab_cup.churches c
   cross join lateral (
    select string_agg(left(word,1),'' order by position) as initials
    from regexp_split_to_table(lab_cup.church_name_key(c.name),'[^[:alnum:]]+') with ordinality as names(word,position)
    where word not in ('','a','o','as','os','da','das','de','do','dos','e')
   ) acronym
   where c.verified and not exists (
    select 1 from regexp_split_to_table(search_term,'[[:space:]]+') as query(word)
    where strpos(lab_cup.church_name_key(concat_ws(' ',c.name,c.city,c.state,c.neighborhood,c.pastor)),word)=0
      and word is distinct from acronym.initials
   )
   order by c.name,c.city,c.neighborhood,c.id limit 30
  ) hit),'[]'::jsonb);
 elsif p_action='church_my_groups' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,
    'church',c.name,'can_manage',g.id in (select lab_cup.managed_groups())) order by g.name,g.id)
   from public.reading_groups g
   left join lab_cup.teams t on t.group_id=g.id left join lab_cup.churches c on c.id=t.church_id and c.verified
   where g.archived_at is null and (g.owner_id=me or exists (
    select 1 from public.reading_group_members r where r.group_id=g.id and r.user_id=me
   ))),'[]'::jsonb);
 end if;

 group_key:=(p_data->>'group')::uuid;
 if char_length(why) not between 3 and 300 or why ~ '[[:cntrl:]]' then
  raise exception 'Informe um motivo entre 3 e 300 caracteres.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('lab_cup.church:'||me::text,0));
 perform 1 from public.reading_groups g where g.id=group_key and g.owner_id=me and g.archived_at is null for update;
 if not found then raise exception 'Somente o responsável pode vincular este grupo.'; end if;
 select m.church_id,m.role into church_key,membership_role
 from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
 where m.user_id=me for share of m;
 if church_key is null then raise exception 'Entre na igreja no LABGAME antes de vincular seu grupo.'; end if;

 select t.church_id into current_church from lab_cup.teams t where t.group_id=group_key;
 if current_church=church_key then return '{"ok":true,"linked":true}'::jsonb; end if;
 if current_church is not null then raise exception 'Este grupo já pertence a outra igreja.'; end if;
 select r.id into request_key from lab_cup.team_requests r where r.group_id=group_key;
 if request_key is not null then return jsonb_build_object('ok',true,'linked',false,'request',request_key); end if;

 if membership_role='pastor' then
  insert into lab_cup.teams(group_id,church_id) values(group_key,church_key);
  insert into lab_cup.group_lifecycle_log(group_id,church_id,actor_id,action,reason)
   values(group_key,church_key,me,'link',why);
  return '{"ok":true,"linked":true}'::jsonb;
 end if;
 insert into lab_cup.team_requests(applicant,group_id,church_id) values(me,group_key,church_key)
 returning id into request_key;
 return jsonb_build_object('ok',true,'linked',false,'request',request_key);
end;
$$;
revoke all on function lab_cup.church(text,jsonb) from public,anon,authenticated;
