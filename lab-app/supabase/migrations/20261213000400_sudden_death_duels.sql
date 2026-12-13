-- Timed individual and collective tiebreakers. Reading XP is unaffected.
alter table lab_cup.matches
  add column host_entity uuid,
  add column guest_entity uuid,
  add column first_answerer uuid,
  add column fallback_winner uuid,
  add column result_reason text,
  add constraint cup_match_entities check (
    (host_entity is null and guest_entity is null)
    or (host_entity is not null and guest_entity is not null and host_entity <> guest_entity)
  );

-- Playing rounds created before this release can still finish within 30 seconds.
update lab_cup.matches
set expires_at=least(expires_at,clock_timestamp()+interval '30 seconds'),
    first_answerer=case when host_pick is not null then host when guest_pick is not null then guest end,
    fallback_winner=least(host,guest)
where status='playing';

drop index lab_cup.cup_pair;
create unique index cup_pair on lab_cup.matches
  (least(host,guest),greatest(host,guest),scope,period,start_day,context_id)
  nulls not distinct where host_entity is null;
create unique index cup_team_pair on lab_cup.matches
  (least(host_entity,guest_entity),greatest(host_entity,guest_entity),scope,period,start_day,context_id)
  nulls not distinct where host_entity is not null;
create index cup_due_rounds on lab_cup.matches (expires_at,id) where status='playing';

create table lab_cup.team_duel_wins (
  match_id uuid primary key references lab_cup.matches(id) on delete cascade,
  winner_entity uuid not null,
  loser_entity uuid not null,
  scope text not null,
  period text not null,
  start_day date not null,
  context_id uuid,
  check (winner_entity<>loser_entity)
);
alter table lab_cup.team_duel_wins enable row level security;
revoke all on lab_cup.team_duel_wins from public,anon,authenticated;
create index cup_team_duel_wins_season on lab_cup.team_duel_wins(scope,period,start_day,context_id);

create function lab_cup.duel_representatives(p_scope text,p_entity uuid)
returns table(user_id uuid,priority int)
language sql stable set search_path='' as $rep$
  select m.user_id,0 from lab_cup.memberships m
  join lab_cup.churches h on h.id=m.church_id and h.verified
  join lab_cup.players p on p.user_id=m.user_id and p.active
  where p_scope='churches' and h.id=p_entity and m.role='pastor'
  union all
  select m.user_id,case when g.owner_id=m.user_id then 0 when m.role='coordinator' then 1 else 2 end
  from public.reading_groups g
  join lab_cup.teams t on t.group_id=g.id
  join lab_cup.churches h on h.id=t.church_id and h.verified
  join lab_cup.memberships m on m.church_id=t.church_id
  join lab_cup.players p on p.user_id=m.user_id and p.active
  where p_scope in ('teams','church_teams','coord') and g.id=p_entity and g.competition_opt_in
    and (m.role='pastor' or (m.role='coordinator' and t.coordinator_id=m.user_id)
      or (m.role='leader' and g.owner_id=m.user_id))
$rep$;

create function lab_cup.duel_entity_label(p_scope text,p_entity uuid)
returns text language sql stable set search_path='' as $label$
  select case when p_scope='churches' then
    (select h.name from lab_cup.churches h where h.id=p_entity)
  else (select g.name from public.reading_groups g where g.id=p_entity) end
$label$;

create function lab_cup.finish_duel(m lab_cup.matches,victor uuid,reason text)
returns lab_cup.matches language plpgsql set search_path='' as $finish$
declare loser uuid:=case when victor=m.host then m.guest else m.host end;
begin
  m.question:=null;
  if not exists(select 1 from lab_cup.players where user_id=m.host and active)
     or not exists(select 1 from lab_cup.players where user_id=m.guest and active)
     or (m.host_entity is not null and (
       not exists(select 1 from lab_cup.duel_representatives(m.scope,m.host_entity) r where r.user_id=m.host)
       or not exists(select 1 from lab_cup.duel_representatives(m.scope,m.guest_entity) r where r.user_id=m.guest))) then
    m.status:='void';
    return m;
  end if;
  m.status:='done';
  m.winner:=victor;
  m.result_reason:=reason;
  if m.host_entity is null then
    insert into lab_cup.duel_wins(winner,loser,scope,period,start_day,context_id)
      values(victor,loser,m.scope,m.period,m.start_day,m.context_id) on conflict do nothing;
  else
    insert into lab_cup.team_duel_wins(match_id,winner_entity,loser_entity,scope,period,start_day,context_id)
      values(m.id,case when victor=m.host then m.host_entity else m.guest_entity end,
        case when victor=m.host then m.guest_entity else m.host_entity end,
        m.scope,m.period,m.start_day,m.context_id)
      on conflict do nothing;
  end if;
  return m;
