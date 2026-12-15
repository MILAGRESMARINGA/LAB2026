-- Community points start with membership. The global board keeps the existing personal history.
create or replace function lab_cup.board(p_scope text,p_period text,p_context uuid,p_start date)
returns table(entity_id uuid,label text,score numeric,place bigint,days bigint,members int,rate numeric)
language plpgsql volatile set search_path='' as $$
declare
 me uuid:=auth.uid(); player lab_cup.players; finish date:=lab_cup.ends(p_period,p_start);
begin
 if me is null or p_start is null or p_start>finish or lab_cup.start_day(p_period,p_start) is distinct from p_start then
  raise exception 'Temporada inválida.';
 end if;
 select * into player from lab_cup.players where user_id=me and active;
 if p_scope in ('church','church_teams','coord') and not exists(
  select 1 from lab_cup.memberships m where m.user_id=me and m.church_id=p_context)
 then raise exception 'Entre na igreja para ver esta classificação.'; end if;
 if p_scope='gc' and not exists(select 1 from public.reading_group_members r where r.group_id=p_context and r.user_id=me)
 then raise exception 'Escolha um GC do qual participa.'; end if;
 if p_scope in ('teams','churches','church_teams','coord') then
  return query
  with pool as materialized (
    select c.entity_id,case when p_scope='churches' then h.name else g.name end::text title,c.score,c.members,c.participation
    from lab_cup.collective(p_start,finish,case when p_scope='churches' then 'church' else 'gc' end) c
    left join lab_cup.churches h on p_scope='churches' and h.id=c.entity_id and h.verified
    left join public.reading_groups g on p_scope<>'churches' and g.id=c.entity_id and g.competition_opt_in
    left join lab_cup.teams t on t.group_id=g.id
    where c.members>=3 and case p_scope when 'churches' then h.id is not null
      when 'teams' then g.id is not null and (t.group_id is null or exists(select 1 from lab_cup.churches ch where ch.id=t.church_id and ch.verified))
      when 'church_teams' then t.church_id=p_context
      else t.church_id=p_context and t.coordinator_id is not null and
       (t.coordinator_id=me or exists(select 1 from lab_cup.teams own_team join public.reading_group_members mine on mine.group_id=own_team.group_id
        where own_team.coordinator_id=t.coordinator_id and own_team.church_id=p_context and mine.user_id=me)) end
  ), results as (
    select w.winner_entity, w.loser_entity from lab_cup.team_duel_wins w
    join pool a on a.entity_id=w.winner_entity
    join pool b on b.entity_id=w.loser_entity and a.score=b.score
    where w.scope=p_scope and w.period=p_period and w.start_day=p_start and w.context_id is not distinct from p_context
  ), balances as (
    select id,sum(delta) balance from (
      select winner_entity id,1 delta from results union all select loser_entity,-1 from results
    ) outcomes group by id
  )
  select p.entity_id,p.title,p.score,
    row_number() over(order by p.score desc nulls last,coalesce(b.balance,0) desc,
      p.participation desc nulls last,lower(p.title),p.entity_id),
    0::bigint,p.members,p.participation
  from pool p left join balances b on b.id=p.entity_id;
  return;
 end if;
 if p_scope not in ('world','country','state','city','church','gc') or p_scope is null then raise exception 'Classificação inválida.'; end if;
 return query
 with eligible as materialized (
  select p.user_id,p.alias,greatest(p_start,affiliation.joined_on) as scores_from
  from lab_cup.players p
  left join lateral (
   select (r.joined_at at time zone 'America/Sao_Paulo')::date as joined_on
   from public.reading_group_members r where p_scope='gc' and r.group_id=p_context and r.user_id=p.user_id
   union all
   select (m.joined_at at time zone 'America/Sao_Paulo')::date
   from lab_cup.memberships m where p_scope='church' and m.church_id=p_context and m.user_id=p.user_id
  ) affiliation on true
  where p.active and
   (p.joined_at at time zone 'America/Sao_Paulo')::date<=finish and case p_scope
    when 'world' then true
    when 'country' then p.country=player.country
    when 'state' then p.country=player.country and p.state=player.state and p.state<>''
    when 'city' then p.country=player.country and p.state=player.state and p.city=player.city and p.city<>'' and p.state<>''
    when 'church' then affiliation.joined_on<=finish
    when 'gc' then affiliation.joined_on<=finish
   end
 ), totals as materialized (
  select p.user_id,p.alias,coalesce(sum(d.points),0)::numeric pts,coalesce(sum(d.reading),0)::bigint n
  from eligible p left join lab_cup.daily(p_start,finish) d on p.user_id=d.user_id and d.day>=p.scores_from group by p.user_id,p.alias
 ), tied as (
  select w.winner,w.loser from lab_cup.duel_wins w join totals a on a.user_id=w.winner join totals b on b.user_id=w.loser
  where w.scope=p_scope and w.period=p_period and w.start_day=p_start and w.context_id is not distinct from p_context and a.pts=b.pts
 ), results as (
  select winner id,1 delta from tied union all select loser,-1 from tied
 )
 select a.user_id,a.alias,a.pts,row_number() over(order by a.pts desc,coalesce(w.balance,0) desc,
  a.n desc,lower(a.alias),a.user_id),a.n,0,null::numeric
 from totals a left join (select id,sum(delta) balance from results group by id) w on w.id=a.user_id;
