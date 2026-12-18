-- Fixtures and all changes are rolled back. The test does not use real readers.
begin;
do $rank_test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); g uuid:=gen_random_uuid();
 x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid(); v_new uuid:=gen_random_uuid();
 d date:=lab_cup.today(); p record; j jsonb; weekly numeric; denied boolean:=false;
begin
 if has_table_privilege('authenticated','lab_cup.current_attempts','select')
  or has_table_privilege('anon','lab_cup.attempt_readings','select') then
  raise exception 'private attempt projection exposed';
 end if;
 insert into auth.users(id) values(a),(b);
 insert into public.lab_game_stats(user_id,display_name,best_days,leaderboard_opt_in,total_xp,total_completed_days)
 values(a,'Auditoria A',20,true,900,10),(b,'Auditoria B',3,true,200,2)
 on conflict(user_id) do update set display_name=excluded.display_name,best_days=excluded.best_days,
  leaderboard_opt_in=true,total_xp=excluded.total_xp,total_completed_days=excluded.total_completed_days;
 insert into public.reading_groups(id,name,owner_id,competition_opt_in)
 values(g,'Auditoria ranking '||left(g::text,8),a,true);
 insert into public.reading_group_members(group_id,user_id,role,joined_at)
 values(g,a,'leader',now()-interval '3 days'),(g,b,'member',now()-interval '3 days')
 on conflict(group_id,user_id) do update set joined_at=excluded.joined_at;
 insert into lab_cup.players(user_id,alias,country,joined_at)
 values(a,'Auditoria A '||left(g::text,8),'BR',now()-interval '3 days'),
       (b,'Auditoria B '||left(g::text,8),'BR',now()-interval '3 days');
 insert into public.lab_game_runs(id,user_id,started_on,status,completed_days,created_at)
 values(x,a,d-2,'active',1,now()-interval '2 days'),
       (y,b,d-2,'active',1,now()-interval '2 days');
 insert into public.lab_game_chapter_checks(run_id,day_number,chapter_id,read_on,confirmed_at)
 values(x,1,'1:1',d,now()),(x,1,'19:1',d,now()),(x,1,'43:1',d,now()),
       (y,1,'1:1',d,now());
 insert into lab_cup.quiz_results(user_id,day,correct,recorded_at) values(a,d,5,now()-interval '1 minute');
 perform set_config('request.jwt.claim.sub',a::text,true);
 select * into p from public.lab_game_group_ranking(g) limit 1;
 if p.participant<>'Auditoria A' or p.total_xp<>30 or p.best_days<>20 then
  raise exception 'Current XP and historical record were not separated: %',p;
 end if;
 select bday.score into weekly from lab_cup.board('gc','day',g,d) bday where entity_id=a;
 if weekly<>155 then raise exception 'Current Cup ranking %',weekly; end if;
 update public.lab_game_runs set status='failed',finished_on=d where id=x;
 select * into p from public.lab_v2_group_ranking(g) limit 1;
 if p.participant<>'Auditoria B' or p.total_xp<>10 then raise exception 'Other player changed: %',p; end if;
 select * into p from public.lab_game_group_ranking(g) where participant='Auditoria A';
 if p.total_xp<>0 or p.completed_days<>0 or p.best_days<>20 then raise exception 'Failure ranking %',p; end if;
 select bday.score into weekly from lab_cup.board('gc','day',g,d) bday where entity_id=a;
 if weekly<>0 then raise exception 'Cup retained failed attempt or quiz points: %',weekly; end if;
 j:=public.lab_game_group_summary(g);
 if (j->>'completed_member_days_7')::int<>1 then raise exception 'GC retained failed attempt: %',j; end if;
 insert into public.lab_game_runs(id,user_id,started_on,status,completed_days,created_at)
 values(v_new,a,d,'active',0,statement_timestamp());
 if exists(select 1 from lab_cup.daily(d,d) ar where ar.user_id=a) then
  raise exception 'Same-day new attempt inherited old events';
 end if;
 if not exists(select 1 from public.lab_game_chapter_checks where run_id=x) then
  raise exception 'Archived chapter history was deleted';
 end if;
 perform set_config('request.jwt.claim.sub','',true);
 begin
  perform * from public.lab_game_group_ranking(g);
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'GC ranking accessible without membership'; end if;
end
$rank_test$;
rollback;