end $finish$;

create function lab_cup.expire_duel(m lab_cup.matches)
returns lab_cup.matches language plpgsql set search_path='' as $expire$
begin
  if m.host_pick is not null then
    return lab_cup.finish_duel(m,m.host,'timeout');
  elsif m.guest_pick is not null then
    return lab_cup.finish_duel(m,m.guest,'timeout');
  end if;
  return lab_cup.finish_duel(m,coalesce(m.fallback_winner,least(m.host,m.guest)),'standing');
end $expire$;

-- Reconcile due rounds even if both contestants leave the game screen.
create function lab_cup.settle_due_duels(who uuid,sc text,per text,ctx uuid,dt date)
returns void language plpgsql set search_path='' as $settle$
declare m lab_cup.matches%rowtype;
begin
  for m in
    select g.* from lab_cup.matches g
    where g.status='playing' and g.expires_at<=clock_timestamp()
      and (case when who is not null then who in (g.host,g.guest)
        else g.scope=sc and g.period=per and g.start_day=dt and g.context_id is not distinct from ctx end)
    order by g.expires_at,g.id limit 64 for update skip locked
  loop
    m:=lab_cup.expire_duel(m);
    update lab_cup.matches g set status=m.status,winner=m.winner,result_reason=m.result_reason,question=null
      where g.id=m.id;
  end loop;
