-- Preserve historical awards while enforcing both limits across journey versions.
create table lab_agent_private.video_account_awards (
 user_id uuid not null references auth.users on delete cascade,
 video_key text not null,
 award_day date not null,
 primary key(user_id,video_key)
);
create index on lab_agent_private.video_account_awards(user_id,award_day);
alter table lab_agent_private.video_account_awards enable row level security;
revoke all on lab_agent_private.video_account_awards from public,anon,authenticated;
insert into lab_agent_private.video_account_awards
select user_id,video_key,max((confirmed_at at time zone 'America/Sao_Paulo')::date)
from (
 select user_id,video_key,confirmed_at from public.lab_game_video_rewards
 union all
 select r.user_id,v.video_key,v.confirmed_at from public.lab_v2_video_rewards v join public.lab_v2_runs r on r.id=v.run_id
) awards group by user_id,video_key;

create function lab_agent_private.reserve_video_award() returns trigger
language plpgsql security definer set search_path='' as $$
declare reader uuid; today date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 if tg_table_name='lab_v2_video_rewards' then
  select user_id into strict reader from public.lab_v2_runs where id=new.run_id;
 else reader:=new.user_id; end if;
 perform pg_advisory_xact_lock(hashtextextended(reader::text,2116));
 if exists(select from lab_agent_private.video_account_awards where user_id=reader and (video_key=new.video_key or award_day=today)) then return null; end if;
 insert into lab_agent_private.video_account_awards values(reader,new.video_key,today);
 return new;
end $$;
revoke all on function lab_agent_private.reserve_video_award() from public,anon,authenticated;
create trigger reserve_video_award before insert on public.lab_game_video_rewards for each row execute function lab_agent_private.reserve_video_award();
create trigger reserve_video_award before insert on public.lab_v2_video_rewards for each row execute function lab_agent_private.reserve_video_award();

alter function public.lab_video_watch(text,uuid,text,double precision,integer,jsonb,uuid) set schema lab_agent_private;
revoke all on function lab_agent_private.lab_video_watch(text,uuid,text,double precision,integer,jsonb,uuid) from public,anon,authenticated;
create function public.lab_video_watch(p_video_key text,p_run uuid default null,p_action text default 'state',
 p_position double precision default 0,p_sequence integer default 0,p_answers jsonb default null,p_session uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare reader uuid:=auth.uid();
begin
 if reader is null then raise exception 'Entre na sua conta'; end if;
 perform pg_advisory_xact_lock(hashtextextended(reader::text,2116));
 if exists(select from lab_agent_private.video_account_awards where user_id=reader and video_key=p_video_key) then
  return jsonb_build_object('already_awarded',true,'ready',false,'passed',false);
 elsif exists(select from lab_agent_private.video_account_awards where user_id=reader and award_day=(now() at time zone 'America/Sao_Paulo')::date) then
  return jsonb_build_object('daily_limit',true,'ready',false);
 end if;
 return lab_agent_private.lab_video_watch(p_video_key,p_run,p_action,p_position,p_sequence,p_answers,p_session);
end $$;
revoke all on function public.lab_video_watch(text,uuid,text,double precision,integer,jsonb,uuid) from public,anon;
grant execute on function public.lab_video_watch(text,uuid,text,double precision,integer,jsonb,uuid) to authenticated;
