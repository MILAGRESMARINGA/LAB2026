-- All fixtures and mutations are rolled back in the disposable Supabase database.
begin;
do $test$
declare leader uuid:=gen_random_uuid();
 co uuid:=gen_random_uuid();
 member uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid();
 family uuid:=gen_random_uuid();
 church_group uuid:=gen_random_uuid();
 independent uuid:=gen_random_uuid();
 church_key uuid:=gen_random_uuid();
 group_data jsonb:=jsonb_build_object('group',family);
 creation jsonb:=jsonb_build_object('kind','family','name','Família da Teste','linked',false,'request',family);
 report jsonb;
 item jsonb;
 original_link jsonb;
 new_link jsonb;
 denied boolean;
begin
 if has_function_privilege('anon','public.lab_reading_community(text,jsonb)','execute')
  or has_function_privilege('authenticated','lab_cup.group_workspace_settings(text,jsonb)','execute') then
  raise exception 'A gestão de grupos deve passar pela RPC autenticada.';
 end if;
 insert into auth.users(id) values(leader),(co),(member),(outsider);
 perform set_config('request.jwt.claim.sub',leader::text,true);
 insert into public.lab_game_stats(user_id,total_xp,best_days) values(leader,400,21),(member,130,7)
  on conflict(user_id) do update set total_xp=excluded.total_xp,best_days=excluded.best_days;
 insert into lab_cup.prizes(owner_id,period,starts,points,readings,title) values
  (leader,'day',lab_cup.today()-1,120,1,'Medalha do dia'),(leader,'week',lab_cup.today()-7,480,4,'Baú da semana');
 insert into lab_cup.churches(cnpj,id,name,verified) values('10000000000001',church_key,'Igreja do teste',true);
 insert into lab_cup.memberships(user_id,church_id,role,label) values(leader,church_key,'member','Leitor Teste');

 set local role authenticated;
 if public.lab_reading_community('group_create',creation)->>'id' is distinct from family::text
  or public.lab_reading_community('group_create',creation)->>'id' is distinct from family::text then raise exception 'Criação e tentativa repetida'; end if;
 perform public.lab_reading_community('group_create',jsonb_build_object('kind','independent','name','Amigos','linked',false,'request',independent));
 perform public.lab_reading_community('registry_create_church_group',jsonb_build_object('leader','Líder Teste','pastor','Pastor Teste','name','Célula','linked',true,'request',church_group));
 item:=(select value from jsonb_array_elements(public.lab_reading_community('groups_home')->'groups') where value->>'id'=family::text);
 if item->>'kind' is distinct from 'family' or item->'formed' is distinct from 'false'::jsonb
  or item->>'role' is distinct from 'Líder' or item->>'member_count' is distinct from '1' then
  raise exception 'Grupo de família começa em formação e com liderança';
 end if;
 if public.lab_reading_community('groups_home')->>'church' is distinct from 'Igreja do teste' then raise exception 'Igreja vinculável'; end if;
 original_link:=public.lab_reading_community('group_share_link',group_data);
 if original_link->>'token' is null or original_link is distinct from public.lab_reading_community('group_share_link',group_data) then
  raise exception 'Compartilhamentos reutilizam o convite ativo';
 end if;
 perform public.lab_reading_community('group_revoke_link',group_data);
 new_link:=public.lab_reading_community('group_share_link',group_data);
 if new_link->>'token' is null or original_link->>'token'=new_link->>'token' then raise exception 'Revogação do convite'; end if;
 reset role;

 if not exists (select from lab_cup.teams where group_id=church_group and church_id=church_key) then raise exception 'Igreja ligada na criação'; end if;
 if exists(select from lab_cup.gc_links where token=(original_link->>'token')::uuid) then raise exception 'O link anterior continuou ativo'; end if;
 insert into public.reading_group_members(group_id,user_id) values(family,co),(family,member);
 perform public.lab_reading_community('set_group_coleader',group_data||jsonb_build_object('reader',co));
 report:=public.lab_reading_community('group_report',group_data);
 if report->'achievements'->>'xp' is distinct from '530' or report->'achievements'->>'talents' is distinct from '4'
   or report->'achievements'->>'medals' is distinct from '1' then
  raise exception 'Painel deve somar conquistas, XP e talentos dos integrantes atuais: %',report->'achievements';
 end if;

 perform set_config('request.jwt.claim.sub',member::text,true);
 set local role authenticated;
 item:=(select value from jsonb_array_elements(public.lab_reading_community('groups_home')->'groups') where value->>'id'=family::text);
 if item->'formed' is distinct from 'true'::jsonb or item->'official' is distinct from 'false'::jsonb
  or item->>'member_count' is distinct from '3' or item->>'my_points' is distinct from '0' or item->>'my_place' is not null
  or item->'can_invite' is distinct from 'false'::jsonb then raise exception 'Três integrantes ativam o grupo e conservam privacidade e selo'; end if;
 denied:=false;
 begin perform public.lab_reading_community('group_rename',group_data||'{"name":"Outro"}');
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Participante editou o nome'; end if;
 denied:=false;
 begin perform public.lab_reading_community('group_report',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Participante abriu painel privado'; end if;
 reset role;

 perform set_config('request.jwt.claim.sub',co::text,true);
 denied:=false;
 begin perform public.lab_reading_community('group_delete',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Colíder excluiu o grupo'; end if;
 denied:=false;
 begin perform public.lab_reading_community('group_transfer',group_data||jsonb_build_object('reader',member));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Colíder transferiu a liderança'; end if;

 perform set_config('request.jwt.claim.sub',outsider::text,true);
 denied:=false;
 begin perform public.lab_reading_community('group_share_link',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Pessoa de fora gerenciou convite'; end if;
 insert into lab_cup.memberships(user_id,church_id,role,label) values(outsider,church_key,'pastor','Pastor Teste');
 denied:=false;
 begin perform public.lab_cup('church_group_archive',jsonb_build_object('group',church_group,'reason','Ação de teste'));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'A rota antiga permitiu que a gestão da igreja excluísse grupo alheio'; end if;

 perform set_config('request.jwt.claim.sub',leader::text,true);
 perform public.lab_reading_community('group_rename',group_data||'{"name":"Família renovada"}');
 perform public.lab_reading_community('group_transfer',group_data||jsonb_build_object('reader',co));
 if not exists(select from public.reading_groups where id=family and owner_id=co and name='Família renovada')
   or not exists(select from public.reading_group_members where group_id=family and user_id=leader and role='member')
   or exists(select from lab_cup.group_coleaders where group_id=family and user_id=co) then raise exception 'Transferência não preservou integrantes e papéis'; end if;
 if exists(select from lab_cup.gc_links where group_id=family) then raise exception 'Transferência não revogou links'; end if;

 perform set_config('request.jwt.claim.sub',co::text,true);
 perform public.lab_reading_community('group_share_link',group_data);
 perform public.lab_reading_community('group_delete',group_data);
 if exists(select from jsonb_array_elements(public.lab_reading_community('groups_home')->'groups') where value->>'id'=family::text)
  or exists(select from lab_cup.gc_links where group_id=family)
  or (select count(*) from lab_cup.archived_group_members where group_id=family)<>3
  or not exists(select from public.lab_game_stats where user_id=member and total_xp=130) then
  raise exception 'Exclusão deve arquivar o grupo, revogar o convite e preservar dados pessoais';
 end if;
end
$test$;
rollback;