end $settle$;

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
  select p.user_id,p.alias from lab_cup.players p where p.active and
   (p.joined_at at time zone 'America/Sao_Paulo')::date<=finish and case p_scope
    when 'world' then true
    when 'country' then p.country=player.country
    when 'state' then p.country=player.country and p.state=player.state and p.state<>''
    when 'city' then p.country=player.country and p.state=player.state and p.city=player.city and p.city<>'' and p.state<>''
    when 'church' then exists(select 1 from lab_cup.memberships m where m.church_id=p_context and m.user_id=p.user_id)
    when 'gc' then exists(select 1 from public.reading_group_members r where r.group_id=p_context and r.user_id=p.user_id)
   end
 ), totals as materialized (
  select p.user_id,p.alias,coalesce(sum(d.points),0)::numeric pts,coalesce(sum(d.reading),0)::bigint n
  from eligible p left join lab_cup.daily(p_start,finish) d on p.user_id=d.user_id group by p.user_id,p.alias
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

create or replace function lab_cup.duels(p_action text,p_data jsonb) returns jsonb
language plpgsql volatile set search_path='' as $$
declare
 me uuid:=auth.uid(); dt date:=(now() at time zone 'America/Sao_Paulo')::date;
 q lab_cup.quiz_sessions%rowtype; m lab_cup.matches%rowtype;
 page_no int:=greatest(0,least(9999,coalesce((p_data->>'page')::int,0)));
 other uuid; mine boolean; picked int; right_pick int; games jsonb; public_status text;
 target_id uuid; source_id uuid; collective boolean; fallback uuid; victor uuid; reason text;
 from_label text; to_label text;
begin
 if me is null or not exists(select 1 from lab_cup.players where user_id=me and active) then
  raise exception 'Ative sua participação nos campeonatos para jogar.';
 end if;
 if p_action='duel_home' then
  perform lab_cup.settle_due_duels(me,null,null,null,null);
  select coalesce(jsonb_agg(t.item),'[]'::jsonb) into games from (
   select jsonb_build_object('id',g.id,'name',coalesce(lab_cup.duel_entity_label(g.scope,case when g.host=me then g.guest_entity else g.host_entity end),
      p.alias,'Participante'),
    'status',case when p.user_id is null then 'void' when g.status in ('offered','playing') and g.expires_at<=now() then 'expired' else g.status end,
    'mine',g.host=me,'live',g.live,'scope',g.scope,'period',g.period,'won',g.winner=me,'reason',g.result_reason) item
   from lab_cup.matches g left join lab_cup.players p on p.user_id=case when g.host=me then g.guest else g.host end and p.active
   where me in (g.host,g.guest) order by (g.status in ('offered','playing') and g.expires_at>now()) desc,g.created_at desc,g.id
   limit 4 offset page_no*4
  ) t;
  return jsonb_build_object('games',games,'total',(select count(*) from lab_cup.matches g where me in(g.host,g.guest)),
   'pending',(select count(*) from lab_cup.matches g where g.guest=me and g.status='offered' and g.expires_at>now()),
   'quizDone',exists(select 1 from lab_cup.quiz_results where user_id=me and day=dt),
   'correct',(select correct from lab_cup.quiz_results where user_id=me and day=dt));
 end if;
 if p_action in ('duel_mark','duel_answer') then
  picked:=(p_data->>'pick')::int;
  if picked is null or picked not between 0 and 3 then raise exception 'Escolha uma das quatro opções.'; end if;
 end if;
 if p_action in ('duel_quiz','duel_mark') then
  if not exists(select 1 from lab_cup.daily(dt,dt) d where d.user_id=me and d.reading=1) then
   raise exception 'Conclua a leitura de hoje para liberar as cinco perguntas.';
  end if;
  insert into lab_cup.quiz_sessions(user_id,day) values(me,dt) on conflict do nothing;
  select * into strict q from lab_cup.quiz_sessions where user_id=me and day=dt for update;
  if p_action='duel_mark' then
   if q.question is null or (q.question->>'key') is distinct from (p_data->>'key') then raise exception 'Pergunta já respondida ou expirada.'; end if;
   right_pick:=(q.question->>'answer')::int;
   q.correct:=q.correct+(picked=right_pick)::int;
   q.used:=array_append(q.used,q.question->>'ref');
   q.review:=jsonb_build_object('right',picked=right_pick,'ref',q.question->>'ref','answer',q.question->'options'->>right_pick,'why',q.question->>'why');
   q.round_no:=q.round_no+1;
   q.question:=null;
   if q.round_no=6 then
    insert into lab_cup.quiz_results(user_id,day,correct) values(me,dt,q.correct);
   end if;
  elsif q.question is null and q.round_no<=5 then
   q.question:=lab_cup.make_question(me,null,q.used);
  end if;
  update lab_cup.quiz_sessions set question=q.question,review=q.review,round_no=q.round_no,correct=q.correct,used=q.used where user_id=me and day=dt;
  return jsonb_build_object('status','quiz','round',q.round_no,'correct',q.correct,'review',q.review,'question',q.question-'answer'-'why');
 end if;
 if p_action='duel_offer' then
  m.host:=me;
  m.scope:=p_data->>'scope';
  m.period:=p_data->>'period';
  m.context_id:=(p_data->>'context')::uuid;
  m.start_day:=(p_data->>'start')::date;
  collective:=m.scope in ('teams','churches','church_teams','coord');
  if m.scope is null or m.scope not in ('world','country','state','city','church','gc','teams','churches','church_teams','coord')
    or (m.scope in ('church','gc','church_teams','coord'))<>(m.context_id is not null)
    or m.period is null or m.period not in ('day','week','month','quarter','year','all')
    or m.start_day is distinct from lab_cup.start_day(m.period) then
   raise exception 'Disputa inválida.';
  end if;
  if collective then
   m.host_entity:=(p_data->>'source')::uuid;
   m.guest_entity:=(p_data->>'opponent')::uuid;
   if m.host_entity is null or m.guest_entity is null or m.host_entity=m.guest_entity
    or not exists(select 1 from lab_cup.duel_representatives(m.scope,m.host_entity) r where r.user_id=me) then
    raise exception 'Apenas um responsável aprovado pode representar o grupo ou a igreja.';
   end if;
   select r.user_id into m.guest from lab_cup.duel_representatives(m.scope,m.guest_entity) r
    where r.user_id<>me
    order by exists(select 1 from lab_cup.read_ids(me) x
      join lab_cup.read_ids(r.user_id) y on y.chapter=x.chapter) desc,r.priority,r.user_id limit 1;
  else
   m.guest:=(select user_id from lab_cup.players where public_id=(p_data->>'opponent')::uuid and active);
  end if;
  if m.guest is null or m.guest=me then raise exception 'Disputa indisponível.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text,42));
  if (select count(*) from lab_cup.matches g where g.host=me and g.created_at>now()-interval '24 hours')>=10 then
   raise exception 'Limite diário de dez convites atingido.';
  end if;
  source_id:=coalesce(m.host_entity,m.host); target_id:=coalesce(m.guest_entity,m.guest);
  select lab_cup.duel_fallback(source_id,target_id,m.scope,m.period,m.context_id,m.start_day)
   into fallback;
  if fallback is null then raise exception 'O duelo exige pontuações iguais com disputa pelo pódio.'; end if;
  insert into lab_cup.matches(host,guest,scope,period,start_day,context_id,host_entity,guest_entity,live,fallback_winner)
   values(me,m.guest,m.scope,m.period,m.start_day,m.context_id,m.host_entity,m.guest_entity,true,
     case when fallback=source_id then m.host else m.guest end)
   on conflict do nothing returning * into m;
  if not found then raise exception 'Já existe uma disputa entre vocês nesta classificação.'; end if;
 elsif p_action in ('duel_show','duel_accept','duel_decline','duel_answer') then
  select * into m from lab_cup.matches where id=(p_data->>'id')::uuid and me in(host,guest) for update;
  if not found then raise exception 'Duelo indisponível.'; end if;
 else raise exception 'Operação de duelo inválida.';
 end if;

 mine:=m.host=me;
 other:=case when mine then m.guest else m.host end;
 from_label:=lab_cup.duel_entity_label(m.scope,m.host_entity);
 to_label:=lab_cup.duel_entity_label(m.scope,m.guest_entity);

 if m.status in ('offered','playing') and (
   not exists(select 1 from lab_cup.players where user_id=other and active) or
   (m.host_entity is not null and (
     not exists(select 1 from lab_cup.duel_representatives(m.scope,m.host_entity) r where r.user_id=m.host)
     or not exists(select 1 from lab_cup.duel_representatives(m.scope,m.guest_entity) r where r.user_id=m.guest)
   ))) then
  m.status:='void';
  m.question:=null;
 elsif m.status='offered' and m.expires_at<=clock_timestamp() then
  m.status:='expired';
 elsif m.status='playing' and m.expires_at<=clock_timestamp() then
  m:=lab_cup.expire_duel(m);
 elsif p_action='duel_accept' then
  if mine or m.status<>'offered' then raise exception 'Convite indisponível.'; end if;
  source_id:=coalesce(m.host_entity,m.host);
  target_id:=coalesce(m.guest_entity,m.guest);
  fallback:=lab_cup.duel_fallback(source_id,target_id,m.scope,m.period,m.context_id,m.start_day);
  if fallback is null then m.status:='void';
  else
   m.status:='playing';
   m.fallback_winner:=case when fallback=source_id then m.host else m.guest end;
   m.question:=lab_cup.make_question(me,other,m.used);
   m.expires_at:=clock_timestamp()+interval '30 seconds';
  end if;
 elsif p_action='duel_decline' then
  if m.status='offered' and mine then m.status:='declined';
  elsif (m.status='offered' and not mine) or m.status='playing' then
   m:=lab_cup.finish_duel(m,other,'forfeit');
  else raise exception 'Convite indisponível.';
  end if;
 elsif p_action='duel_answer' then
  if m.status<>'playing' or m.question is null or (m.question->>'key') is distinct from (p_data->>'key')
    or (mine and m.host_pick is not null) or (not mine and m.guest_pick is not null) then
   raise exception 'Esta rodada já recebeu sua resposta ou foi encerrada.';
  end if;
  if mine then m.host_pick:=picked; else m.guest_pick:=picked; end if;
  m.first_answerer:=coalesce(m.first_answerer,me);
  -- An incorrect answer is held until the opponent responds or runs out of time.
  if m.host_pick is not null and m.guest_pick is not null then
   right_pick:=(m.question->>'answer')::int;
   m.review:=jsonb_build_object('hostRight',m.host_pick=right_pick,'guestRight',m.guest_pick=right_pick,
    'ref',m.question->>'ref','answer',m.question->'options'->>right_pick,'why',m.question->>'why');
   m.used:=array_append(m.used,m.question->>'ref');
   if m.host_pick<>right_pick or m.guest_pick<>right_pick then
    if m.host_pick=right_pick then victor:=m.host; reason:='incorrect';
    elsif m.guest_pick=right_pick then victor:=m.guest; reason:='incorrect';
    else
     victor:=case when m.first_answerer=m.host then m.guest else m.host end;
     reason:='first_error';
    end if;
    m:=lab_cup.finish_duel(m,victor,reason);
   else
    begin
     m.question:=lab_cup.make_question(me,other,m.used);
     m.round_no:=m.round_no+1;
     m.expires_at:=clock_timestamp()+interval '30 seconds';
    exception when raise_exception then
     m:=lab_cup.finish_duel(m,coalesce(m.fallback_winner,least(m.host,m.guest)),'standing');
    end;
   end if;
   m.host_pick:=null;
   m.guest_pick:=null;
   m.first_answerer:=null;
  end if;
 end if;

 if p_action<>'duel_offer' then
  update lab_cup.matches set status=m.status,round_no=m.round_no,question=m.question,review=m.review,used=m.used,
   host_pick=m.host_pick,guest_pick=m.guest_pick,expires_at=m.expires_at,winner=m.winner,
   first_answerer=m.first_answerer,fallback_winner=m.fallback_winner,result_reason=m.result_reason where id=m.id;
 end if;
 public_status:=case when m.status='playing' and (case when mine then m.host_pick else m.guest_pick end) is not null then 'waiting' else m.status end;
 return jsonb_build_object('id',m.id,'status',public_status,'mine',mine,
  'name',coalesce(case when mine then to_label else from_label end,(select alias from lab_cup.players where user_id=other),'Participante'),
  'representing',case when mine then from_label else to_label end,
  'won',m.winner=me,'live',m.live,'expires',m.expires_at,'serverNow',clock_timestamp(),
  'scope',m.scope,'period',m.period,'reason',m.result_reason,
  'round',m.round_no,'review',m.review,'question',case when public_status='playing' then m.question-'answer'-'why' end);
end $$;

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
   'opponent',case when source.entity_id is not null then
     case when collective then s.entity_id else p.public_id end end,
   'source',case when collective then source.entity_id end) item
  from standings s cross join bounds t left join lab_cup.players p on p.user_id=s.entity_id
  left join lateral (
    select m.entity_id from standings m
    where m.represents and not s.represents and m.score=s.score and s.score>0
      and least(m.place,s.place)<=3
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

create or replace function lab_cup.live_season(p_series text,p_context uuid,p_date date)
returns table(id uuid,standing bigint,score numeric)
language plpgsql set search_path='' as $$
begin
 if p_series='cup' then
  -- Use the verified championship standings, including duel results.
  return query with eligible as (
   select b.entity_id,b.place,b.score from lab_cup.board('churches','quarter',null,p_date) b
    join lab_cup.cup_entries e on e.church_id=b.entity_id and e.starts=p_date
    where b.score>0
  ) select e.entity_id,row_number() over(order by e.place),e.score::numeric from eligible e
    where (select count(*) from eligible)>1;
 else
  return query select b.entity_id,b.place::bigint,b.score::numeric
    from lab_cup.board('church_teams','month',p_context,p_date) b where b.score>0;
 end if;
end;
$$;

-- The displayed standing stays unique even before a challenge has a result.
create function lab_cup.duel_fallback(a uuid,b uuid,sc text,per text,ctx uuid,dt date)
returns uuid language sql volatile set search_path='' as $fallback$
  with eligible as materialized (
    select x.entity_id,x.place,x.score from lab_cup.board(sc,per,ctx,dt) x
    where x.entity_id in (a,b) and x.score>0
  )
  select x.entity_id from eligible x
  where (select count(*)=2 and min(score)=max(score) and min(place)<=3 from eligible)
  order by x.place limit 1
$fallback$;

revoke all on function lab_cup.duel_representatives(text,uuid),
  lab_cup.duel_entity_label(text,uuid),lab_cup.finish_duel(lab_cup.matches,uuid,text),
  lab_cup.expire_duel(lab_cup.matches),lab_cup.settle_due_duels(uuid,text,text,uuid,date),
  lab_cup.duel_fallback(uuid,uuid,text,text,uuid,date) from public,anon,authenticated;
