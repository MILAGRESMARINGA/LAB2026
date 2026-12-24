begin;
do $community$
declare
 c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid();
 l1 uuid:=gen_random_uuid(); l2 uuid:=gen_random_uuid(); l3 uuid:=gen_random_uuid();
 coleader uuid:=gen_random_uuid(); reader uuid:=gen_random_uuid();
 applicant uuid:=gen_random_uuid(); outsider uuid:=gen_random_uuid();
 g1 uuid:=gen_random_uuid(); g2 uuid:=gen_random_uuid(); g3 uuid:=gen_random_uuid();
 i1 uuid:=gen_random_uuid(); i2 uuid:=gen_random_uuid();
 invite uuid; second_invite uuid;
 run_id uuid;
 answer jsonb;
 hamilton text;
 anonymous_reader text;
 at_time timestamptz:=lab_cup.today()::timestamp at time zone 'America/Sao_Paulo';
begin
 insert into auth.users(id) values(l1),(l2),(l3),(coleader),(reader),(applicant),(outsider);
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000001',c1,'Igreja Teste Um',true),('10000000000002',c2,'Igreja Teste Dois',true);
 insert into lab_cup.memberships(user_id,church_id,role)
 values(l1,c1,'pastor'),(l2,c1,'leader'),(l3,c2,'leader'),(coleader,c1,'member');
 insert into public.reading_groups(id,name,owner_id,independent_open)
 values(g1,'GC Caminho',l1,false),(g2,'PG Esperança',l2,false),(g3,'GC Outra Igreja',l3,false),
       (i1,'Família Independente',l1,true),(i2,'Amigos Independentes',l3,true);
 insert into lab_cup.teams(group_id,church_id) values(g1,c1),(g2,c1),(g3,c2);
 insert into public.reading_group_members(group_id,user_id,role) values(g1,coleader,'member');
 insert into lab_cup.group_coleaders(group_id,user_id,assigned_by) values(g1,coleader,l1);

 perform set_config('request.jwt.claim.sub',coleader::text,true);
 answer:=public.lab_reading_community('mine');
 if not (answer @> '[{"role":"Colíder","can_invite":true}]') then raise exception 'Colíder sem convite: %',answer; end if;
 invite:=(public.lab_cup('church_invite',jsonb_build_object('group',g1))->>'token')::uuid;
 perform set_config('request.jwt.claim.sub',l2::text,true);
 second_invite:=(public.lab_cup('church_invite',jsonb_build_object('group',g2))->>'token')::uuid;
 perform set_config('request.jwt.claim.sub',reader::text,true);
 begin
  perform public.lab_cup('church_invite',jsonb_build_object('group',g1));
  raise exception 'Leitor criou convite';
 exception when raise_exception then
  if sqlerrm<>'Somente a liderança do grupo pode gerenciar convites.' then raise; end if;
 end;
 answer:=public.lab_reading_community('invite',jsonb_build_object('token',invite));
 if answer->>'name'<>'GC Caminho' or exists (select 1 from public.reading_group_members m where m.user_id=reader) then
  raise exception 'Prévia deveria mostrar o grupo e aguardar confirmação';
 end if;
 perform public.lab_reading_community('accept',jsonb_build_object('token',invite));
 answer:=public.lab_reading_community('accept',jsonb_build_object('token',invite));
 if answer->>'request_state' is distinct from 'pending'
 or exists(select 1 from public.reading_group_members where group_id=g1 and user_id=reader)
 or (select count(*) from lab_cup.reading_group_requests where group_id=g1 and user_id=reader and state='pending')<>1 then
  raise exception 'O link deve gerar apenas um pedido e aguardar aprovação';
 end if;
 perform set_config('request.jwt.claim.sub',coleader::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',g1,'reader',reader,'approve',true));
 if not exists(select 1 from public.reading_group_members where group_id=g1 and user_id=reader) then
  raise exception 'Colíder não aprovou a entrada por link';
 end if;
 perform set_config('request.jwt.claim.sub',reader::text,true);
 begin
  perform public.lab_reading_community('accept',jsonb_build_object('token',second_invite));
  raise exception 'Leitor entrou em dois grupos de igreja';
 exception when raise_exception then
  if sqlerrm<>'Você já participa de um grupo de igreja. Saia dele antes de entrar em outro.' then raise; end if;
 end;

 answer:=public.lab_reading_community('search','{"name":"esperanca igreja teste"}');
 if answer->0->>'name'<>'PG Esperança' then raise exception 'Busca sem acentuação falhou: %',answer; end if;
 perform public.lab_reading_community('request',jsonb_build_object('code',(select code from lab_cup.discovery_codes where group_id=i1),'group',i1));
 perform public.lab_reading_community('request',jsonb_build_object('code',(select code from lab_cup.discovery_codes where group_id=i2),'group',i2));
 begin
  perform public.lab_reading_community('requests',jsonb_build_object('group',i1));
  raise exception 'Leitor abriu pedidos de liderança';
 exception when raise_exception then
  if sqlerrm<>'Somente o líder e o colíder podem analisar pedidos.' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',l1::text,true);
 answer:=public.lab_reading_community('requests',jsonb_build_object('group',i1));
 if not (answer @> jsonb_build_array(jsonb_build_object('reader',reader))) then raise exception 'Pedido não apareceu'; end if;
 perform public.lab_reading_community('review',jsonb_build_object('group',i1,'reader',reader,'approve',true));
 perform set_config('request.jwt.claim.sub',l3::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',i2,'reader',reader,'approve',true));

 perform set_config('request.jwt.claim.sub',applicant::text,true);
 perform public.lab_reading_community('decline',jsonb_build_object('token',invite));
 answer:=public.lab_reading_community('accept',jsonb_build_object('token',invite));
 if answer->>'dismissed'<>'true' then raise exception 'Convite recusado reabriu'; end if;
 perform public.lab_reading_community('request',jsonb_build_object('group',g1));
 perform set_config('request.jwt.claim.sub',coleader::text,true);
 perform public.lab_reading_community('review',jsonb_build_object('group',g1,'reader',applicant,'approve',true));

 update public.reading_group_members set joined_at=at_time+interval '2 hour' where user_id=reader;
 insert into public.lab_v2_runs(user_id,plan_length,status,started_at) values(reader,365,'active',at_time) returning id into run_id;
 insert into public.lab_v2_stages(run_id,day_number,activated_at,completed_at,late_penalty)
 values(run_id,1,at_time-interval '25 hour',at_time+interval '1 hour',3);
 perform set_config('request.jwt.claim.sub',reader::text,true);
 answer:=public.lab_reading_community('board','{"period":"month"}');
 if answer->>'church'<>'Igreja Teste Um' or answer->>'total'<>'2' or answer->'mine'->>'points'<>'100' then
  raise exception 'Placar deveria mostrar apenas a igreja e a leitura com atraso: %',answer;
 end if;
 for answer in select public.lab_reading_community('my_points',jsonb_build_object('group',id)) from unnest(array[g1,i1,i2]) id loop
  if answer->>'points'<>'100' then raise exception 'O atraso deveria valer em todos os grupos: %',answer; end if;
 end loop;
 insert into public.lab_game_stats(user_id,display_name,leaderboard_opt_in) values
 (reader,'Leitor que autorizou',true),(applicant,'Leitor reservado',false);
 answer:=public.lab_reading_community('board','{"period":"month"}');
 if answer->>'my_group_id'<>g1::text or answer::text like '%Leitor que autorizou%' then
  raise exception 'O placar da igreja não deve devolver participantes: %',answer;
 end if;
 answer:=public.lab_reading_community('performance_group_board',jsonb_build_object('group',g1));
 if answer->>'total'<>'4' or answer->'entries'->0->>'points'<>'100'
   or answer->'entries'->0->>'name'<>'Leitor que autorizou' or (answer->'entries'->0) ? 'user_id' then
  raise exception 'Classificação individual ou preferência de privacidade incorreta: %',answer;
 end if;
 if public.lab_reading_community('group_board',jsonb_build_object('group',g1))->>'total'<>'1' then
  raise exception 'O placar de clientes anteriores precisa continuar filtrando o ranking';
 end if;
 hamilton:=answer->'entries'->0->>'reader';
 select e->>'reader' into anonymous_reader from jsonb_array_elements(answer->'entries') e where e->>'name'='Leitor reservado';
 if not exists(select from jsonb_array_elements(answer->'entries') e where e->>'reader'=anonymous_reader and e->>'points' is null)
 then raise exception 'Pontuação privada ficou visível'; end if;
 answer:=public.lab_reading_community('reader_performance',jsonb_build_object('group',g1,'reader',hamilton));
 if answer->>'score'<>'100' or answer->>'lives'<>'3' or answer->>'best'<>'1' then
  raise exception 'Painel pessoal incorreto: %',answer;
 end if;
 begin
  perform public.lab_reading_community('reader_performance',jsonb_build_object('group',g1,'reader',anonymous_reader));
  raise exception 'Desempenho de leitor reservado foi exibido';
 exception when raise_exception then
  if sqlerrm<>'Este leitor não compartilha o desempenho neste grupo.' then raise; end if;
 end;
 begin
  perform public.lab_reading_community('leader_visibility',jsonb_build_object('group',g1,'hidden',true));
  raise exception 'Leitor conseguiu usar configuração de liderança';
 exception when raise_exception then
  if sqlerrm<>'A opção pertence à liderança deste grupo.' then raise; end if;
 end;
 perform set_config('request.jwt.claim.sub',applicant::text,true);
 answer:=public.lab_reading_community('reader_performance',jsonb_build_object('group',g1,'reader',hamilton));
 if answer->>'mine'<>'false' or answer->>'score'<>'100' then raise exception 'Integrante comum não consultou o colega'; end if;
 perform set_config('request.jwt.claim.sub',coleader::text,true);
 insert into public.lab_game_runs(user_id,started_on,status,completed_days)
 values(coleader,lab_cup.today(),'active',1);
 perform public.lab_reading_community('leader_visibility',jsonb_build_object('group',g1,'hidden',true));
 answer:=public.lab_reading_community('performance_group_board',jsonb_build_object('group',g1));
 if answer->>'hidden'<>'true' or answer->>'can_hide'<>'true' or answer->>'total'<>'4' then
  raise exception 'Colíder deveria continuar na lista'; end if;
 answer:=public.lab_reading_community('my_points',jsonb_build_object('group',g1));
 if answer->>'points'<>'120' then raise exception 'Ocultar pontuação mudou os pontos pessoais: %',answer; end if;
 answer:=public.lab_reading_community('board');
 if answer->'mine'->>'points'<>'100' then raise exception 'O líder que ocultou pontos ainda pontuou pelo grupo: %',answer; end if;
 answer:=public.lab_reading_community('leadership_overview');
 if jsonb_array_length(answer)<>1 or answer->0->>'readers'<>'2' then raise exception 'Visão de liderança fora do escopo: %',answer; end if;
 answer:=public.lab_reading_community('leadership',jsonb_build_object('group',g1));
 if answer->>'member_count'<>'4' or answer->>'support'<>'2' then raise exception 'Acompanhamento incorreto: %',answer; end if;
 delete from public.reading_group_members where group_id=g1 and user_id=applicant;
 answer:=public.lab_reading_community('leadership',jsonb_build_object('group',g1));
 if answer->>'departures'<>'1' then raise exception 'Saída não registrada: %',answer; end if;

 perform set_config('request.jwt.claim.sub',l2::text,true);
 begin
  perform public.lab_reading_community('performance_group_board',jsonb_build_object('group',g1));
  raise exception 'Liderança de outro grupo leu a classificação privada';
 exception when raise_exception then
  if sqlerrm<>'Apenas integrantes podem ver a classificação deste grupo.' then raise; end if;
 end;
 answer:=public.lab_reading_community('board','{"period":"month"}');
 if answer->>'my_group_id'<>g2::text then raise exception 'Apenas o próprio grupo deve abrir'; end if;
 perform set_config('request.jwt.claim.sub',reader::text,true);
 update public.lab_v2_runs r set status='failed',finished_at=at_time+interval '2 hour' where r.id=run_id;
 answer:=public.lab_reading_community('board','{"period":"month"}');
 if answer->'mine'->>'points'<>'0' then raise exception 'A tentativa encerrada ainda pontuou: %',answer; end if;

 answer:=public.lab_reading_community('my_groups');
 if jsonb_array_length(answer)<>3 or not (answer @> jsonb_build_array(
  jsonb_build_object('id',g1,'is_member',true,'can_manage',false),
  jsonb_build_object('id',i1,'is_member',true,'can_manage',false),
  jsonb_build_object('id',i2,'is_member',true,'can_manage',false))) then
   raise exception 'O leitor deve ver seus três grupos sem gestão: %',answer;
 end if;
 perform set_config('request.jwt.claim.sub',l1::text,true);
 answer:=public.lab_reading_community('my_groups');
 if not (answer @> jsonb_build_array(
  jsonb_build_object('id',g1,'is_member',true,'can_manage',true,'can_invite',true),
  jsonb_build_object('id',g2,'is_member',false,'can_manage',true,'can_invite',false)))
  or answer @> jsonb_build_array(jsonb_build_object('id',g3)) then
   raise exception 'A gestão deve ficar limitada aos grupos pertinentes: %',answer;
 end if;

 perform set_config('request.jwt.claim.sub',outsider::text,true);
 answer:=public.lab_reading_community('board');
 if answer->>'church' is not null then raise exception 'Leitor de fora abriu o placar'; end if;
 if has_function_privilege('anon','public.lab_reading_community(text,jsonb)','execute')
  or has_table_privilege('authenticated','lab_cup.reading_group_requests','select') then
   raise exception 'Acesso direto concedido indevidamente';
 end if;
end
$community$;
rollback;