end $$;

alter function lab_cup.dashboard(text,jsonb) rename to dashboard_before_group_followup;
revoke all on function lab_cup.dashboard_before_group_followup(text,jsonb) from public,anon,authenticated;

create function lab_cup.dashboard(p_action text,p_data jsonb) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare
 group_key uuid;
 today date:=lab_cup.today();
 month_start date:=lab_cup.start_day('month',today);
 page_no int:=greatest(0,least(10000,coalesce((p_data->>'page')::int,0)));
 group_members int;
 third_entry date;
 opens_on date;
 has_lineup boolean;
 league_on boolean;
 result jsonb;
begin
 if p_action is distinct from 'dashboard_group_readers' then
  return lab_cup.dashboard_before_group_followup(p_action,p_data);
 end if;
 group_key:=(p_data->>'group')::uuid;
 if auth.uid() is null or not exists(
  select 1 from lab_cup.managed_groups() as managed(id) where managed.id=group_key
 ) then raise exception 'Acesso restrito à liderança deste GC.'; end if;

 select g.competition_opt_in into league_on from public.reading_groups g
 where g.id=group_key and g.archived_at is null;
 select count(*) into group_members from public.reading_group_members m where m.group_id=group_key;
 select l.opens into opens_on from lab_cup.lineups l
 where l.kind='gc' and l.starts=month_start and l.entity=group_key;
 has_lineup:=found;
 if league_on and not has_lineup then
  select e.joined into third_entry from lab_cup.entrants('gc',today) e
  where e.entity=group_key order by e.joined,e.uid offset 2 limit 1;
  if third_entry is not null then opens_on:=greatest(month_start,third_entry); end if;
 end if;

 with roster as materialized (
  select m.user_id,p.alias,m.joined_at,
   greatest(today-6,(greatest(m.joined_at,p.joined_at) at time zone 'America/Sao_Paulo')::date) as examines_from,
   (greatest(m.joined_at,p.joined_at) at time zone 'America/Sao_Paulo')::date as enrolled
  from public.reading_group_members m join lab_cup.players p on p.user_id=m.user_id and p.active
  where m.group_id=group_key
 ), standings as materialized (
  select r.*,case when not league_on or opens_on is null then 'inactive'
   when r.enrolled<=opens_on and (not has_lineup or opens_on=today or exists (
    select 1 from lab_cup.slots s where s.kind='gc' and s.starts=month_start and s.entity=group_key and s.uid=r.user_id
   )) then 'current' else 'next' end as month_status
  from roster r
 ), bounds as (
  select count(*)::int as total,
    (count(*) filter(where month_status='current'))::int as competing,
    (count(*) filter(where month_status='next'))::int as next_month,
    least(page_no,greatest(0,((count(*)-1)/10)::int)) as page
  from standings
 ), visible as (
  select s.* from standings s order by lower(s.alias),s.user_id
  limit 10 offset (select page*10 from bounds)
 ), activity as materialized (
  select d.user_id,d.day,d.reading from lab_cup.daily(today-6,today) d
  where d.reading=1 and d.user_id in (select v.user_id from visible v)
 )
 select jsonb_build_object('members',group_members,'shared',b.total,'competing',b.competing,
    'next_month',b.next_month,'page',b.page,'readers',coalesce((
    select jsonb_agg(jsonb_build_object('name',v.alias,
     'joined',(v.joined_at at time zone 'America/Sao_Paulo')::date,
     'possible',greatest(0,today-v.examines_from+1),
     'done',(select count(*) from activity a where a.user_id=v.user_id and a.day>=v.examines_from),
     'month_status',v.month_status) order by lower(v.alias),v.user_id)
    from visible v),'[]'::jsonb))
 into result from bounds b;
 return result;
end $$;
revoke all on function lab_cup.dashboard(text,jsonb) from public,anon,authenticated;
