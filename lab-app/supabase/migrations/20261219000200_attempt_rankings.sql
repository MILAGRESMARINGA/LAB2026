-- Keep the competition projections and the historical account ledgers separate.
create view lab_cup.current_attempts as
select distinct on (r.user_id) r.user_id,r.run_id,r.mode,r.started_at,r.status
from (
 select r.user_id,r.id as run_id,'v1'::text as mode,r.created_at as started_at,
  case when r.status='active' and r.stage_deadline_at<=statement_timestamp()
    and public.lab_reading_lives_left(r.user_id,coalesce(i.month_start,public.lab_reading_life_period(r.stage_deadline_at)))=0
   then 'failed' else r.status end as status
 from public.lab_game_runs r
 left join public.lab_game_reading_incidents i on i.run_id=r.id and i.day_number=r.completed_days+1
 union all
 select r.user_id,r.id,'v2'::text,r.started_at,
  case when r.status='active' and t.deadline<=statement_timestamp()
    and public.lab_reading_lives_left(r.user_id,coalesce(t.month_start,public.lab_reading_life_period(t.deadline)))=0
   then 'failed' else r.status end
 from public.lab_v2_runs r
 left join lateral (
  select case when s.completed_at is null then coalesce(i.last_rescue_deadline,s.activated_at+interval '24 hours')
   when s.day_number<r.plan_length then greatest(s.activated_at+interval '24 hours',s.completed_at)+interval '24 hours'
   end as deadline,case when s.completed_at is null then i.month_start end as month_start
  from public.lab_v2_stages s
  left join public.lab_v2_incidents i using (run_id,day_number)
  where s.run_id=r.id
  order by s.day_number desc limit 1
 ) t on true
) r
order by r.user_id,r.started_at desc,r.mode desc,r.run_id;

create view lab_cup.attempt_readings as
-- Older V1 runs can have a server-confirmed stage counter without a retained
-- chapter timestamp. Its original civil completion date is the legacy fallback.
select r.user_id,r.id as run_id,'v1'::text as mode,d.day_number::smallint as day_number,
 coalesce(max(c.confirmed_at),((r.started_on+d.day_number-1)::timestamp+interval '12 hours')
   at time zone 'America/Sao_Paulo') as completed_at,
 not exists(select 1 from public.lab_game_reading_incidents i
            where i.run_id=r.id and i.day_number=d.day_number) as on_time
from public.lab_game_runs r
cross join lateral generate_series(1,r.completed_days::int) d(day_number)
left join public.lab_game_chapter_checks c on c.run_id=r.id and c.day_number=d.day_number
group by r.id,d.day_number
union all
select r.user_id,r.id,'v2'::text,s.day_number,s.completed_at,
 s.late_penalty=0 and s.completed_at<=s.activated_at+interval '24 hours'
 and not exists(select 1 from public.lab_v2_incidents i where i.run_id=r.id and i.day_number=s.day_number)
from public.lab_v2_runs r
join public.lab_v2_stages s on s.run_id=r.id and s.completed_at is not null;

revoke all on lab_cup.current_attempts,lab_cup.attempt_readings from public,anon,authenticated;

alter table lab_cup.quiz_results add column if not exists recorded_at timestamptz;
alter table lab_cup.quiz_results alter column recorded_at set default statement_timestamp();

