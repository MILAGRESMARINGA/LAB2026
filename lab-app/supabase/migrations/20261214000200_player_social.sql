-- Private reader-profile permissions, accepted conversations and persistent blocks.
create table lab_cup.social_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_activity boolean not null default false,
  show_community boolean not null default false,
  allow_chat boolean not null default false
);
create table lab_cup.reader_conversations (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','declined','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(sender_id<>recipient_id)
);
create unique index reader_conversations_pair on lab_cup.reader_conversations(
  least(sender_id,recipient_id),greatest(sender_id,recipient_id)
);
create index reader_conversations_sender on lab_cup.reader_conversations(sender_id,updated_at desc);
create index reader_conversations_recipient on lab_cup.reader_conversations(recipient_id,updated_at desc);
create table lab_cup.reader_blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  primary key(user_id,target_id),
  check(user_id<>target_id)
);
create table lab_cup.reader_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references lab_cup.reader_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  unique(sender_id,request_id)
);
create index reader_messages_conversation on lab_cup.reader_messages(conversation_id,created_at desc,id desc);
create index reader_messages_sender on lab_cup.reader_messages(sender_id,created_at desc);

alter table lab_cup.social_preferences enable row level security;
alter table lab_cup.reader_conversations enable row level security;
alter table lab_cup.reader_blocks enable row level security;
alter table lab_cup.reader_messages enable row level security;
revoke all on lab_cup.social_preferences,lab_cup.reader_conversations,lab_cup.reader_blocks,lab_cup.reader_messages
  from public,anon,authenticated;

