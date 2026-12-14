-- Private support conversations. All player access goes through the scoped RPC.
create schema if not exists lab_support;
revoke all on schema lab_support from public, anon, authenticated;

create table lab_support.tickets (
  id uuid primary key default gen_random_uuid(),
  reader_id uuid not null references auth.users(id) on delete cascade,
  subject text not null check (char_length(subject) between 3 and 120),
  status text not null default 'open' check (status in ('open', 'closed')),
  opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table lab_support.messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references lab_support.tickets(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  author text not null check (author in ('reader', 'support')),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table lab_support.requests (
  actor_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('open', 'reply')),
  ticket_id uuid not null references lab_support.tickets(id) on delete cascade,
  message_id uuid not null references lab_support.messages(id) on delete cascade,
  primary key (actor_id, request_id)
);

alter table lab_support.tickets enable row level security;
alter table lab_support.messages enable row level security;
alter table lab_support.requests enable row level security;
revoke all on all tables in schema lab_support from public, anon, authenticated;

create index support_tickets_reader_updated on lab_support.tickets (reader_id, updated_at desc, id desc);
create index support_tickets_updated on lab_support.tickets (updated_at desc, id desc);
create index support_tickets_reader_opened on lab_support.tickets (reader_id, opened_at);
create index support_messages_ticket_created on lab_support.messages (ticket_id, created_at desc, id desc);
create index support_messages_sender_created on lab_support.messages (sender_id, created_at);

create or replace function public.lab_support(p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $support$
declare
  caller uuid := auth.uid();
  can_manage boolean;
  ticket_key uuid;
  request_key uuid;
  request_record lab_support.requests%rowtype;
  ticket_record lab_support.tickets%rowtype;
  message_record lab_support.messages%rowtype;
  message_body text := btrim(p_data->>'body', E' \t\n\r');
  ticket_subject text := btrim(p_data->>'subject', E' \t\n\r');
  page_offset integer := 0;
  page_items jsonb;
  next_offset integer;
begin
  if caller is null then
    raise exception 'Entre na sua conta para acessar o suporte.' using errcode = '42501';
  end if;

  select u.raw_app_meta_data->'labgame_orchestrator_admin' = 'true'::jsonb
    into can_manage
  from auth.users u
  where u.id = caller;

  if not found then
    raise exception 'Entre na sua conta para acessar o suporte.' using errcode = '42501';
  end if;
  can_manage := coalesce(can_manage, false);

  if p_action in ('inbox', 'close') and not can_manage then
    raise exception 'Ação reservada à equipe de suporte.' using errcode = '42501';
  end if;

  if p_action in ('list', 'inbox', 'thread') and p_data->>'offset' is not null then
    if p_data->>'offset' !~ '^[0-9]{1,6}$' then
      raise exception 'Página inválida.';
    end if;
    page_offset := (p_data->>'offset')::integer;
  end if;

  if p_action in ('list', 'inbox') then
    select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.updated_at desc, row_data.id desc), '[]'::jsonb)
      into page_items
    from (
      select t.id, t.subject, t.status, t.updated_at
      from lab_support.tickets t
      where p_action = 'inbox' or t.reader_id = caller
      order by t.updated_at desc, t.id desc
      limit 51 offset page_offset
    ) row_data;
    if jsonb_array_length(page_items) > 50 then
      next_offset := page_offset + 50;
      page_items := page_items - 50;
    end if;
    return jsonb_build_object('tickets', page_items, 'can_manage', can_manage, 'next_offset', next_offset);
  end if;

  if p_action in ('thread', 'reply', 'close') then
    begin
      ticket_key := (p_data->>'id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Conversa indisponível.' using errcode = '42501';
    end;
  end if;

  if p_action in ('open', 'reply') then
    if message_body is null or char_length(message_body) not between 1 and 2000 then
      raise exception 'Escreva uma mensagem de até 2.000 caracteres.';
    end if;
    if p_action = 'open' and (ticket_subject is null or char_length(ticket_subject) not between 3 and 120) then
      raise exception 'Informe um assunto de 3 a 120 caracteres.';
    end if;
    begin
      request_key := (p_data->>'request_id')::uuid;
    exception when invalid_text_representation then
      raise exception 'Identificador de envio inválido.';
    end;
    -- Serialize sends per account, including requests retried after a lost response.
    perform pg_advisory_xact_lock(hashtextextended(caller::text, 7281465));
  end if;

  if p_action in ('thread', 'reply', 'close') then
    if p_action = 'thread' then
      select t.* into ticket_record
      from lab_support.tickets t where t.id = ticket_key and (t.reader_id = caller or can_manage);
    else
      select t.* into ticket_record
      from lab_support.tickets t where t.id = ticket_key and (t.reader_id = caller or can_manage)
      for update;
    end if;
    if not found then
      raise exception 'Conversa indisponível.' using errcode = '42501';
    end if;
  end if;

  if p_action in ('open', 'reply') and request_key is not null then
    select r.* into request_record
    from lab_support.requests r where r.actor_id = caller and r.request_id = request_key;
    if found then
      select m.* into strict message_record
      from lab_support.messages m where m.id = request_record.message_id;
      if request_record.action <> p_action or message_record.body <> message_body
         or (p_action = 'reply' and request_record.ticket_id is distinct from ticket_key)
         or (p_action = 'open' and ticket_subject is distinct from (
           select t.subject from lab_support.tickets t where t.id = request_record.ticket_id
         )) then
        raise exception 'Este identificador de envio já foi usado.';
      end if;
      if p_action = 'open' then
        return jsonb_build_object('id', request_record.ticket_id);
      end if;
      return jsonb_build_object('id', request_record.message_id);
    end if;
  end if;

  if p_action = 'thread' then
    select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.created_at desc, row_data.id desc), '[]'::jsonb)
      into page_items
    from (
      select m.id, m.author, m.body, m.created_at
      from lab_support.messages m where m.ticket_id = ticket_key
      order by m.created_at desc, m.id desc
      limit 101 offset page_offset
    ) row_data;
    if jsonb_array_length(page_items) > 100 then
      next_offset := page_offset + 100;
      page_items := page_items - 100;
    end if;
    -- Show each page in conversation order.
    select coalesce(jsonb_agg(item order by position desc), '[]'::jsonb)
      into page_items
    from jsonb_array_elements(page_items) with ordinality as page(item, position);
    return jsonb_build_object(
      'ticket', jsonb_build_object('id', ticket_record.id, 'subject', ticket_record.subject,
        'status', ticket_record.status, 'updated_at', ticket_record.updated_at),
      'messages', page_items, 'next_offset', next_offset
    );
  end if;

  if p_action = 'close' then
    update lab_support.tickets set status = 'closed', updated_at = now()
    where id = ticket_key and status = 'open';
    return jsonb_build_object('id', ticket_key);
  end if;

  if p_action = 'open' then
    if (select count(*) from lab_support.tickets
        where reader_id = caller and opened_at >= now() - interval '1 hour') >= 5 then
      raise exception 'Aguarde antes de abrir outra conversa.';
    end if;
    insert into lab_support.tickets (reader_id, subject)
    values (caller, ticket_subject)
    returning id into ticket_key;
  elsif p_action = 'reply' then
    if ticket_record.status = 'closed' then
      raise exception 'Esta conversa foi encerrada.';
    end if;
    if (select count(*) from lab_support.messages
        where sender_id = caller and created_at >= now() - interval '1 minute') >= 30 then
      raise exception 'Aguarde antes de enviar outra mensagem.';
    end if;
    update lab_support.tickets set updated_at = now() where id = ticket_key;
  else
    raise exception 'Ação de suporte inválida.';
  end if;

  insert into lab_support.messages (ticket_id, sender_id, author, body)
  values (ticket_key, caller,
    case when p_action = 'reply' and can_manage and ticket_record.reader_id <> caller
         then 'support' else 'reader' end, message_body)
  returning * into message_record;

  if request_key is not null then
    insert into lab_support.requests (actor_id, request_id, action, ticket_id, message_id)
    values (caller, request_key, p_action, ticket_key, message_record.id);
  end if;

  if p_action = 'open' then
    return jsonb_build_object('id', ticket_key);
  end if;
  return jsonb_build_object('id', message_record.id);
end;
$support$;

revoke all on function public.lab_support(text, jsonb) from public, anon, authenticated;
grant execute on function public.lab_support(text, jsonb) to authenticated;