create or replace function lab_cup.daily(p_start date,p_end date)
returns table(user_id uuid,day date,points int,reading int,on_time int,study int,video int,correct int)
language sql stable security invoker set search_path='' as $day$
 with bounds as (
  select p_start lo,least(p_end,lab_cup.today()) hi,p_end<lab_cup.today() closed
  where p_end is not null and p_start is not null
 ), span as (
  select b.*,b.lo::timestamp at time zone 'America/Sao_Paulo' t0,
   (b.hi+1)::timestamp at time zone 'America/Sao_Paulo' t1
  from bounds b where b.lo<=b.hi
 ), current_runs as materialized (
  select * from lab_cup.current_attempts where status in ('active','completed')
 ), events(uid,d,read_flag,punctual,study_flag,video_flag,hits) as (
  select r.user_id,(r.completed_at at time zone 'America/Sao_Paulo')::date,1,r.on_time::int,0,0,0
  from lab_cup.attempt_readings r join span s on r.completed_at>=s.t0 and r.completed_at<s.t1
  left join current_runs a on a.run_id=r.run_id and a.mode=r.mode
  where s.closed or a.run_id is not null
  union all
  select r.user_id,(e.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,1,0,0
  from public.lab_v2_study_rewards e join public.lab_v2_runs r on r.id=e.run_id
  join span s on e.confirmed_at>=s.t0 and e.confirmed_at<s.t1
  left join current_runs a on a.run_id=e.run_id and a.mode='v2'
  where s.closed or a.run_id is not null
  union all
  select r.user_id,(e.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,0,1,0
  from public.lab_v2_video_rewards e join public.lab_v2_runs r on r.id=e.run_id
  join span s on e.confirmed_at>=s.t0 and e.confirmed_at<s.t1
  left join current_runs a on a.run_id=e.run_id and a.mode='v2'
  where s.closed or a.run_id is not null
  union all
  select e.user_id,(e.confirmed_at at time zone 'America/Sao_Paulo')::date,0,0,0,1,0
  from public.lab_game_video_rewards e join span s on e.confirmed_at>=s.t0 and e.confirmed_at<s.t1
  left join current_runs a on a.user_id=e.user_id and a.mode='v1' and e.confirmed_at>=a.started_at
  where s.closed or a.run_id is not null
  union all
  select e.user_id,e.day,0,0,0,0,e.correct
  from lab_cup.quiz_results e join span s on e.day between s.lo and s.hi
  left join current_runs a on a.user_id=e.user_id
  where s.closed or (a.run_id is not null and
   coalesce(e.recorded_at, e.day::timestamp at time zone 'America/Sao_Paulo')>=a.started_at)
 ), totals as (
  select uid,d,max(read_flag) x,max(punctual) y,max(study_flag) z,max(video_flag) v,max(hits) h
  from events group by uid,d
 )
 select uid,d,100*x+20*y+15*z+10*v+5*h+case when h=5 then 10 else 0 end,x,y,z,v,h from totals
$day$;

-- Both readers of the private GC ranking use the same active-attempt score
-- so members of each plan appear together. Recorde is displayed, not sorted.
create or replace function public.lab_game_group_ranking(p_group_id uuid)
returns table(participant text,completed_days integer,best_days integer,total_xp integer)
language plpgsql stable security definer set search_path=''
as $rank$
begin
 if auth.uid() is null or not exists(
  select 1 from public.reading_group_members m
  where m.group_id=p_group_id and m.user_id=auth.uid()
 ) then raise exception 'Acesso ao grupo não autorizado'; end if;
 return query
 select s.display_name,coalesce(n.days,0),greatest(s.best_days::int,coalesce(h.days,0)),
  coalesce(v1.xp,v2.xp,0)
 from public.reading_group_members m
 join public.lab_game_stats s on s.user_id=m.user_id and s.leaderboard_opt_in
 left join lab_cup.current_attempts a on a.user_id=m.user_id and a.status in ('active','completed')
 left join lateral (
  select count(*)::int as days from lab_cup.attempt_readings x where x.run_id=a.run_id and x.mode=a.mode
 ) n on true
 left join lateral (
  select max(t.days)::int as days from (
   select count(*) as days from public.lab_v2_runs r join public.lab_v2_stages x on x.run_id=r.id
   where r.user_id=m.user_id and x.completed_at is not null group by r.id
  ) t
 ) h on true
 left join lateral (
  select (10*(select count(*)::int from public.lab_game_chapter_checks c where c.run_id=a.run_id)
   +coalesce((select sum(e.awarded_xp)::int from public.lab_game_video_rewards e
              where e.user_id=m.user_id and e.confirmed_at>=a.started_at),0)
   +coalesce((select e.bonus_xp from public.lab_game_cycle_awards e where e.run_id=a.run_id),0))::int as xp
  where a.mode='v1'
 ) v1 on true
 left join lateral (
  select (greatest(0,10*(select count(*)::int from public.lab_v2_chapter_checks c where c.run_id=a.run_id)
   -coalesce((select sum(e.late_penalty)::int from public.lab_v2_stages e where e.run_id=a.run_id),0))
   +coalesce((select sum(e.awarded_xp)::int from public.lab_v2_study_rewards e where e.run_id=a.run_id),0)
   +coalesce((select sum(e.awarded_xp)::int from public.lab_v2_video_rewards e where e.run_id=a.run_id),0)
   +coalesce((select e.bonus_xp from public.lab_v2_cycle_awards e where e.run_id=a.run_id),0))::int as xp
  where a.mode='v2'
 ) v2 on true
 where m.group_id=p_group_id
 order by 4 desc,2 desc,lower(s.display_name),m.user_id
 limit 100;
end
$rank$;

create or replace function public.lab_v2_group_ranking(p_group_id uuid)
returns table(participant text,completed_days integer,best_days integer,total_xp integer)
language sql stable security definer set search_path=''
as $rank$
 select * from public.lab_game_group_ranking(p_group_id)
$rank$;

-- Current group coverage uses the actual time of the completed reading, and
-- only readings from the current eligible attempt and after group membership.
create view lab_cup.current_group_reading_days as
select distinct m.group_id,m.user_id,(d.completed_at at time zone 'America/Sao_Paulo')::date as read_on
from public.reading_group_members m
join public.lab_game_stats s on s.user_id=m.user_id and s.leaderboard_opt_in
join lab_cup.current_attempts a on a.user_id=m.user_id and a.status in ('active','completed')
join lab_cup.attempt_readings d on d.run_id=a.run_id and d.mode=a.mode and d.completed_at>=m.joined_at
where d.completed_at<=statement_timestamp()
 and d.completed_at>=(lab_cup.today()-6)::timestamp at time zone 'America/Sao_Paulo';
revoke all on lab_cup.current_group_reading_days from public,anon,authenticated;

-- Privacy-consistent league scoring: denominator is consenting members, not everyone.
-- Nonparticipating members must not lower a consenting member's group's score.
CREATE OR REPLACE FUNCTION public.lab_game_gc_league()
RETURNS TABLE(
 rank_position integer,group_id uuid,group_name text,
 members integer,consenting_members integer,days_completed bigint,
 compliance_pct numeric,window_start date,window_end date
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(
   SELECT 1 FROM public.reading_group_members member
   JOIN public.reading_groups grp ON grp.id=member.group_id
   WHERE member.user_id=auth.uid() AND grp.competition_opt_in=true
 ) THEN
   RAISE EXCEPTION 'Participe de um GC inscrito na liga para consultar resultados';
 END IF;

 RETURN QUERY
 WITH eligible_groups AS (
   SELECT g.id,g.name,COUNT(m.user_id)::integer AS size_total,
     COUNT(s.user_id) FILTER(WHERE s.leaderboard_opt_in=true)::integer AS consenting
   FROM public.reading_groups g
   JOIN public.reading_group_members m ON m.group_id=g.id
   LEFT JOIN public.lab_game_stats s ON s.user_id=m.user_id
   WHERE g.competition_opt_in=true
   GROUP BY g.id,g.name
   HAVING COUNT(m.user_id)>=3
      AND COUNT(s.user_id) FILTER(WHERE s.leaderboard_opt_in=true)>=3
 ),
 score AS (
   SELECT grp.id,grp.name,grp.size_total,grp.consenting,
      COUNT(complete_day.user_id)::bigint AS complete_count,
      ROUND(100.0*COUNT(complete_day.user_id)
         /(7*grp.consenting),1) AS rate
   FROM eligible_groups grp
   JOIN public.reading_group_members m ON m.group_id=grp.id
   LEFT JOIN lab_cup.current_group_reading_days complete_day
    ON complete_day.user_id=m.user_id AND complete_day.group_id=grp.id
   GROUP BY grp.id,grp.name,grp.size_total,grp.consenting
 )
 SELECT ROW_NUMBER() OVER(ORDER BY score.rate DESC,score.complete_count DESC,score.name ASC)::integer,
   score.id,score.name,score.size_total,score.consenting,score.complete_count,
   score.rate,v_today-6,v_today
 FROM score
 ORDER BY score.rate DESC,score.complete_count DESC,score.name ASC
 LIMIT 100;
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_game_gc_league() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lab_game_gc_league() TO authenticated;

CREATE OR REPLACE FUNCTION public.lab_game_group_summary(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE
 v_user uuid:=auth.uid();
 v_name text;
 v_owner uuid;
 v_members integer;
 v_consented integer;
 v_completed bigint;
 v_pct numeric;
 v_today date:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
 IF v_user IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.reading_group_members m
  WHERE m.group_id=p_group_id AND m.user_id=v_user
 ) THEN RAISE EXCEPTION 'Acesso ao grupo não autorizado';END IF;
 SELECT name,owner_id INTO v_name,v_owner FROM public.reading_groups WHERE id=p_group_id;
 SELECT COUNT(*)::integer,COUNT(*) FILTER(WHERE s.leaderboard_opt_in=true)::integer
 INTO v_members,v_consented
 FROM public.reading_group_members m
 LEFT JOIN public.lab_game_stats s ON s.user_id=m.user_id
 WHERE m.group_id=p_group_id;
 SELECT count(*) INTO v_completed
 FROM lab_cup.current_group_reading_days d WHERE d.group_id=p_group_id;
 v_pct:=CASE WHEN v_consented>0 THEN ROUND(100.0*v_completed/(7*v_consented),1) ELSE 0 END;
 RETURN jsonb_build_object(
  'group_id',p_group_id,'name',v_name,'owner_id',v_owner,
  'members',v_members,'consenting_members',v_consented,
  'completed_member_days_7',v_completed,
  'compliance_pct',v_pct,
  'window_start',v_today-6,'window_end',v_today
 );
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_game_group_summary(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.lab_game_group_summary(uuid) TO authenticated;

create or replace function public.lab_v2_group_summary(p_group_id uuid)
returns jsonb language sql stable security definer set search_path=''
as $summary$
 select public.lab_game_group_summary(p_group_id)
$summary$;

CREATE OR REPLACE FUNCTION public.lab_v2_gc_score_rows()
RETURNS TABLE(
  group_id uuid,
  group_name text,
  competition_opt_in boolean,
  members integer,
  consenting_members integer,
  average_xp_per_member numeric,
  reading_member_days integer,
  study_member_days integer,
  video_member_days integer,
  available_member_days integer,
  reading_coverage_pct numeric,
  study_coverage_pct numeric,
  video_coverage_pct numeric,
  consistency_pct numeric,
  consistency_multiplier numeric,
  score numeric,
  window_start date,
  window_end date
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
WITH bounds AS (
  SELECT statement_timestamp() AS now_at,
         (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date - 6 AS window_start,
         (statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date AS window_end
),
roster AS (
  SELECT g.id AS group_id,
         g.name AS group_name,
         g.competition_opt_in,
         count(m.user_id)::integer AS members,
         count(m.user_id) FILTER (
           WHERE s.leaderboard_opt_in = true AND m.joined_at <= b.now_at
         )::integer AS consenting_members
    FROM public.reading_groups g
    JOIN public.reading_group_members m ON m.group_id = g.id
    LEFT JOIN public.lab_game_stats s ON s.user_id = m.user_id
    CROSS JOIN bounds b
   GROUP BY g.id, g.name, g.competition_opt_in
),
consented AS (
  SELECT m.group_id, m.user_id, m.joined_at
    FROM public.reading_group_members m
    JOIN public.lab_game_stats s ON s.user_id = m.user_id
    CROSS JOIN bounds b
   WHERE s.leaderboard_opt_in = true AND m.joined_at <= b.now_at
),
raw_events AS (
  SELECT cm.group_id, cm.user_id, 'reading'::text AS event_kind,
         c.confirmed_at AS occurred_at, 10::numeric AS xp
    FROM consented cm
    JOIN lab_cup.current_attempts r ON r.user_id=cm.user_id AND r.mode='v2'
     AND r.status IN ('active','completed')
    JOIN public.lab_v2_chapter_checks c ON c.run_id = r.run_id
  UNION ALL
  SELECT cm.group_id, cm.user_id, 'study'::text,
         sr.confirmed_at, sr.awarded_xp::numeric
    FROM consented cm
    JOIN lab_cup.current_attempts r ON r.user_id=cm.user_id AND r.mode='v2'
     AND r.status IN ('active','completed')
    JOIN public.lab_v2_study_rewards sr ON sr.run_id = r.run_id
  UNION ALL
  SELECT cm.group_id, cm.user_id, 'video'::text,
         vr.confirmed_at, vr.awarded_xp::numeric
    FROM consented cm
    JOIN lab_cup.current_attempts r ON r.user_id=cm.user_id AND r.mode='v2'
     AND r.status IN ('active','completed')
    JOIN public.lab_v2_video_rewards vr ON vr.run_id = r.run_id
),
eligible_events AS (
  SELECT e.group_id, e.user_id, e.event_kind, e.occurred_at, e.xp
    FROM raw_events e
    JOIN consented cm ON cm.group_id = e.group_id AND cm.user_id = e.user_id
    CROSS JOIN bounds b
   WHERE e.occurred_at >= ((b.window_start::timestamp) AT TIME ZONE 'America/Sao_Paulo')
     AND e.occurred_at <= b.now_at
     AND e.occurred_at >= cm.joined_at
),
member_days AS (
  SELECT DISTINCT e.group_id,
         e.user_id,
         e.event_kind,
         (e.occurred_at AT TIME ZONE 'America/Sao_Paulo')::date AS activity_day
    FROM eligible_events e
),
coverage AS (
  SELECT d.group_id,
         count(*) FILTER (WHERE d.event_kind = 'reading')::integer AS reading_member_days,
         count(*) FILTER (WHERE d.event_kind = 'study')::integer AS study_member_days,
         count(*) FILTER (WHERE d.event_kind = 'video')::integer AS video_member_days
    FROM member_days d
   GROUP BY d.group_id
),
member_slots AS (
  SELECT cm.group_id,
         cm.user_id,
         LEAST(
           7,
           GREATEST(
             0,
             b.window_end - GREATEST(
               b.window_start,
               (cm.joined_at AT TIME ZONE 'America/Sao_Paulo')::date
             ) + 1
           )
         )::integer AS available_days
    FROM consented cm
    CROSS JOIN bounds b
),
member_xp AS (
  SELECT ms.group_id,
         ms.user_id,
         ms.available_days,
         COALESCE(sum(e.xp), 0)::numeric AS earned_xp
    FROM member_slots ms
    LEFT JOIN eligible_events e
      ON e.group_id = ms.group_id AND e.user_id = ms.user_id
   GROUP BY ms.group_id, ms.user_id, ms.available_days
),
group_totals AS (
  SELECT r.group_id,
         r.group_name,
         r.competition_opt_in,
         r.members,
         r.consenting_members,
         CASE WHEN r.consenting_members > 0
           THEN COALESCE(sum(mx.earned_xp), 0) / r.consenting_members
           ELSE 0::numeric END AS avg_xp,
         COALESCE(sum(mx.available_days), 0)::integer AS available_days,
         COALESCE(max(c.reading_member_days), 0)::integer AS reading_days,
         COALESCE(max(c.study_member_days), 0)::integer AS study_days,
         COALESCE(max(c.video_member_days), 0)::integer AS video_days,
         b.window_start,
         b.window_end
    FROM roster r
    LEFT JOIN member_xp mx ON mx.group_id = r.group_id
    LEFT JOIN coverage c ON c.group_id = r.group_id
    CROSS JOIN bounds b
   GROUP BY r.group_id, r.group_name, r.competition_opt_in,
            r.members, r.consenting_members, b.window_start, b.window_end
),
rates AS (
  SELECT gt.*,
         CASE WHEN gt.available_days > 0
           THEN LEAST(1::numeric, gt.reading_days::numeric / gt.available_days)
           ELSE 0::numeric END AS reading_rate,
         CASE WHEN gt.available_days > 0
           THEN LEAST(1::numeric, gt.study_days::numeric / gt.available_days)
           ELSE 0::numeric END AS study_rate,
         CASE WHEN gt.available_days > 0
           THEN LEAST(1::numeric, gt.video_days::numeric / gt.available_days)
           ELSE 0::numeric END AS video_rate,
         CASE WHEN gt.available_days > 0
           THEN LEAST(1::numeric,
             (gt.reading_days + gt.study_days + gt.video_days)::numeric
               / (gt.available_days * 3))
           ELSE 0::numeric END AS consistency
    FROM group_totals gt
),
scored AS (
  SELECT r.*,
         1::numeric + (0.20::numeric * r.consistency) AS multiplier,
         r.avg_xp * (1::numeric + (0.20::numeric * r.consistency)) AS final_score
    FROM rates r
)
SELECT s.group_id,
       s.group_name,
       s.competition_opt_in,
       s.members,
       s.consenting_members,
       round(s.avg_xp, 2),
       s.reading_days,
       s.study_days,
       s.video_days,
       s.available_days,
       round(s.reading_rate * 100, 1),
       round(s.study_rate * 100, 1),
       round(s.video_rate * 100, 1),
       round(s.consistency * 100, 1),
       round(s.multiplier, 4),
       round(s.final_score, 2),
       s.window_start,
       s.window_end
  FROM scored s;
$fn$;
REVOKE ALL ON FUNCTION public.lab_v2_gc_score_rows()
  FROM PUBLIC, anon, authenticated;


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
     and (finish<lab_cup.today() or a.score>0)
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
   and (finish<lab_cup.today() or (a.pts>0 and exists (
    select 1 from lab_cup.current_attempts w_run join lab_cup.current_attempts l_run on l_run.user_id=w.loser
    where w_run.user_id=w.winner and w_run.status in ('active','completed') and l_run.status in ('active','completed')
     and w.won_at>=greatest(w_run.started_at,l_run.started_at)
   )))
 ), results as (
  select winner id,1 delta from tied union all select loser,-1 from tied
 )
 select a.user_id,a.alias,a.pts,row_number() over(order by a.pts desc,coalesce(w.balance,0) desc,
  a.n desc,lower(a.alias),a.user_id),a.n,0,null::numeric
 from totals a left join (select id,sum(delta) balance from results group by id) w on w.id=a.user_id;
end $$;

create or replace function lab_cup.progress(p_period text) returns jsonb
language plpgsql set search_path='' as $$
declare
 me uuid:=auth.uid(); dt date:=lab_cup.start_day(p_period); hi date:=lab_cup.today();
 prev date; answer jsonb;
begin
 if dt is null then raise exception 'Período inválido.'; end if;
 prev:=case when p_period='all' then dt else lab_cup.start_day(p_period,dt-1) end;
 with current_season as materialized (select * from lab_cup.daily(dt,hi) d where d.user_id=me),
 ranking as (select b.place from lab_cup.board('world',p_period,null,dt) b where b.entity_id=me)
 select jsonb_build_object('start',dt,'place',(select place from ranking),
  'previous',case when p_period<>'all' then coalesce((select sum(points) from lab_cup.daily(prev,dt-1) d where d.user_id=me),0) end,
  'points',coalesce(sum(points),0),'days',coalesce(sum(reading),0),'hits',coalesce(sum(correct),0),
  'questions',(select count(*)*5 from lab_cup.quiz_results q join lab_cup.current_attempts a on a.user_id=q.user_id
   where q.user_id=me and q.day between dt and hi and a.status in ('active','completed')
    and coalesce(q.recorded_at,q.day::timestamp at time zone 'America/Sao_Paulo')>=a.started_at),
  'studies',coalesce(sum(study),0),'videos',coalesce(sum(video),0),
  'today',coalesce(sum(points) filter(where day=hi),0),'read',coalesce(bool_or(day=hi and reading=1),false),
  'streak',(select count(*) from (select d.day, row_number() over(order by d.day desc) i, max(d.day) over() lastday
    from lab_cup.daily(hi-366,hi) d where d.user_id=me and d.reading=1) a where lastday>=hi-1 and lastday-day=i-1),
  'best',greatest(coalesce((select s.best_days from public.lab_game_stats s where s.user_id=me),0),
    (select coalesce(max(cnt),0) from (select count(*) cnt from public.lab_v2_runs r join public.lab_v2_stages s on s.run_id=r.id where r.user_id=me and s.completed_at is not null group by r.id) a)))
 into answer from current_season;
 return answer;
end $$;