create function lab_cup.social_active(who uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(
    select from lab_cup.players p join auth.users u on u.id=p.user_id
    where p.user_id=who and p.active and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
  )
$$;
revoke all on function lab_cup.social_active(uuid) from public,anon,authenticated;

create function lab_cup.reader_public_profile(who uuid) returns jsonb
language sql stable set search_path='' as $$
  with player as (
    select p.user_id,p.alias,coalesce(s.show_activity,false) show_activity,
      coalesce(s.show_community,false) show_community
    from lab_cup.players p left join lab_cup.social_preferences s using(user_id)
    where p.user_id=who and p.active
  ),
  reading_days as (
    select r.started_on+offsets.day_offset as day from public.lab_game_runs r
    cross join lateral generate_series(0,r.completed_days-1) as offsets(day_offset)
    where r.user_id=who and exists(select from player where show_activity)
    union
    select (s.completed_at at time zone 'America/Sao_Paulo')::date
    from public.lab_v2_stages s join public.lab_v2_runs r on r.id=s.run_id
    where r.user_id=who and s.completed_at is not null and exists(select from player where show_activity)
  ),
  consecutive as (
    select count(*) count_days,max(day) last_day from (
      select day,day-(row_number() over(order by day))::integer series from reading_days
    ) ordered_days group by series
  )
  select jsonb_build_object('alias',p.alias) ||
    case when p.show_activity then jsonb_build_object(
      'best',greatest(
        coalesce((select max(count_days) from consecutive),0),
        coalesce((select best_days from public.lab_game_stats where user_id=who),0)
      ),
      'streak',coalesce((select count_days from consecutive where last_day between lab_cup.today()-1 and lab_cup.today() order by last_day desc limit 1),0),
      'prizes',(select count(*) from lab_cup.prizes where owner_id=who and opened),
      'studies',(select count(distinct s.study_key) from public.lab_v2_study_rewards s join public.lab_v2_runs r on r.id=s.run_id where r.user_id=who),
      'videos',(select count(*) from (
        select v.video_key from public.lab_v2_video_rewards v join public.lab_v2_runs r on r.id=v.run_id where r.user_id=who
        union
        select v.video_key from public.lab_game_video_rewards v where v.user_id=who
      ) credited),
      'week',(select jsonb_agg(jsonb_build_object('day',w.d,'complete',d.day is not null) order by w.d)
        from (select lab_cup.start_day('week')+n d from generate_series(0,6) n) w left join reading_days d on d.day=w.d)
    ) else '{}'::jsonb end ||
    case when p.show_community then jsonb_strip_nulls(jsonb_build_object(
      'church',(select c.name from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=who),
      'role',(select m.role from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified where m.user_id=who),
      'group',(select g.name from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
        where m.user_id=who and g.archived_at is null order by m.joined_at desc,g.id limit 1),
      'pastor',(select lp.alias from lab_cup.memberships m join lab_cup.churches c on c.id=m.church_id and c.verified
        join lab_cup.memberships l on l.church_id=c.id and l.role='pastor'
        join lab_cup.players lp on lp.user_id=l.user_id and lp.active
        join lab_cup.social_preferences ls on ls.user_id=l.user_id and ls.show_community
        where m.user_id=who and lab_cup.social_active(l.user_id) order by l.joined_at,l.user_id limit 1),
      'leader',(select lp.alias from public.reading_group_members m join public.reading_groups g on g.id=m.group_id
        join lab_cup.players lp on lp.user_id=g.owner_id and lp.active
        join lab_cup.social_preferences ls on ls.user_id=g.owner_id and ls.show_community
        where m.user_id=who and g.archived_at is null and lab_cup.social_active(g.owner_id) order by m.joined_at desc,g.id limit 1)
    )) else '{}'::jsonb end
  from player p;
$$;
revoke all on function lab_cup.reader_public_profile(uuid) from public,anon,authenticated;

create function public.lab_reader_social(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  me uuid:=auth.uid();
  public_player uuid:=(p_data->>'player')::uuid;
  pair_id uuid:=(p_data->>'id')::uuid;
  request_id_in uuid:=(p_data->>'request_id')::uuid;
  action_body text:=btrim(p_data->>'body');
  want_chat boolean;
  other uuid;
  prefs lab_cup.social_preferences;
  pair lab_cup.reader_conversations;
  sent lab_cup.reader_messages;
  is_blocked boolean;
begin
  if not lab_cup.social_active(me) then
    raise exception 'Participe do ranking para usar os perfis de leitores.';
  end if;

  if p_action in ('settings','save_settings','send','invite','accept') then
    -- Preference changes and delivery are serialized against each other for the caller.
    perform pg_advisory_xact_lock(hashtextextended('reader-social:'||me::text,0));
  end if;

  if p_action='save_settings' then
    want_chat:=p_data->'allow_chat'='true'::jsonb;
    if want_chat and p_data->'adult_confirmed' is distinct from 'true'::jsonb then
      raise exception 'Confirme que você tem 18 anos ou mais.';
    end if;
    insert into lab_cup.social_preferences(user_id,show_activity,show_community,allow_chat)
    values(me,coalesce(p_data->'show_activity'='true'::jsonb,false),
      coalesce(p_data->'show_community'='true'::jsonb,false),coalesce(want_chat,false))
    on conflict(user_id) do update set show_activity=excluded.show_activity,
      show_community=excluded.show_community,allow_chat=excluded.allow_chat;
    if not coalesce(want_chat,false) then
      update lab_cup.reader_conversations set status='closed',updated_at=now()
      where (sender_id=me or recipient_id=me) and status in ('pending','accepted');
    end if;
  end if;

  if p_action in ('settings','save_settings') then
    select * into prefs from lab_cup.social_preferences where user_id=me;
    return jsonb_build_object('show_activity',coalesce(prefs.show_activity,false),'show_community',coalesce(prefs.show_community,false),
      'allow_chat',coalesce(prefs.allow_chat,false));
  end if;

  if p_action='inbox' then
    return jsonb_build_object(
      'conversations',coalesce((select jsonb_agg(v.summary order by v.updated_at desc,v.id) from (
        select c.updated_at,c.id,jsonb_build_object('id',c.id,'alias',p.alias,'player',p.public_id,
          'status',c.status,'incoming',c.recipient_id=me) summary
        from lab_cup.reader_conversations c join lab_cup.players p on p.user_id=case when c.sender_id=me then c.recipient_id else c.sender_id end
        where (c.sender_id=me or c.recipient_id=me) and c.status in ('pending','accepted')
          and lab_cup.social_active(p.user_id)
          and exists(select from lab_cup.social_preferences s where s.user_id=p.user_id and s.allow_chat)
          and exists(select from lab_cup.social_preferences s where s.user_id=me and s.allow_chat)
        order by c.updated_at desc,c.id limit 50
      ) v),'[]'::jsonb),
      'blocked',coalesce((select jsonb_agg(v.summary order by v.alias) from (
        select p.alias,jsonb_build_object('alias',p.alias,'player',p.public_id) summary
        from lab_cup.reader_blocks b join lab_cup.players p on p.user_id=b.target_id
        where b.user_id=me order by p.alias limit 100
      ) v),'[]'::jsonb));
  end if;

  if p_action in ('profile','invite','block','unblock') then
    select user_id into other from lab_cup.players where public_id=public_player;
    if other is null or (p_action not in ('unblock','block') and not lab_cup.social_active(other)) then
      raise exception 'Perfil indisponível.';
    end if;
    if other=me and p_action<>'profile' then raise exception 'Esta ação requer outro leitor.'; end if;
    if other<>me and p_action in ('invite','block','unblock') then
      perform pg_advisory_xact_lock(hashtextextended('reader-social-pair:'||least(me,other)::text||':'||greatest(me,other)::text,0));
    end if;
  else
    select * into pair from lab_cup.reader_conversations
      where id=pair_id and (sender_id=me or recipient_id=me);
    if not found then raise exception 'Conversa indisponível.'; end if;
    other:=case when pair.sender_id=me then pair.recipient_id else pair.sender_id end;
    if p_action in ('accept','decline','close','send') then
      perform pg_advisory_xact_lock(hashtextextended('reader-social-pair:'||least(me,other)::text||':'||greatest(me,other)::text,0));
      select * into pair from lab_cup.reader_conversations where id=pair_id for update;
    end if;
  end if;

  if p_action='block' then
    insert into lab_cup.reader_blocks values(me,other) on conflict do nothing;
    update lab_cup.reader_conversations set status='closed',updated_at=now()
    where least(sender_id,recipient_id)=least(me,other) and greatest(sender_id,recipient_id)=greatest(me,other)
      and status in ('pending','accepted');
    return jsonb_build_object('ok',true);
  elsif p_action='unblock' then
    delete from lab_cup.reader_blocks where user_id=me and target_id=other;
    return jsonb_build_object('ok',true);
  end if;

  select exists(select from lab_cup.reader_blocks
    where (user_id=me and target_id=other) or (user_id=other and target_id=me)) into is_blocked;
  select count(*)=2 into want_chat from lab_cup.social_preferences
    where user_id in (me,other) and allow_chat;
  want_chat:=coalesce(want_chat,false) and not is_blocked and lab_cup.social_active(other);

  if p_action='profile' then
    select * into pair from lab_cup.reader_conversations
    where least(sender_id,recipient_id)=least(me,other) and greatest(sender_id,recipient_id)=greatest(me,other);
    return case when is_blocked then jsonb_build_object('alias',(select alias from lab_cup.players where user_id=other))
      else lab_cup.reader_public_profile(other) end ||
      jsonb_build_object('self',me=other,'can_invite',want_chat and pair.id is null,
        'can_block',me<>other and not exists(select from lab_cup.reader_blocks where user_id=me and target_id=other),
        'conversation',case when want_chat and pair.status in ('pending','accepted') then
          jsonb_build_object('id',pair.id,'status',pair.status,'incoming',pair.recipient_id=me) end);
  elsif p_action='invite' then
    if not want_chat then raise exception 'Convite indisponível para este leitor.'; end if;
    if (select count(*) from lab_cup.reader_conversations where sender_id=me and created_at>=now()-interval '1 day')>=10
       or (select count(*) from lab_cup.reader_conversations where recipient_id=other and status='pending')>=30 then
      raise exception 'Limite de convites atingido. Tente mais tarde.';
    end if;
    insert into lab_cup.reader_conversations(sender_id,recipient_id) values(me,other)
    on conflict do nothing;
    return jsonb_build_object('ok',true);
  elsif p_action='accept' then
    if pair.recipient_id<>me or pair.status<>'pending' or not want_chat then
      raise exception 'Convite indisponível.';
    end if;
    update lab_cup.reader_conversations set status='accepted',updated_at=now() where id=pair.id;
    return jsonb_build_object('ok',true);
  elsif p_action='decline' then
    if pair.recipient_id<>me or pair.status<>'pending' then raise exception 'Convite indisponível.'; end if;
    update lab_cup.reader_conversations set status='declined',updated_at=now() where id=pair.id;
    return jsonb_build_object('ok',true);
  elsif p_action='close' then
    update lab_cup.reader_conversations set status='closed',updated_at=now() where id=pair.id;
    return jsonb_build_object('ok',true);
  end if;

  if not want_chat or pair.status<>'accepted' then raise exception 'Conversa indisponível.'; end if;
  if p_action='thread' then
    return jsonb_build_object('messages',coalesce((select jsonb_agg(v.message order by v.created_at,v.id) from (
      select m.id,m.created_at,jsonb_build_object('id',m.id,'mine',m.sender_id=me,'body',m.body,'at',m.created_at) message
      from lab_cup.reader_messages m where m.conversation_id=pair.id
      order by m.created_at desc,m.id desc limit 80
    ) v),'[]'::jsonb));
  elsif p_action='send' then
    if request_id_in is null or action_body is null or char_length(action_body) not between 1 and 1000 then
      raise exception 'Escreva uma mensagem de 1 a 1.000 caracteres.';
    end if;
    if action_body ~* '(https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,})'
       or action_body ~ '([0-9][[:space:]()+.-]*){8,}' then
      raise exception 'Envie texto sem links, e-mails ou telefones.';
    end if;
    select * into sent from lab_cup.reader_messages where sender_id=me and request_id=request_id_in;
    if found then
      if sent.conversation_id<>pair.id or sent.body<>action_body then raise exception 'Este envio já foi usado.'; end if;
      return jsonb_build_object('id',sent.id);
    end if;
    if (select count(*) from lab_cup.reader_messages where sender_id=me and created_at>=now()-interval '1 minute')>=20 then
      raise exception 'Muitas mensagens em sequência. Aguarde um minuto.';
    end if;
    insert into lab_cup.reader_messages(conversation_id,sender_id,request_id,body)
      values(pair.id,me,request_id_in,action_body) returning * into sent;
    update lab_cup.reader_conversations set updated_at=now() where id=pair.id;
    return jsonb_build_object('id',sent.id);
  end if;
  raise exception 'Ação de conversa inválida.';
end $$;
revoke all on function public.lab_reader_social(text,jsonb) from public,anon,authenticated;
grant execute on function public.lab_reader_social(text,jsonb) to authenticated;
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


