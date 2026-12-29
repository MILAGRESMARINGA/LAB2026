\echo cup_api.sql
begin;
do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();j jsonb;sc text;per text;
begin
 if has_function_privilege('anon','public.lab_cup(text,jsonb)','execute') or
    has_table_privilege('authenticated','lab_cup.players','select') or
    not has_function_privilege('authenticated','public.lab_cup(text,jsonb)','execute') then raise exception 'ACL'; end if;
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.lab_cup('enroll','{"alias":"Rosa","country":"BR","state":"PR","city":"Maringá","consent":true}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.lab_cup('enroll','{"alias":"Lia","country":"BR","state":"RJ","city":"Rio","consent":true}');
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into lab_cup.quiz_results values(a,lab_cup.today(),5),(b,lab_cup.today(),5);
 j:=public.lab_cup('home');
 if j->'me'->>'alias'<>'Rosa' then raise exception 'perfil';end if;
 foreach per in array array['day','week','month','quarter','year','all'] loop
 perform public.lab_cup('progress',jsonb_build_object('period',per));
 foreach sc in array array['world','country','state','city','teams','churches'] loop
 j:=public.lab_cup('board',jsonb_build_object('scope',sc,'period',per));
 if sc in ('world','country') and ((j->>'total')::int<>2 or j::text like '%'||b::text||'%' or j->'mine'->>'score'<>'35') then raise exception 'board %',j;end if;
 if sc in ('state','city') and (j->>'total')::int<>1 then raise exception 'região %',j;end if;
 end loop;
 end loop;
 perform public.lab_cup('withdraw','{}');
 if public.lab_cup('board','{"scope":"world","period":"day"}')->>'total'<>'1' then raise exception 'saída';end if;
end $$;

rollback;

\echo cup_awards.sql
begin;
-- Isolated Supabase only. The parent wraps these fixtures in a rollback.
do $test_awards$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid();
 d date:=lab_cup.start_day('week')-7;
 target date:=(lab_cup.start_day('quarter')+interval '3 months')::date;
 denied boolean:=false; res jsonb;
begin
 if array(select lab_cup.division(x) from unnest(array[1,20,21,50,51,90,91,140,141]) x)
   <>array[1,1,2,2,3,3,4,4,5] then raise exception 'Faixas incorretas'; end if;
 insert into auth.users(id) values(a),(b);
 insert into lab_cup.players(user_id,alias,country,joined_at)
 values (a,'Prêmio A','BR',now()-interval '120 days'),(b,'Prêmio B','BR',now()-interval '120 days');
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000001',ch,'Prêmios '||ch::text,true);
 insert into lab_cup.memberships(user_id,church_id,role) values(a,ch,'pastor'),(b,ch,'leader');
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into public.lab_game_runs(user_id,started_on,status,completed_days,finished_on)
 values(a,d,'failed',4,d+4);
 res:=lab_cup.awards('award_view','{"view":"personal","period":"week","offset":1}');
 if (res->>'readings')::int is distinct from 4 or res->>'title' is distinct from 'Baú da semana' then
   raise exception 'Faltou prêmio semanal %',res;
 end if;
 res:=lab_cup.awards('award_open','{"view":"personal","period":"week","offset":1}');
 if (res->>'opened')::boolean is not true or (select count(*) from lab_cup.prizes p where p.owner_id=a)<>1 then
   raise exception 'Erro de idempotência do prêmio';
 end if;
 res:=lab_cup.awards('award_register',jsonb_build_object('view','cup','enter',true,'starts',target));
 if (res->>'entered')::boolean is not true then raise exception 'Inscrição de igreja não registrada'; end if;
 perform lab_cup.awards('award_view','{"view":"league"}');
 perform lab_cup.awards('award_view','{"view":"league","offset":1}');
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin
  perform lab_cup.awards('award_register',jsonb_build_object('view','cup','enter',false,'starts',target));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Líder removeu inscrição da igreja'; end if;
 res:=lab_cup.awards('award_view','{"view":"gallery"}');
 if (res->>'total')::integer is distinct from 0 then raise exception 'Prêmios de conta alheia'; end if;
end;
$test_awards$;

rollback;

\echo cup_church.sql
begin;
-- Local Supabase only. Parent test runner rolls back this transaction.
do $test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid();
 v_admin uuid:=gen_random_uuid(); ch uuid; group_a uuid; group_b uuid; legacy_group uuid; req_id uuid; coord uuid; testlink jsonb;
 denied boolean;
begin
 insert into auth.users(id,raw_app_meta_data) values(a,'{}'),(b,'{}'),(d,'{}'),(e,'{}'),(v_admin,'{"labgame_orchestrator_admin":true}');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_request','{"name":"Teste hierarquia LAB","label":"Gestor","city":"Maringá","state":"PR","neighborhood":"Centro","pastor":"Pastor Teste","address":"Rua Teste, 100"}');
 select id into strict req_id from lab_cup.church_requests where applicant=a;
 perform set_config('request.jwt.claim.sub',b::text,true);
 denied:=false;
 begin
  perform lab_cup.church('church_review',jsonb_build_object('target',req_id,'approve',true));
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Elevação indevida'; end if;
 perform set_config('request.jwt.claim.sub',v_admin::text,true);
 begin
  perform lab_cup.church('church_review',jsonb_build_object('target',req_id,'approve',true));
  raise exception 'A gestão cadastrou igreja sem CNPJ';
 exception when not_null_violation then null; end;
 insert into lab_cup.churches(cnpj,name,city,state,neighborhood,verified) values('10000000000022','Teste hierarquia LAB','Maringá','PR','Centro',true) returning id into ch;
 insert into lab_cup.memberships(user_id,church_id,role,label) values(a,ch,'pastor','Gestor');
 delete from lab_cup.church_requests where id=req_id;
 select church_id into strict ch from lab_cup.memberships where user_id=a and role='pastor';
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform lab_cup.church('church_request',jsonb_build_object('target',ch,'label','Coordenador','role','pastor'));
 select id into strict req_id from lab_cup.church_requests where applicant=b;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_review',jsonb_build_object('target',req_id,'approve',true));
 select handle into strict coord from lab_cup.memberships where user_id=b and role='member';
 denied:=false;
 begin
  perform lab_cup.church('church_role',jsonb_build_object('target',coord,'role','coordinator'));
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Atribuição sem autorização'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform lab_cup.church('church_available','{"available":true}');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_role',jsonb_build_object('target',coord,'role','coordinator'));
 perform lab_cup.church('church_create','{"hierarchy":{"leader":"Rosa Silva","president":"Pastor Teste"},"names":["Caminho Teste","Esperança Teste"]}');
 select id into strict group_a from public.reading_groups where owner_id=a and name='Caminho Teste';
 select id into strict group_b from public.reading_groups where owner_id=a and name='Esperança Teste';
 perform lab_cup.church('church_coord',jsonb_build_object('target',coord,'group',group_a));
 testlink:=lab_cup.church('church_invite',jsonb_build_object('group',group_a));
 perform set_config('request.jwt.claim.sub',b::text,true);
 if group_a not in(select lab_cup.managed_groups()) or group_b in(select lab_cup.managed_groups()) then raise exception 'Área incorreta do coordenador'; end if;
 denied:=false;
 begin
  perform lab_cup.church('church_invite',jsonb_build_object('group',group_a));
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Convite gerado por terceiro'; end if;
 perform set_config('request.jwt.claim.sub',d::text,true);
 perform lab_cup.church('church_accept',testlink);
 perform lab_cup.church('church_accept',testlink);
 if exists(select 1 from public.reading_group_members where group_id=group_a and user_id=d)
 or (select count(*) from lab_cup.reading_group_requests where group_id=group_a and user_id=d and state='pending')<>1
 or exists(select 1 from lab_cup.memberships where user_id=d) then raise exception 'Pedido por link incorreto ou duplicado'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',group_a,'reader',d,'approve',true));
 if not exists(select 1 from public.reading_group_members where group_id=group_a and user_id=d and role='member')
 or exists(select 1 from lab_cup.memberships where user_id=d) then raise exception 'Entrada após aprovação incorreta'; end if;
 perform lab_cup.church('church_revoke',jsonb_build_object('group',group_a));
 perform set_config('request.jwt.claim.sub',e::text,true);
 denied:=false;
 begin
  perform lab_cup.church('church_accept',testlink);
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Link cancelado ainda aceito'; end if;
 denied:=false;
 begin
  perform lab_cup.church('church_create','{"hierarchy":{"leader":"Rosa Silva","president":"Pastor Teste"},"names":["Independente Teste"]}');
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Usuário sem aprovação criou GC'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 testlink:=lab_cup.church('church_invite',jsonb_build_object('group',group_b));
 update lab_cup.gc_links set expires_at=now()-interval '1 day' where group_id=group_b;
 perform set_config('request.jwt.claim.sub',e::text,true);
 denied:=false;
 begin
  perform lab_cup.church('church_accept',testlink);
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Link expirado aceito'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform lab_cup.church('church_available','{"available":true}');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_leader',jsonb_build_object('group',group_b,'target',coord,'reason','Transferência consentida'));
 if not exists(select 1 from public.reading_group_members where group_id=group_b and user_id=b and role='leader') then raise exception 'Líder não cadastrado'; end if;
 perform set_config('request.jwt.claim.sub',e::text,true);
 perform lab_cup.church('church_request',jsonb_build_object('target',ch,'label','Candidato pastor'));
 select id into strict req_id from lab_cup.church_requests where applicant=e;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_review',jsonb_build_object('target',req_id,'approve',true));
 select handle into strict coord from lab_cup.memberships where user_id=e and role='member';
 perform set_config('request.jwt.claim.sub',e::text,true);
 perform lab_cup.church('church_available','{"available":true}');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_nominate_pastor',jsonb_build_object('target',coord));
 select id into strict req_id from lab_cup.pastor_requests where candidate=e and church_id=ch;
 perform set_config('request.jwt.claim.sub',e::text,true);
 denied:=false;
 begin
  perform lab_cup.church('church_pastor_review',jsonb_build_object('target',req_id,'approve',true));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Candidato aprovou própria promoção'; end if;
 perform set_config('request.jwt.claim.sub',v_admin::text,true);
 perform lab_cup.church('church_pastor_review',jsonb_build_object('target',req_id,'approve',true));
 if not exists(select 1 from lab_cup.memberships where user_id=e and church_id=ch and role='pastor') then raise exception 'Aprovação master não atribuiu pastor'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 if has_table_privilege('authenticated','public.reading_groups','UPDATE')
   or has_table_privilege('authenticated','public.reading_groups','DELETE') then
  raise exception 'Alteração de grupo deve passar pelo servidor';
 end if;
 perform lab_cup.church('church_group_rename',jsonb_build_object('group',group_a,'value','Caminho de leitura'));
 if not exists(select 1 from public.reading_groups where id=group_a and name='Caminho de leitura') then
  raise exception 'Edição de nome não persistiu';
 end if;
 perform lab_cup.church('church_group_location',jsonb_build_object('group',group_a,'value','Centro','reason','Atualização de local'));
 perform public.lab_game_set_gc_competition(group_a,true);
 perform lab_cup.church('church_invite',jsonb_build_object('group',group_a));
 insert into public.reading_groups(name,owner_id) values('Grupo legado',d) returning id into legacy_group;
 perform set_config('request.jwt.claim.sub',d::text,true);
 if exists(select 1 from lab_cup.group_access(legacy_group) a where a.owner_access or a.manager_access) then
  raise exception 'A posse antiga não pode atribuir uma função';
 end if;
 perform set_config('request.jwt.claim.sub',e::text,true);
 perform lab_cup.church('church_available','{"available":true}');
 perform set_config('request.jwt.claim.sub',v_admin::text,true);
 perform lab_cup.church('church_group_reassign',jsonb_build_object('group',legacy_group,'church',ch,'code',left(coord::text,12),'reason','Regularização de grupo antigo'));
 if not exists (select 1 from public.reading_groups g join lab_cup.teams t on t.group_id=g.id
   where g.id=legacy_group and g.owner_id=e and t.church_id=ch) then raise exception 'Regularização do grupo antigo não persistiu'; end if;
 insert into public.lab_game_runs(user_id,started_on,status,completed_days) values(d,lab_cup.today(),'active',1);
 insert into lab_cup.season_seals(series,context_id,starts) values('cup',ch,lab_cup.today());
 insert into lab_cup.season_results(series,context_id,starts,entity_id,position,score) values('cup',ch,lab_cup.today(),group_a,1,50);
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform lab_cup.church('church_group_archive',jsonb_build_object('group',group_a,'reason','Turma encerrada'));
 if not exists(select 1 from public.reading_groups where id=group_a and archived_at is not null and not competition_opt_in)
    or exists(select 1 from public.reading_group_members where group_id=group_a)
    or exists(select 1 from public.reading_group_invites where group_id=group_a)
    or exists(select 1 from lab_cup.gc_links where group_id=group_a)
    or exists(select 1 from lab_cup.teams where group_id=group_a)
    or not exists(select 1 from lab_cup.archived_group_members where group_id=group_a and user_id=d)
    or not exists(select 1 from public.lab_game_runs where user_id=d and completed_days=1)
    or not exists(select 1 from lab_cup.season_results where entity_id=group_a and score=50)
    or not exists(select 1 from lab_cup.group_lifecycle_log where group_id=group_a and actor_id=a and action='archive' and reason='Turma encerrada')
 then raise exception 'Arquivamento de grupo não preservou resultados ou deixou vínculos ativos'; end if;
 perform lab_cup.church('church_home','{}');
 perform set_config('request.jwt.claim.sub','',true);
