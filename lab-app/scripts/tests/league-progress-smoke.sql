-- Scratch database only. All test participants and their scores roll back.
\echo league-progress-smoke.sql
begin;
do $league_test$
declare
 ana uuid:=gen_random_uuid();
 bruno uuid:=gen_random_uuid();
 carla uuid:=gen_random_uuid();
 d date:=lab_cup.today();
 board jsonb;
 status jsonb;
begin
 if has_function_privilege('anon','public.lab_reading_league(text,text,integer,text,integer)','execute')
  or has_table_privilege('authenticated','lab_cup.league_entries','select')
 then raise exception 'Circuito exposto diretamente'; end if;

 insert into auth.users(id) values(ana),(bruno),(carla);
 insert into lab_cup.players(user_id,alias,country,state,city)
 values(ana,'Ana liga','BR','PR','MARINGÁ'),(bruno,'Bruno liga','BR','PR','MARINGÁ'),(carla,'Carla liga','BR','SP','SÃO PAULO');
 insert into public.lab_game_runs(user_id,started_on,status,completed_days) values(ana,d,'active',1);

 perform set_config('request.jwt.claim.sub',ana::text,true);
 status:=public.lab_reading_league('status','week');
 if status->>'earned'<>'120'
  or (status#>>'{levels,0,unlocked}')::boolean is distinct from true
  or (status#>>'{levels,1,unlocked}')::boolean is distinct from false
 then raise exception 'Meta semanal incompatível: %',status; end if;
 if public.lab_reading_league('status','month')#>>'{levels,1,points}'<>'840'
 then raise exception 'Meta mensal incorreta'; end if;
 begin
  perform public.lab_reading_league('enter','week',3);
  raise exception 'Entrou sem completar a escada' using errcode='XX000';
 exception when raise_exception then null;
 end;
 perform public.lab_reading_league('enter','week',0,'city');
 if (public.lab_reading_league('status','month')#>>'{levels,0,entered}')::boolean is distinct from false
 then raise exception 'Ciclos compartilham inscrições'; end if;

 perform set_config('request.jwt.claim.sub',bruno::text,true);
 perform public.lab_reading_league('enter','week',0,'city');
 board:=public.lab_reading_league('board','week');
 if board->>'total'<>'2' or board#>>'{entries,0,alias}' is distinct from 'Ana liga'
 then raise exception 'Placar municipal não reflete as atividades'; end if;

 perform set_config('request.jwt.claim.sub',carla::text,true);
 perform public.lab_reading_league('enter','week',0,'city');
 board:=public.lab_reading_league('board','week');
 if board->>'total'<>'1' or board#>>'{entries,0,alias}' is distinct from 'Carla liga'
 then raise exception 'Placar mostrou participantes de outra cidade'; end if;

 perform set_config('request.jwt.claim.sub',ana::text,true);
 perform public.lab_cup('withdraw','{}');
 perform set_config('request.jwt.claim.sub',bruno::text,true);
 if public.lab_reading_league('board','week')->>'total'<>'1'
 then raise exception 'Placar conservou participante que revogou a inscrição'; end if;
end;
$league_test$;
rollback;
