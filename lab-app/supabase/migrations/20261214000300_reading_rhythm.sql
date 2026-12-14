-- A personal calendar of confirmed readings across both journey versions.
create function public.lab_reading_rhythm()
returns jsonb
language sql stable security definer set search_path=''
as $rhythm$
 with viewer as materialized (
   select u.id, (statement_timestamp() at time zone 'America/Sao_Paulo')::date as today
   from auth.users u where u.id=auth.uid() and u.deleted_at is null
     and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<now())
 ), completed as materialized (
   select r.started_on + d.offset_day as day
   from viewer v join public.lab_game_runs r on r.user_id=v.id
   cross join lateral generate_series(0, least(365,r.completed_days)-1) d(offset_day)
   where r.started_on+d.offset_day <= v.today
   union
   select (s.completed_at at time zone 'America/Sao_Paulo')::date
   from viewer v join public.lab_v2_runs r on r.user_id=v.id
   join public.lab_v2_stages s on s.run_id=r.id
   where s.completed_at < (v.today+1)::timestamp at time zone 'America/Sao_Paulo'
 ), distinct_weeks as (
   select distinct date_trunc('week',day::timestamp)::date as monday from completed
 ), day_chains as (
   select min(day) as started, max(day) as ended, count(*) as length
   from (select day, day-row_number() over(order by day)::int as chain from completed) days
   group by chain
 ), week_chains as (
   select max(monday) as ended, count(*) as length
   from (
     select monday, monday-(7*row_number() over(order by monday)::int) as chain from distinct_weeks
   ) weeks group by chain
 )
 select jsonb_build_object(
   'daily',coalesce((select length from day_chains where ended >= v.today-1 order by ended desc limit 1),0),
   'best',coalesce((select max(length) from day_chains),0),
   'weekly',coalesce((select length from week_chains where ended >= date_trunc('week',v.today::timestamp)::date-7
     order by ended desc limit 1),0),
   'calendar',(select jsonb_agg(jsonb_build_object('date', this_day,
     'state',case when this_day>v.today then 'future'
       when exists(select 1 from completed c where c.day=this_day) then 'done'
       when this_day=v.today then 'today' else 'missed' end) order by this_day)
     from (select date_trunc('week',v.today::timestamp)::date + i as this_day from generate_series(0,6) i) week)
 ) from viewer v
$rhythm$;
revoke all on function public.lab_reading_rhythm() from public,anon,authenticated;
grant execute on function public.lab_reading_rhythm() to authenticated;
