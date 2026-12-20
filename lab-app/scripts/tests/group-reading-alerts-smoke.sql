begin;
do $test$
declare leader uuid:=gen_random_uuid();
 co uuid:=gen_random_uuid();
 member uuid:=gen_random_uuid();
 outsider uuid:=gen_random_uuid();
 grp uuid:=gen_random_uuid();
 grp2 uuid:=gen_random_uuid();
 grp3 uuid:=gen_random_uuid();
 session_key uuid:=gen_random_uuid();
 receipt uuid;
 result jsonb;
 member_row jsonb;
 denied boolean;
 group_data jsonb:=jsonb_build_object('group',grp);
begin
 if has_function_privilege('authenticated','public.lab_group_push_claim(uuid,uuid)','execute')
    or has_function_privilege('authenticated','public.lab_group_push_ack(uuid,uuid)','execute')
    or has_table_privilege('authenticated','lab_cup.group_app_alerts','select')
    or has_table_privilege('authenticated','lab_cup.group_push_devices','select') then
  raise exception 'Recibos e dispositivos privados';
 end if;
 insert into auth.users(id) values(leader),(co),(member),(outsider);
 insert into auth.sessions(id,user_id) values(session_key,member);
 insert into public.lab_member_profiles(user_id,full_name,phone) values
  (member,'Lia Santos','(44) 99999-9999');
 insert into public.lab_game_stats(user_id,total_xp) values(member,320)
  on conflict(user_id) do update set total_xp=excluded.total_xp;
 insert into public.lab_v2_monthly_lives(user_id,month_start,used_lives) values(member,lab_cup.start_day('month'),1);

 perform set_config('request.jwt.claim.sub',leader::text,true);
 insert into lab_cup.churches(cnpj,name,verified) values('17136313000174','Igreja informada',true);
 insert into lab_cup.memberships(user_id,church_id) select leader,id from lab_cup.churches where cnpj='17136313000174';
 set local role authenticated;
 result:=public.lab_reading_community('registry_create_church_group',jsonb_build_object(
  'leader','Líder Teste','pastor','Pastor Teste','linked',true,'request',grp,'name','Grupo teste','church_name','Igreja informada'));
 if result->>'id' is distinct from grp::text then raise exception 'Criação da igreja declarada'; end if;
 perform public.lab_reading_community('group_wizard_create',jsonb_build_object(
  'kind','family','linked',false,'request',grp2,'name','Segunda família'));
 perform public.lab_reading_community('group_wizard_create',jsonb_build_object(
  'kind','independent','linked',false,'request',grp3,'name','Terceiro grupo'));
 reset role;
 insert into public.reading_group_members(group_id,user_id) values(grp,co),(grp,member),(grp2,member);
 perform public.lab_reading_community('set_group_coleader',group_data||jsonb_build_object('reader',co));

 perform set_config('request.jwt.claim.sub',member::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('session_id',session_key)::text,true);
 set local role authenticated;
 member_row:=(select value from jsonb_array_elements(public.lab_reading_community('group_roster',group_data))
   where value->>'id'=member::text);
 if member_row->>'name' is distinct from 'Lia Santos' or member_row->>'xp' is distinct from '320'
   or member_row->>'lives' is distinct from '2' or member_row->>'read_today' is distinct from 'false'
   or member_row ? 'phone' then raise exception 'Detalhes do leitor e privacidade'; end if;
 result:=(select value from jsonb_array_elements(public.lab_reading_community('groups_list')->'groups')
   where value->>'id'=grp::text);
 if result->>'church' is distinct from 'Igreja informada' or result->>'formed' is distinct from 'true'
   or result->>'member_count' is distinct from '3' or result->>'week' is not null then raise exception 'Lista do participante'; end if;
 perform public.lab_reading_community('group_push_subscribe',jsonb_build_object(
   'endpoint','https://fcm.googleapis.com/fcm/send/local-fixture',
   'p256dh',repeat('A',87),'auth',repeat('B',22)));
 if public.lab_reading_community('group_push_status','{"endpoint":"https://fcm.googleapis.com/fcm/send/local-fixture"}')->>'enabled' is distinct from 'true' then
  raise exception 'Push vinculado à sessão';
 end if;
 denied:=false;
 begin perform public.lab_reading_community('group_whatsapp',group_data||jsonb_build_object('reader',co));
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Participante não pode solicitar telefone de outro'; end if;
 reset role;

 perform set_config('request.jwt.claim.sub',outsider::text,true);
 denied:=false;
 begin perform public.lab_reading_community('group_roster',group_data);
 exception when raise_exception then denied:=true; end;
 if not denied then raise exception 'Pessoa de fora não pode ver vidas e XP'; end if;

 perform set_config('request.jwt.claim.sub',co::text,true);
 set local role authenticated;
 if public.lab_reading_community('group_whatsapp',group_data||jsonb_build_object('reader',member))->>'phone'
   is distinct from '5544999999999' then raise exception 'Contato exclusivo da liderança'; end if;
 receipt:=(public.lab_reading_community('group_alert_send',group_data||jsonb_build_object('reader',member))->>'id')::uuid;
 if receipt is null or public.lab_reading_community('group_alert_inbox')<>'[]'::jsonb then
  raise exception 'Aviso do app deve ser privado ao destinatário';
 end if;
 reset role;

 perform set_config('request.jwt.claim.sub',leader::text,true);
 if public.lab_reading_community('group_alert_send',jsonb_build_object('group',grp2,'reader',member))->>'sent' is distinct from 'false' then
  raise exception 'O segundo grupo não pode contornar o limite diário';
 end if;

 perform set_config('request.jwt.claim.sub',member::text,true);
 if public.lab_reading_community('group_alert_inbox')->0->>'id' is distinct from receipt::text then
  raise exception 'Aviso interno para a conta certa';
 end if;
 perform public.lab_reading_community('group_alert_dismiss',jsonb_build_object('alert',receipt));
 if public.lab_reading_community('group_alert_inbox')<>'[]'::jsonb then raise exception 'Aviso dispensado reapareceu'; end if;
 delete from auth.sessions where id=session_key;
 if exists(select from lab_cup.group_push_devices where reader_id=member) then raise exception 'Inscrição sobreviveu à sessão'; end if;
end
$test$;
rollback;
