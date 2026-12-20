-- Run against a disposable database with all migrations applied.
begin;
do $test$
declare
 readers uuid[]:=array(select gen_random_uuid() from generate_series(1,7));
 leader uuid:=readers[1];
 church_key uuid:=gen_random_uuid();
 group_key uuid;
 linked_group uuid;
 other_group uuid;
 group_data jsonb;
 report jsonb;
 request_result jsonb;
 active_run uuid;
 run_keep uuid;
 v2_run uuid;
 invite_token text;
 denied boolean;
 n integer;
begin
 if has_function_privilege('anon','public.lab_reading_community(text,jsonb)','execute')
    or has_table_privilege('authenticated','lab_cup.reading_group_hierarchy','select')
    or has_table_privilege('authenticated','lab_cup.group_coleaders','insert')
    or not (select relrowsecurity from pg_class where oid='lab_cup.reading_group_hierarchy'::regclass)
 then raise exception 'A área privada deve usar RLS e RPC autenticada'; end if;

 insert into auth.users(id) select unnest(readers);
 insert into public.lab_member_profiles(user_id,full_name)
 select r.id,'Leitor '||r.ord||' Sobrenome' from unnest(readers) with ordinality r(id,ord);
 perform set_config('request.jwt.claim.sub',leader::text,true);
 set local role authenticated;
 group_key:=(public.lab_cup('church_create_reading_group',
   '{"name":"Etapa C independente","linked":false,"hierarchy":{"advisor":"  Ana Silva ","church":"","leader":"Rosa Silva"}}')->>'id')::uuid;
 reset role;
 group_data:=jsonb_build_object('group',group_key,'code',(select code from lab_cup.discovery_codes where group_id=group_key));
 if not exists(select from public.reading_group_members m where (m.group_id,m.user_id,m.role)=(group_key,leader,'leader'))
 then raise exception 'O criador precisa virar líder sem se inscrever no ranking'; end if;

 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000001',church_key,'Igreja de Teste da Etapa C',true);
 insert into lab_cup.memberships(user_id,church_id,role,label) values(leader,church_key,'member','Rosa Silva');
 set local role authenticated;
 linked_group:=(public.lab_cup('church_create_reading_group','{"name":"Etapa C da igreja","linked":true,"hierarchy":{"leader":"Líder Teste","president":"Pastor Teste"}}')->>'id')::uuid;
 reset role;
 if not exists(select from lab_cup.teams t where (t.group_id,t.church_id)=(linked_group,church_key))
  then raise exception 'Membro comum de igreja verificada deve poder criar e liderar um grupo vinculado'; end if;
 if not (select a.owner_access from lab_cup.group_access(linked_group) a)
  then raise exception 'Líder vinculado não recebeu autorização de grupo'; end if;

 perform set_config('request.jwt.claim.sub',readers[7]::text,true);
 other_group:=(public.lab_cup('church_create_reading_group','{"name":"Etapa C alheio","linked":false}')->>'id')::uuid;
 denied:=false;
 begin perform public.lab_reading_community('dashboard',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Líder alheio acessou o painel'; end if;

 for n in 2..5 loop
  perform set_config('request.jwt.claim.sub',readers[n]::text,true);
  request_result:=public.lab_reading_community('request',group_data);
  if request_result->>'state' is distinct from 'pending' then raise exception 'Pedido não ficou pendente'; end if;
 end loop;
 perform set_config('request.jwt.claim.sub',readers[6]::text,true);
 perform public.lab_reading_community('request',group_data);
 perform set_config('request.jwt.claim.sub',leader::text,true);
 for n in 2..4 loop
  perform public.lab_reading_community('review',group_data||jsonb_build_object('reader',readers[n],'approve',true));
 end loop;
 perform public.lab_reading_community('review',group_data||jsonb_build_object('reader',readers[6],'approve',false));
 if exists(select from public.reading_group_members where (group_id,user_id)=(group_key,readers[6]))
 then raise exception 'Pedido recusado criou vínculo'; end if;
 update public.reading_group_members set joined_at=now()-interval '40 days' where group_id=group_key;

 -- Cinco cadastros e quatro leitores não bastam. Leituras antes da entrada
 -- futura do quinto leitor não entram no cálculo.
 for n in 1..5 loop
  insert into public.lab_game_stats(user_id,total_xp,total_completed_days) values(readers[n],44,1)
   on conflict(user_id) do update set total_xp=44,total_completed_days=1;
  insert into public.lab_game_runs(user_id,started_on,completed_days)
  values(readers[n],lab_cup.today()-2,1) returning id into active_run;
  insert into public.lab_game_chapter_checks(run_id,day_number,chapter_id,read_on,confirmed_at)
  values(active_run,1,'1:1',lab_cup.today()-2,now()-interval '2 days');
  if n=5 then run_keep:=active_run; end if;
 end loop;
 report:=public.lab_reading_community('dashboard',group_data);
 if (report->>'active')::int<>4 or (report->>'official')::boolean
  or report->'hierarchy' is distinct from '{"advisor":"Ana Silva","leader":"Rosa Silva"}'::jsonb
 then raise exception 'Critério em formação ou campos opcionais incorretos: %',report; end if;

 perform public.lab_reading_community('set_group_coleader',group_data||jsonb_build_object('reader',readers[2]));
 perform set_config('request.jwt.claim.sub',readers[2]::text,true);
 set local role authenticated;
 report:=public.lab_reading_community('dashboard',group_data);
 perform public.lab_reading_community('review',group_data||jsonb_build_object('reader',readers[5],'approve',true));
 invite_token:=public.lab_cup('church_invite',group_data)->>'token';
 reset role;
 if report->'members'->1->>'role'<>'Colíder' then raise exception 'Colíder de grupo independente não recebeu acesso'; end if;
 if invite_token is null or not exists(select from lab_cup.gc_links l where l.token::text=invite_token and l.group_id=group_key)
 then raise exception 'Colíder não conseguiu gerar um convite real'; end if;
 denied:=false;
 begin perform public.lab_reading_community('set_group_coleader',group_data||jsonb_build_object('reader',readers[3]));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Colíder alterou a própria delegação'; end if;
 denied:=false;
 begin perform public.lab_reading_community('remove_group_reader',group_data||jsonb_build_object('reader',leader));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Colíder removeu o líder'; end if;

 report:=public.lab_reading_community('dashboard',group_data);
 if (report->>'member_count')::int<>5 or (report->>'active')::int<>4 or (report->>'official')::boolean then
  raise exception 'Vínculo novo trouxe leitura anterior: %',report;
 end if;

 update public.reading_group_members set joined_at=now()-interval '1 hour' where (group_id,user_id)=(group_key,readers[5]);
 insert into public.lab_v2_runs(user_id,plan_length,started_at)
 values(readers[5],365,now()-interval '30 minutes') returning id into v2_run;
 insert into public.lab_v2_stages(run_id,day_number,activated_at,completed_at)
 values(v2_run,1,now()-interval '30 minutes',now());
 report:=public.lab_reading_community('dashboard',group_data);
 if (report->>'active')::int<>5 or not (report->>'official')::boolean
   or jsonb_array_length(report->'trend')<>30
   or report->'participants' is distinct from '["Leitor 3 Sobrenome","Leitor 4 Sobrenome","Leitor 5 Sobrenome"]'::jsonb
 then raise exception 'Selo e participantes ativos esperados: %',report; end if;

 perform set_config('request.jwt.claim.sub',readers[3]::text,true);
 report:=public.lab_reading_community('my_groups')->0;
 if not coalesce((report->>'official')::boolean,false) or report ? 'members' then
  raise exception 'A ficha do membro precisa mostrar o selo sem retornar detalhes privados';
 end if;
 denied:=false;
 begin perform public.lab_reading_community('dashboard',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Participante acessou dados individuais'; end if;
 denied:=false;
 begin perform public.lab_reading_community('remove_group_reader',group_data||jsonb_build_object('reader',readers[5]));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Participante removeu outro integrante'; end if;

 perform set_config('request.jwt.claim.sub',leader::text,true);
 perform public.lab_reading_community('save_group_hierarchy',group_data||'{"hierarchy":{"church":"Para exibir","advisor":""}}');
 perform public.lab_reading_community('remove_group_reader',group_data||jsonb_build_object('reader',readers[5]));
 report:=public.lab_reading_community('dashboard',group_data);
 if (report->>'active')::int<>4 or (report->>'member_count')::int<>4 or (report->>'official')::boolean
   or (report->>'day')::numeric<>0 or (report->>'week')::numeric<>14.3
   or report->'hierarchy' is distinct from '{"church":"Para exibir"}'::jsonb
   or not exists(select from auth.users where id=readers[5])
   or not exists(select from public.lab_game_runs where id=run_keep and completed_days=1)
   or not exists(select from public.lab_game_chapter_checks where run_id=run_keep and day_number=1)
   or not exists(select from public.lab_v2_stages where run_id=v2_run and completed_at is not null)
   or not exists(select from public.lab_game_stats where user_id=readers[5] and total_xp=44)
   or exists(select from lab_cup.gc_links l where l.token::text=invite_token)
 then raise exception 'Remoção e recálculo não preservaram a Jornada como esperado: %',report; end if;

 perform public.lab_reading_community('remove_group_reader',group_data||jsonb_build_object('reader',readers[2]));
 perform set_config('request.jwt.claim.sub',readers[2]::text,true);
 denied:=false;
 begin perform public.lab_reading_community('dashboard',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'A remoção do colíder deixou acesso residual'; end if;
 if not exists(select from public.reading_groups where id=other_group) then raise exception 'Grupo alheio foi afetado'; end if;
end
$test$;
rollback;