end
$test$;

rollback;

\echo cup_dashboard.sql
begin;
-- Run only on the disposable Supabase DB within the runner's rollback.
do $test_dashboard$
declare
 pastor uuid:=gen_random_uuid(); coordinator uuid:=gen_random_uuid(); reader_id uuid:=gen_random_uuid(); reader_two uuid:=gen_random_uuid();
 ch_id uuid:=gen_random_uuid(); ga uuid:=gen_random_uuid(); gb uuid:=gen_random_uuid();
 result jsonb; section_key text;
begin
 insert into auth.users(id) values(pastor),(coordinator),(reader_id),(reader_two);
 insert into lab_cup.players(user_id,alias,country)
 select u,'Painel '||left(u::text,8),'BR' from unnest(array[pastor,coordinator,reader_id,reader_two]) u;
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000002',ch_id,'Painel '||ch_id::text,true);
 insert into lab_cup.memberships(user_id,church_id,role)
 values (pastor,ch_id,'pastor'),(coordinator,ch_id,'coordinator'),(reader_id,ch_id,'member');
 insert into public.reading_groups(id,name,owner_id,competition_opt_in)
 values (ga,'Equipe A',pastor,true),(gb,'Equipe B',pastor,false);
 insert into lab_cup.teams(group_id,church_id,coordinator_id)
 values(ga,ch_id,coordinator),(gb,ch_id,null);
 insert into public.reading_group_members(group_id,user_id,role)
 values(ga,coordinator,'member'),(ga,reader_id,'member'),(gb,reader_two,'member') on conflict do nothing;
 insert into public.lab_game_runs(user_id,started_on,status,completed_days)
 values(reader_id,lab_cup.today(),'active',1);
 perform set_config('request.jwt.claim.sub',pastor::text,true);
 result:=lab_cup.dashboard('dashboard_home','{}');
 if result->>'members' is distinct from '4' or result->>'count' is distinct from '2'
    or result->>'league' is distinct from '1' or result#>>'{totals,today}' is distinct from '1'
    or result#>>'{totals,readings}' is distinct from '1' or result::text like '%'||reader_id::text||'%'
    or result::text like '%'||coordinator::text||'%' then
  raise exception 'Painel geral ou privacidade incorretos %',result;
 end if;
 select el->>'id' into strict section_key from jsonb_array_elements(result->'sectors') el where el->>'id'<>'none';
 result:=lab_cup.dashboard('dashboard_home',jsonb_build_object('church',ch_id,'coord',section_key));
 if result->>'count' is distinct from '1' or result#>>'{groups,0,id}' is distinct from ga::text then
  raise exception 'Filtro da coordenação incorreto %',result;
 end if;
 perform set_config('request.jwt.claim.sub',coordinator::text,true);
 result:=lab_cup.dashboard('dashboard_home',jsonb_build_object('group',gb));
 if result->>'count' is distinct from '0' or result->>'members' is distinct from '0' or result::text like '%Equipe B%' then
  raise exception 'O coordenador acessou um GC alheio';
 end if;
 update lab_cup.players set active=false where user_id=reader_id;
 result:=lab_cup.dashboard('dashboard_home',jsonb_build_object('group',ga));
 if result->>'totals' is not null or result->>'members' is distinct from '2' then
  raise exception 'Sujeitos não inscritos ou resultados de grupos pequenos no painel %',result;
 end if;
 perform set_config('request.jwt.claim.sub',reader_id::text,true);
 result:=lab_cup.dashboard('dashboard_home','{}');
 if result->'churches' is distinct from '[]'::jsonb or result->>'count' is distinct from '0' then
  raise exception 'Leitor comum acessou painel de gestão';
 end if;
end $test_dashboard$;

rollback;

\echo cup_duels.sql
begin;
-- Run in the disposable auth fixture. The quiz is scored only once, by the server.
do $duel_test$
declare
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
 church_a uuid:=gen_random_uuid(); church_b uuid:=gen_random_uuid();
 dt date:=lab_cup.today(); opponent uuid; g jsonb; game uuid; msg jsonb; choice int; vulnerable boolean;
 received_deadline timestamptz; fallback uuid;
begin
 if has_table_privilege('authenticated','lab_cup.matches','select') or
    has_function_privilege('authenticated','lab_cup.make_question(uuid,uuid,text[])','execute') then
  raise exception 'Duel answer keys must be private';
 end if;
 insert into auth.users(id) values(a),(b),(c),(d),(e),(f);
 insert into lab_cup.players(user_id,alias,country,state,city)
 select x,'Duelo '||left(x::text,8),'BR','PR','Cidade'||a::text from unnest(array[a,b,c,d,e,f]) x;
 insert into public.lab_game_runs(user_id,started_on,status,completed_days) values(a,dt,'active',1),(b,dt,'active',1);
 insert into public.lab_game_chapter_checks(run_id,day_number,chapter_id,read_on,confirmed_at)
 select r.id,1,'1:1',dt,now() from public.lab_game_runs r where r.user_id in (a,b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 select public_id into opponent from lab_cup.players where user_id=b;
 g:=lab_cup.duels('duel_offer',jsonb_build_object('opponent',opponent,'scope','city','period','day','start',dt));
 game:=(g->>'id')::uuid;
 if game is null or g->>'status'<>'offered' then raise exception 'Missing duel'; end if;
 perform set_config('request.jwt.claim.sub',c::text,true);
 vulnerable:=true;
 begin
  perform lab_cup.duels('duel_show',jsonb_build_object('id',game));
 exception when raise_exception then vulnerable:=false;
 end;
 if vulnerable then raise exception 'Unrelated player saw duel'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if jsonb_array_length(public.lab_cup('duel_home','{}')->'games')<>1 then raise exception 'Inbox missing';end if;
 g:=lab_cup.duels('duel_accept',jsonb_build_object('id',game));
 if g->>'status'<>'playing' or (g->'question') ?| array['why','answer'] or jsonb_array_length(g->'question'->'options')<>4 then
  raise exception 'Invalid duel state, or leaked answer';
 end if;
 received_deadline:=(g->>'expires')::timestamptz;
 if received_deadline<clock_timestamp()+interval '28 seconds'
    or received_deadline>clock_timestamp()+interval '30 seconds' then
  raise exception 'Server deadline is not 30 seconds';
 end if;
 -- Correct answers advance to another timed round.
 select (question->>'answer')::int into choice from lab_cup.matches where id=game;
 msg:=jsonb_build_object('id',game,'key',g->'question'->>'key','pick',choice);
 g:=lab_cup.duels('duel_answer',msg);
 if g->>'status'<>'waiting' or g->>'question' is not null then raise exception 'Early reveal'; end if;
 vulnerable:=true;
 begin
  perform lab_cup.duels('duel_answer',msg);
 exception when raise_exception then vulnerable:=false;
 end;
 if vulnerable then raise exception 'Repeated answer accepted'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 g:=lab_cup.duels('duel_answer',msg);
 if (g->>'round')::int<>2 or (g->>'expires')::timestamptz<received_deadline then
  raise exception 'Two correct responses must start a fresh round';
 end if;
 -- If both are wrong, the first wrong answer committed by the server loses.
 select ((question->>'answer')::int+1)%4 into choice from lab_cup.matches where id=game;
 msg:=jsonb_build_object('id',game,'key',g->'question'->>'key','pick',choice);
 g:=lab_cup.duels('duel_answer',msg);
 if g->>'status'<>'waiting' then raise exception 'Must wait for second submission'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 g:=lab_cup.duels('duel_answer',msg);
 if g->>'status'<>'done' or g->>'reason'<>'first_error' or g->>'won'<>'true' then
  raise exception 'First wrong answer did not lose: %',g;
 end if;
 if not exists(select 1 from lab_cup.duel_wins where winner=b and loser=a and scope='city') then raise exception 'Winner not recorded'; end if;
 if (select count(*)<>count(distinct place) from lab_cup.board('city','day',null,dt)) then raise exception 'Duplicate individual standing'; end if;

 -- If only one person answers, even a wrong answer beats a no-show.
 perform set_config('request.jwt.claim.sub',a::text,true);
 g:=lab_cup.duels('duel_offer',jsonb_build_object('opponent',opponent,'scope','state','period','day','start',dt));
 game:=(g->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 g:=lab_cup.duels('duel_accept',jsonb_build_object('id',game));
 select ((question->>'answer')::int+1)%4 into choice from lab_cup.matches where id=game;
 msg:=jsonb_build_object('id',game,'key',g->'question'->>'key','pick',choice);
 perform lab_cup.duels('duel_answer',msg);
 update lab_cup.matches set expires_at=clock_timestamp()-interval '1 second' where id=game;
 perform set_config('request.jwt.claim.sub',a::text,true);
 g:=lab_cup.duels('duel_answer',msg);
 if g->>'reason'<>'timeout' or g->>'won'<>'false' then raise exception 'Late answer won: %',g; end if;
 if not exists(select 1 from lab_cup.duel_wins where winner=b and loser=a and scope='state') then
  raise exception 'Wrong answer should win when the opponent does not respond';
 end if;

 -- A guest can cede the result without playing.
 g:=lab_cup.duels('duel_offer',jsonb_build_object('opponent',opponent,'scope','country','period','day','start',dt));
 game:=(g->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 g:=lab_cup.duels('duel_decline',jsonb_build_object('id',game));
 if g->>'reason'<>'forfeit' or g->>'won'<>'false' then raise exception 'Decline did not cede victory: %',g; end if;

 -- If neither answers, the next ranking read settles by the pre-round standing.
 perform set_config('request.jwt.claim.sub',a::text,true);
 g:=lab_cup.duels('duel_offer',jsonb_build_object('opponent',opponent,'scope','world','period','day','start',dt));
 game:=(g->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform lab_cup.duels('duel_accept',jsonb_build_object('id',game));
 update lab_cup.matches set expires_at=clock_timestamp()-interval '1 second' where id=game returning fallback_winner into fallback;
 perform public.lab_cup('board','{"scope":"world","period":"day"}');
 if not exists(select 1 from lab_cup.matches where id=game and winner=fallback and result_reason='standing') then
  raise exception 'Absent duel did not reconcile when loading classification';
 end if;

 -- Only approved representatives may challenge an equally scored church.
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000003',church_a,'Igreja Duelo A '||church_a,true),('10000000000004',church_b,'Igreja Duelo B '||church_b,true);
 insert into lab_cup.memberships(user_id,church_id,role)
 values (a,church_a,'pastor'),(c,church_a,'member'),(d,church_a,'member'),
        (b,church_b,'pastor'),(e,church_b,'member'),(f,church_b,'member');
 perform set_config('request.jwt.claim.sub',a::text,true);
 g:=public.lab_cup('board','{"scope":"churches","period":"day"}');
 if not exists(select 1 from jsonb_array_elements(g->'entries') x
  where x->>'opponent'=church_b::text and x->>'source'=church_a::text) then
  raise exception 'Collective challenge missing from the ranking: %',g;
 end if;
 g:=lab_cup.duels('duel_offer',jsonb_build_object('opponent',church_b,'source',church_a,'scope','churches','period','day','start',dt));
 game:=(g->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 g:=lab_cup.duels('duel_decline',jsonb_build_object('id',game));
 if g->>'reason'<>'forfeit' or not exists(select 1 from lab_cup.team_duel_wins where match_id=game and winner_entity=church_a) then
  raise exception 'Collective result was not recorded: %',g;
 end if;
 if (select count(*)<>count(distinct place) from lab_cup.board('churches','day',null,dt)) then raise exception 'Duplicate collective standing'; end if;

 for i in 1..5 loop
  g:=lab_cup.duels('duel_quiz','{}');
  if (g->'question') ?| array['why','answer'] then raise exception 'Quiz key leak'; end if;
  select (question->>'answer')::int into choice from lab_cup.quiz_sessions where user_id=b and day=dt;
  g:=lab_cup.duels('duel_mark',jsonb_build_object('pick',choice,'key',g->'question'->>'key'));
 end loop;
 if not exists(select 1 from lab_cup.quiz_results where user_id=b and day=dt and correct=5) then raise exception 'Invalid quiz total'; end if;
end $duel_test$;

rollback;

\echo cup_points.sql
begin;
-- Isolated SQL smoke test only. The parent runner opens and rolls back a transaction.
do $test_points$
declare
 d date:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date-3;
 tm timestamptz:=(d::timestamp+interval '12 hours') at time zone 'America/Sao_Paulo';
 a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); extra uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); church uuid:=gen_random_uuid(); va uuid:=gen_random_uuid(); vb uuid:=gen_random_uuid();
 video_code text; study_code text; row1 record; row2 record;
begin
 if has_function_privilege('authenticated','lab_cup.daily(date,date)','execute')
    or has_function_privilege('anon','lab_cup.collective(date,date,text)','execute')
    or has_table_privilege('authenticated','lab_cup.slots','select')
 then raise exception 'raw scoring should be private'; end if;
 insert into auth.users(id) values (a),(b),(c),(extra);
 insert into lab_cup.players(user_id,alias,country,state,city,joined_at,active)
 select u,'Pontos '||left(u::text,8),'BR','PR','Maringá',tm-interval '10 days',true
 from unnest(array[a,b,c,extra]) u;
 insert into public.reading_groups(id,name,owner_id,competition_opt_in)
 values(g,'Pontos CI',a,true);
 insert into public.reading_group_members(group_id,user_id,role,joined_at)
 values(g,a,'leader',tm),(g,b,'member',tm),(g,c,'member',tm)
 on conflict(group_id,user_id) do update set joined_at=excluded.joined_at;
 insert into lab_cup.churches(cnpj,id,name,verified) values ('10000000000005',church,'Pontos '||church::text,true);
 insert into lab_cup.memberships(user_id,church_id,role,joined_at)
 values (a,church,'pastor',tm),(b,church,'member',tm),(c,church,'member',tm);
 insert into public.lab_game_runs(user_id,started_on,status,completed_days,finished_on)
 values(a,d,'failed',1,d+1),(c,d+1,'failed',0,d+2);
 insert into public.lab_v2_runs(id,user_id,plan_length,status,started_at,finished_at)
 values (va,a,365,'failed',tm-interval '1 hour',tm+interval '52 hours'),
        (vb,b,365,'failed',tm-interval '26 hours',tm+interval '1 hour');
 insert into public.lab_v2_stages(run_id,day_number,activated_at,completed_at,late_penalty)
 values (va,1,tm-interval '1 hour',tm,0),(va,2,tm+interval '23 hours',tm+interval '48 hours',3),
        (vb,1,tm-interval '25 hours',tm,3);
 select video_key into video_code from public.lab_game_video_resources limit 1;
 select study_key into study_code from public.lab_v2_study_catalog limit 1;
 if video_code is null or study_code is null then raise exception 'Test requires one seeded study and video'; end if;
 insert into public.lab_v2_video_rewards(run_id,video_key,confirmed_at,awarded_xp) values(va,video_code,tm,5);
 insert into public.lab_game_video_rewards(user_id,video_key,confirmed_at,awarded_xp) values(a,video_code,tm,5);
 insert into public.lab_v2_study_rewards(run_id,study_key,study_unit_key,confirmed_at,awarded_xp)
 values(va,study_code,'fixture:cup-points-01',tm,15);
 insert into lab_cup.quiz_results(user_id,day,correct) values (a,d,5),(b,d,3);
 select * into strict row1 from lab_cup.daily(d,d) s where s.user_id=a;
 select * into strict row2 from lab_cup.daily(d,d) s where s.user_id=b;
 if row1.points<>180 or row1.on_time<>1 or row1.video<>1 or row2.points<>115 or row2.on_time<>0 then
   raise exception 'Expected complete and late days, received %, %',row1,row2;
 end if;
 if exists (select 1 from lab_cup.daily(d+1,d+1) s where s.user_id in(a,b,c)) then
   raise exception 'Partial or out-of-window days must not count'; end if;
 select * into strict row1 from lab_cup.collective(d,d,'gc') s where s.entity_id=g;
 select * into strict row2 from lab_cup.collective(d,d,'church') s where s.entity_id=church;
 if row1.members<>3 or row1.readers<>2 or row1.participation<>66.67 or row1.streak<>66.67 or row1.accuracy<>53.33 or row1.studies<>33.33
   or row1.score<>61.33 or row1.score<>row2.score then raise exception 'Team weights mismatch %, %',row1,row2; end if;
 insert into public.reading_group_members(group_id,user_id,role,joined_at) values(g,extra,'member',tm);
 select * into strict row1 from lab_cup.collective(d,d+2,'gc') s where s.entity_id=g;
 if row1.members<>3 or row1.participation<>33.33 or row1.streak<>22.22 then
   raise exception 'Opening roster or interrupted streak mismatch %',row1; end if;
 select * into strict row1 from lab_cup.collective(lab_cup.start_day('all',d),d+2,'gc') s where s.entity_id=g;
 if row1.members<>4 or row1.participation<>25 then
   raise exception 'Lifetime board should remain open for new members %',row1; end if;
 update lab_cup.players set active=false where user_id=a;
 select * into strict row1 from lab_cup.collective(d,d,'gc') s where s.entity_id=g;
 if row1.members<>2 or row1.readers<>1 or row1.participation<>33.33 then
   raise exception 'Opt out did not remove scores, or silently improved denominator %',row1; end if;
end
$test_points$;

rollback;

\echo cup_scale.sql
begin;
-- Disposable DB only. Validate the last mobile page for a large church and a GC of 40.
do $scale$
declare
 manager_id uuid:=gen_random_uuid(); church_key uuid:=gen_random_uuid(); first_gc uuid;
 reader_ids uuid[]; payload jsonb; denied boolean:=false;
begin
 insert into auth.users(id) values(manager_id);
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000006',church_key,'Igreja teste de escala',true);
 insert into lab_cup.memberships(user_id,church_id,role) values(manager_id,church_key,'pastor');
 perform set_config('request.jwt.claim.sub',manager_id::text,true);
 select jsonb_build_object('hierarchy','{"leader":"Rosa Silva","president":"Pastor Teste"}'::jsonb,'names',jsonb_agg('Grupo '||lpad(i::text,3,'0'))) into payload from generate_series(1,250) i;
 begin
  perform public.lab_cup('church_create',payload||jsonb_build_object('names',(payload->'names')||'["Grupo 251"]'::jsonb));
 exception when raise_exception then denied:=true;
 end;
 if not denied then raise exception 'Batch limit missing'; end if;
 perform public.lab_cup('church_create',payload);
 if (select count(*) from lab_cup.managed_groups())<>250 then raise exception 'Missing managed teams'; end if;
 update public.reading_groups set competition_opt_in=true where owner_id=manager_id;
 select id into strict first_gc from public.reading_groups where owner_id=manager_id and name='Grupo 001';
 select array_agg(gen_random_uuid()) into reader_ids from generate_series(1,787);
 insert into auth.users(id) select unnest(reader_ids);
 insert into lab_cup.players(user_id,alias,country) select u,'Leitor '||ord,'BR' from unnest(reader_ids) with ordinality as r(u,ord);
 insert into public.reading_group_members(group_id,user_id,role)
 select g.id,r.u,'member' from unnest(reader_ids) with ordinality as r(u,ord)
 join public.reading_groups g on g.owner_id=manager_id
 and g.name='Grupo '||lpad((case when ord<=40 then 1 else 2+(ord-41)/3 end)::text,3,'0');
 insert into public.lab_game_runs(user_id,started_on,status,completed_days)
 values(reader_ids[1],lab_cup.today(),'active',1);
 payload:=public.lab_cup('board',jsonb_build_object('scope','church_teams','period','month','context',church_key,'page',62,'size',4));
 if payload->>'total' is distinct from '250' or jsonb_array_length(payload->'entries')<>2
 or payload#>>'{entries,1,name}' is distinct from 'Grupo 250' then raise exception 'Large league last page %',payload; end if;
 perform set_config('request.jwt.claim.sub',reader_ids[1]::text,true);
 payload:=public.lab_cup('board',jsonb_build_object('scope','gc','period','month','context',first_gc,'page',9,'size',4));
 if payload->>'total' is distinct from '40' or jsonb_array_length(payload->'entries')<>4 or payload#>>'{mine,place}' is distinct from '1'
 or payload#>>'{mine,page}' is distinct from '0' then raise exception 'Wrong GC placement %',payload; end if;
end $scale$;

rollback;


\echo reader_social.sql
begin;
do $social_test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
  a_public uuid; b_public uuid; chat uuid; shared_gc uuid; request_key uuid:=gen_random_uuid();
  message_id uuid; settings jsonb; result jsonb;
  chat_on jsonb:='{"show_activity":true,"show_community":false,"allow_chat":true,"adult_confirmed":true}';
begin
  insert into auth.users(id) values(a),(b),(outsider);
  insert into lab_cup.players(user_id,alias,country)
    values(a,'Leitura Social A','BR'),(b,'Leitura Social B','BR'),(outsider,'Leitura Social C','BR');
  select public_id into a_public from lab_cup.players where user_id=a;
  select public_id into b_public from lab_cup.players where user_id=b;
  if has_function_privilege('anon','public.lab_reader_social(text,jsonb)','execute')
    or has_table_privilege('authenticated','lab_cup.reader_messages','select') then
    raise exception 'Permissão social fora do RPC';
  end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  settings:=public.lab_reader_social('settings','{}');
  if settings->>'show_activity'<>'false' or settings->>'show_community'<>'false' or settings->>'allow_chat'<>'false' then
    raise exception 'Preferências devem ser privadas por padrão';
  end if;
  result:=public.lab_reader_social('profile',jsonb_build_object('player',b_public));
  if result ? 'best' or result ? 'user_id' or result->>'can_invite'<>'false' then
    raise exception 'Perfil expõe dados sem consentimento';
  end if;
  begin
    perform public.lab_reader_social('save_settings',chat_on-'adult_confirmed');
    raise exception 'Confirmação etária obrigatória';
  exception when raise_exception then
    if sqlerrm<>'Confirme que você tem 18 anos ou mais.' then raise; end if;
  end;
  perform public.lab_reader_social('save_settings',chat_on);

  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.lab_reader_social('save_settings',chat_on);
  result:=public.lab_reader_social('profile',jsonb_build_object('player',a_public));
  if result ? 'best' or result ? 'church' or result->>'can_invite'<>'true' then
    raise exception 'Desempenho apareceu fora do grupo compartilhado';
  end if;
  insert into public.reading_groups(name,owner_id,independent_open) values('GC Privado Social',a,true) returning id into shared_gc;
  insert into public.reading_group_members(group_id,user_id,role) values(shared_gc,b,'member');
  result:=public.lab_reader_social('profile',jsonb_build_object('player',a_public));
  if not (result ? 'best') or result ? 'group' or result ? 'church' then
    raise exception 'Perfil social com grupo em comum deveria mostrar atividade autorizada sem afiliação';
  end if;

  perform set_config('request.jwt.claim.sub',a::text,true);
  perform public.lab_reader_social('invite',jsonb_build_object('player',b_public));
  result:=public.lab_reader_social('inbox','{}');
  chat:=(result#>>'{conversations,0,id}')::uuid;
  if chat is null or result#>>'{conversations,0,status}'<>'pending' then
    raise exception 'Convite didático não foi criado';
  end if;
  begin
    perform public.lab_reader_social('send',jsonb_build_object('id',chat,'request_id',request_key,'body','Oi'));
    raise exception 'Envio sem aceite';
  exception when raise_exception then
    if sqlerrm<>'Conversa indisponível.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',outsider::text,true);
  begin
    perform public.lab_reader_social('thread',jsonb_build_object('id',chat));
    raise exception 'Conversa acessada por terceiro';
  exception when raise_exception then
    if sqlerrm<>'Conversa indisponível.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.lab_reader_social('accept',jsonb_build_object('id',chat));
  result:=public.lab_reader_social('send',jsonb_build_object('id',chat,'request_id',request_key,'body','Qual foi sua leitura de hoje?'));
  message_id:=(result->>'id')::uuid;
  result:=public.lab_reader_social('send',jsonb_build_object('id',chat,'request_id',request_key,'body','Qual foi sua leitura de hoje?'));
  if (result->>'id')::uuid is distinct from message_id then raise exception 'Reenvio duplicou mensagem'; end if;

  perform set_config('request.jwt.claim.sub',a::text,true);
  result:=public.lab_reader_social('thread',jsonb_build_object('id',chat));
  if jsonb_array_length(result->'messages')<>1 or result#>>'{messages,0,mine}'<>'false' then
    raise exception 'Mensagem aceita indisponível no outro aparelho';
  end if;
  perform public.lab_reader_social('block',jsonb_build_object('player',b_public));
  if jsonb_array_length(public.lab_reader_social('inbox','{}')->'conversations')<>0 then
    raise exception 'Bloqueio não encerrou a conversa';
  end if;
  perform public.lab_reader_social('unblock',jsonb_build_object('player',b_public));
  if jsonb_array_length(public.lab_reader_social('inbox','{}')->'conversations')<>0 then
    raise exception 'Desbloqueio reabriu conversa sem aceite';
  end if;
end
$social_test$;
rollback;

\echo reading_communities.sql
begin;
do $communities$
declare
 pastor_id uuid:=gen_random_uuid(); member_id uuid:=gen_random_uuid(); guest_id uuid:=gen_random_uuid();
 leader_handle uuid; church_id uuid; second_id uuid; primary_group uuid; second_group uuid;
 independent_group uuid; other_group uuid; invite uuid; result jsonb;
begin
 insert into auth.users(id) values(pastor_id),(member_id),(guest_id);
 insert into lab_cup.churches(cnpj,name,city,state,neighborhood,pastor,verified) values('10000000000007','Centro de Leitura','Maringá','PR','Centro','Pastor Teste',true) returning id into church_id;
 insert into lab_cup.churches(cnpj,name,city,state,neighborhood,pastor,verified) values('10000000000008','Igreja vizinha','Maringá','PR','Centro','Pastor Exemplo',true) returning id into second_id;
 insert into lab_cup.memberships(user_id,church_id,label,role,available) values
  (pastor_id,church_id,'Pastor Teste','pastor',false),(member_id,church_id,'Membro Teste','member',true);
 select handle into leader_handle from lab_cup.memberships where user_id=member_id;
 perform set_config('request.jwt.claim.sub',guest_id::text,true);
 if jsonb_array_length(public.lab_cup('church_find','{"name":"maringa centro de leitura"}'))<>1 then raise exception 'Busca por nome e cidade'; end if;
 independent_group:=(public.lab_cup('church_create_reading_group','{"name":"Connect Teste","linked":false}')->>'id')::uuid;
 other_group:=(public.lab_cup('church_create_reading_group','{"name":"Amigos Teste","linked":false}')->>'id')::uuid;
 if (select count(*) from public.reading_group_members where user_id=guest_id)<>2 then raise exception 'Grupos independentes múltiplos'; end if;
 begin
  perform public.lab_cup('church_create_reading_group','{"name":"Grupo sem autorização","linked":true,"hierarchy":{"leader":"Líder Teste","president":"Pastor Teste"}}');
  raise exception 'Criação de grupo de igreja sem função';
 exception when raise_exception then
  if sqlerrm<>'Entre em uma igreja verificada para criar um grupo vinculado.' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 primary_group:=(public.lab_cup('church_create_reading_group','{"name":"O Caminho Teste","linked":true,"hierarchy":{"leader":"Líder Teste","president":"Pastor Teste"}}')->>'id')::uuid;
 insert into public.reading_groups(name,owner_id) values('Outro grupo da igreja',pastor_id) returning id into second_group;
 insert into lab_cup.teams(group_id,church_id) values(second_group,church_id);
 invite:=(public.lab_cup('church_invite',jsonb_build_object('group',primary_group))->>'token')::uuid;
 perform set_config('request.jwt.claim.sub',guest_id::text,true);
 result:=public.lab_cup('church_accept',jsonb_build_object('token',invite));
 if result->>'request_state' is distinct from 'pending'
 or (select count(*) from public.reading_group_members where user_id=guest_id)<>2 then raise exception 'Convite não aguardou aprovação'; end if;
 if exists(select 1 from lab_cup.memberships where user_id=guest_id) then raise exception 'Convite atribuiu igreja ao convidado'; end if;
 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',primary_group,'reader',guest_id,'approve',true));
 perform set_config('request.jwt.claim.sub',guest_id::text,true);
 if (select count(*) from public.reading_group_members where user_id=guest_id)<>3 then raise exception 'Grupo vinculado e independentes'; end if;
 begin
  insert into public.reading_group_members(group_id,user_id,role) values(second_group,guest_id,'member');
  raise exception 'Segundo grupo vinculado aceito';
 exception when raise_exception then
  if sqlerrm<>'Você já participa de um grupo de igreja. Saia dele antes de entrar em outro.' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 result:=public.lab_cup('church_accept',jsonb_build_object('token',invite));
 if result->>'request_state' is distinct from 'pending'
 or exists(select 1 from public.reading_group_members where group_id=primary_group and user_id=member_id) then raise exception 'Futuro colíder entrou sem aprovação'; end if;
 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',primary_group,'reader',member_id,'approve',true));
 perform public.lab_cup('church_coleader',jsonb_build_object('group',primary_group,'target',leader_handle));
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 if not lab_cup.is_group_coleader(primary_group,member_id) then raise exception 'Co-liderança ausente'; end if;
 result:=public.lab_cup('church_invite',jsonb_build_object('group',primary_group));
 if result->>'token' is null then raise exception 'Co-líder sem convite'; end if;
 if (select owner_id from public.reading_groups where id=primary_group)<>pastor_id then raise exception 'Co-liderança substituiu titular'; end if;
 perform set_config('request.jwt.claim.sub',guest_id::text,true);
 result:=public.lab_cup('church_home','{}');
 if jsonb_array_length(result->'joined_groups')<>3 then raise exception 'Vínculos do leitor incompletos'; end if;
end
$communities$;
rollback;

\echo church_registration.sql
begin;
do $church_registration$
declare
 creator uuid:=gen_random_uuid(); successor uuid:=gen_random_uuid(); helper uuid:=gen_random_uuid();
 actor uuid:=gen_random_uuid(); another uuid:=gen_random_uuid();
 church_key uuid; member_handle text; result jsonb; group_result jsonb;
 input jsonb:='{"name":"CIA Maringá teste","label":"Administrador Teste","city":"Maringá","state":"PR","neighborhood":"Centro","pastor":"Pastor Teste","address":"","consent":true}';
begin
 insert into auth.users(id,raw_app_meta_data) values(creator,'{}'),(successor,'{}'),(helper,'{}'),(another,'{}'),(actor,'{"labgame_orchestrator_admin":true}');
 perform set_config('request.jwt.claim.sub',creator::text,true);
 perform public.lab_cup('church_request',input-'consent');
 result:=public.lab_cup('church_home','{}');
 if result->>'pending_registration' is distinct from 'true' then raise exception 'O cadastro antigo não foi reconhecido'; end if;
 begin
  perform public.lab_cup('church_register_pending','{"consent":true}');
  raise exception 'Cadastro sem CNPJ aceito';
 exception when raise_exception then if sqlerrm<>'Abra Grupos e vincule a igreja pelo CNPJ.' then raise; end if; end;
 insert into lab_cup.churches(cnpj,name,city,state,neighborhood,verified) values('10000000000020','CIA Maringá teste','Maringá','PR','Centro',true) returning id into church_key;
 insert into lab_cup.memberships(user_id,church_id,role) values(creator,church_key,'pastor');
 insert into lab_cup.church_administrators(church_id,administrator) values(church_key,creator);
 if jsonb_array_length(public.lab_cup('church_find','{"name":"cia maringa teste"}'))<>1
   or public.lab_cup('church_home','{}')->>'responsible' is distinct from 'true' then
   raise exception 'Cadastro e administração deveriam ser imediatos';
 end if;
 group_result:=public.lab_cup('church_create_reading_group','{"name":"Caminho do Teste","linked":true,"hierarchy":{"leader":"Líder Teste","president":"Pastor Teste"}}');
 if (select owner_id from public.reading_groups where id=(group_result->>'id')::uuid) is distinct from creator then
   raise exception 'O criador deveria administrar o grupo';
 end if;
 begin
   perform public.lab_cup('church_leave','{}');
   raise exception 'O administrador saiu sem transferência';
 exception when raise_exception then
   if sqlerrm<>'O suporte precisa transferir a administração antes que você saia da igreja no app.' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',another::text,true);
 begin
   perform public.lab_cup('church_register',input || '{"name":"CIA MARINGA TESTE","pastor":"Outro Pastor"}');
   raise exception 'O cadastro duplicado foi aceito';
 exception when raise_exception then
   if sqlerrm<>'Abra Grupos e vincule a igreja pelo CNPJ.' then raise; end if;
 end;
 insert into lab_cup.memberships(church_id,user_id,label,role,available) values(church_key,successor,'Sucessor Teste','member',true)
  returning left(handle::text,12) into member_handle;
 insert into lab_cup.memberships(church_id,user_id,label,role) values(church_key,helper,'Outro Leitor','member');
 perform set_config('request.jwt.claim.sub',helper::text,true);
 begin
   perform public.lab_cup('church_admin_transfer',jsonb_build_object('church',church_key,'code',member_handle,'reason','Documentação conferida','verified',true));
   raise exception 'Transferência sem permissão';
 exception when raise_exception then
   if sqlerrm<>'Transferência restrita ao suporte LABGAME.' then raise; end if;
 end;
 if jsonb_array_length(public.lab_cup('church_my_groups','{}'))<>0 then raise exception 'Grupos de terceiros expostos'; end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform public.lab_cup('church_admin_transfer',jsonb_build_object('church',church_key,'code',member_handle,'reason','Documentação conferida','verified',true));
 perform set_config('request.jwt.claim.sub',successor::text,true);
 if public.lab_cup('church_home','{}')->>'responsible' is distinct from 'true' then raise exception 'Transferência não apareceu na conta'; end if;
 if (select role from lab_cup.memberships where user_id=creator)<>'leader' then raise exception 'O antigo responsável perdeu seu grupo'; end if;
end
$church_registration$;
rollback;

\echo existing_group_church_link.sql
begin;
do $existing_group_church_link$
declare
 pastor_id uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); guest_id uuid:=gen_random_uuid();
 church_id uuid; old_group uuid; pastor_group uuid; request_id uuid; response jsonb;
begin
 insert into auth.users(id,raw_app_meta_data) values(pastor_id,'{}'),(owner_id,'{}'),(guest_id,'{}');
 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 insert into lab_cup.churches(cnpj,name,city,state,neighborhood,verified) values('10000000000021','Centro Internacional de Avivamento','Maringá','PR','Centro',true) returning id into church_id;
 insert into lab_cup.memberships(user_id,church_id,role) values(pastor_id,church_id,'pastor');
 insert into lab_cup.memberships(user_id,church_id,role,label) values(owner_id,church_id,'member','Líder do Caminho');
 response:=public.lab_cup('church_find','{"name":"CIA Maringa"}');
 if response->0->>'id' is distinct from church_id::text then raise exception 'Busca por sigla falhou: %',response; end if;

 insert into public.reading_groups(name,owner_id) values('GC O Caminho',owner_id) returning id into old_group;
 insert into public.reading_group_members(group_id,user_id,role) values(old_group,owner_id,'leader'),(old_group,guest_id,'member')
 on conflict(group_id,user_id) do nothing;
 begin
  perform public.lab_cup('church_link',jsonb_build_object('group',old_group,'reason','Pedido sem consentimento do responsável'));
  raise exception 'Grupo de terceiro foi vinculado';
 exception when raise_exception then
  if sqlerrm<>'Somente o responsável pode vincular este grupo.' then raise; end if;
 end;

 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 response:=public.lab_cup('church_link',jsonb_build_object('group',old_group,'reason','Grupo da nossa igreja'));
 request_id:=(response->>'request')::uuid;
 if request_id is null or response->>'linked' is distinct from 'false'
   or (public.lab_cup('church_link',jsonb_build_object('group',old_group,'reason','Grupo da nossa igreja'))->>'request')::uuid is distinct from request_id then
  raise exception 'O grupo antigo deveria gerar um único pedido de vínculo';
 end if;
 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 if not (public.lab_cup('church_home','{}')->'links') @> jsonb_build_array(jsonb_build_object('id',request_id)) then
  raise exception 'A gestão da igreja não recebeu o pedido';
 end if;
 perform public.lab_cup('church_link_review',jsonb_build_object('target',request_id,'approve',true,'reason','Vínculo conferido com o responsável'));
 if not (public.lab_cup('church_home','{}')->'church_groups') @> jsonb_build_array(jsonb_build_object('id',old_group)) then
  raise exception 'Grupo vinculado não aparece na igreja';
 end if;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 if not public.lab_cup('church_my_groups','{}') @> jsonb_build_array(jsonb_build_object('id',old_group,'church','Centro Internacional de Avivamento','can_manage',true))
    or (select count(*) from public.reading_group_members m where m.group_id=old_group)<>2
    or (select g.owner_id from public.reading_groups g where g.id=old_group) is distinct from owner_id then
  raise exception 'Vínculo deveria preservar o grupo, a liderança e seus participantes';
 end if;

 perform set_config('request.jwt.claim.sub',pastor_id::text,true);
 response:=public.lab_cup('church_create_reading_group','{"name":"Grupo da gestão","linked":false}');
 pastor_group:=(response->>'id')::uuid;
 response:=public.lab_cup('church_link',jsonb_build_object('group',pastor_group,'reason','Grupo que eu administro'));
 if response->>'linked' is distinct from 'true' then raise exception 'Gestão não conseguiu vincular seu grupo'; end if;
end
$existing_group_church_link$;
rollback;

\echo group_entry_and_followup.sql
begin;
do $group_entry_and_followup$
declare
 gc uuid:=gen_random_uuid();
 leader_id uuid:=gen_random_uuid();
 newcomer uuid;
 actor uuid;
 n int;
 today date:=lab_cup.today();
 starts date:=today-7;
 board_before record;
 board_after record;
 local_score numeric;
 global_score numeric;
 result jsonb;
 newcomer_row jsonb;
begin
 insert into auth.users(id) values(leader_id);
 insert into public.reading_groups(id,owner_id,name,competition_opt_in,independent_open) values(gc,leader_id,'GC de Teste - 20 + 20',true,true);
 for n in 1..20 loop
  actor:=case when n=1 then leader_id else gen_random_uuid() end;
  if n<>1 then insert into auth.users(id) values(actor); end if;
  insert into public.reading_group_members(group_id,user_id,role,joined_at) values(gc,actor,case when n=1 then 'leader' else 'member' end,(today-12)::timestamp at time zone 'America/Sao_Paulo')
   on conflict(group_id,user_id) do update set joined_at=excluded.joined_at;
  insert into lab_cup.players(user_id,alias,country,joined_at) values(actor,'Original '||lpad(n::text,2,'0')||' '||left(gc::text,4),'BR',(today-12)::timestamp at time zone 'America/Sao_Paulo');
  if n=2 then
   insert into public.lab_game_runs(user_id,started_on,status,completed_days) values(actor,today-6,'active',7);
  end if;
 end loop;
 select * into strict board_before from lab_cup.collective(starts,today,'gc') where entity_id=gc;
 if board_before.members<>20 then raise exception 'Elenco inicial deveria ter 20 pessoas'; end if;

 for n in 1..20 loop
  actor:=gen_random_uuid();
  insert into auth.users(id) values(actor);
  insert into public.reading_group_members(group_id,user_id,role,joined_at) values(gc,actor,'member',(today-2)::timestamp at time zone 'America/Sao_Paulo');
  insert into lab_cup.players(user_id,alias,country,joined_at) values(actor,'Novo '||lpad(n::text,2,'0')||' '||left(gc::text,4),'BR',(today-2)::timestamp at time zone 'America/Sao_Paulo');
  if n=1 then
   newcomer:=actor;
   insert into public.lab_game_runs(user_id,started_on,status,completed_days) values(actor,today-6,'active',7);
  end if;
 end loop;
 select * into strict board_after from lab_cup.collective(starts,today,'gc') where entity_id=gc;
 if board_after.members<>20 or board_after.score<>board_before.score then
  raise exception 'Os 20 recém-chegados alteraram o elenco ou o placar já em disputa';
 end if;
 select * into strict board_after from lab_cup.collective(today,today,'gc') where entity_id=gc;
 if board_after.members<>40 then raise exception 'O próximo elenco deveria reunir todos os 40 inscritos'; end if;

 perform set_config('request.jwt.claim.sub',newcomer::text,true);
 select b.score into strict local_score from lab_cup.board('gc','all',gc,lab_cup.start_day('all',today)) b where b.entity_id=newcomer;
 select b.score into strict global_score from lab_cup.board('world','all',null,lab_cup.start_day('all',today)) b where b.entity_id=newcomer;
 if local_score<>360 or global_score<>840 then raise exception 'Pontuação indevida: GC %, Global %',local_score,global_score; end if;
 begin
  perform public.lab_cup('dashboard_group_readers',jsonb_build_object('group',gc));
  raise exception 'Um leitor comum abriu o acompanhamento de liderança';
 exception when raise_exception then
  if sqlerrm<>'Acesso restrito à liderança deste GC.' then raise; end if;
 end;

 perform set_config('request.jwt.claim.sub',leader_id::text,true);
 result:=public.lab_cup('dashboard_group_readers',jsonb_build_object('group',gc));
 select item into strict newcomer_row from jsonb_array_elements(result->'readers') item where item->>'name' ilike 'Novo 01 %';
 if result->>'members'<>'40' or result->>'shared'<>'40' or jsonb_array_length(result->'readers')<>10
   or newcomer_row->>'done'<>'3' or newcomer_row->>'possible'<>'3' then raise exception 'Acompanhamento não refletiu os dias disponíveis: %',result; end if;
 update lab_cup.players set active=false where user_id=newcomer;
 result:=public.lab_cup('dashboard_group_readers',jsonb_build_object('group',gc));
 if result->>'members'<>'40' or result->>'shared'<>'39' or result::text ilike '%Novo 01 %' then raise exception 'Acompanhamento expôs um leitor sem inscrição ativa'; end if;
end
$group_entry_and_followup$;
rollback;
