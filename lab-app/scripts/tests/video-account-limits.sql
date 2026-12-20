begin;
do $$
declare reader uuid:=gen_random_uuid(); v1 text:='videos:genesis-1-11'; v2 text:='videos:genesis-12-50'; affected int;
begin
 insert into auth.users(id) values(reader);
 insert into public.lab_game_video_rewards(user_id,video_key) values(reader,v1);
 insert into public.lab_game_video_rewards(user_id,video_key) values(reader,v2);
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Segundo vídeo pontuou no dia'; end if;
 update lab_agent_private.video_account_awards set award_day=award_day-1 where user_id=reader;
 delete from public.lab_game_video_rewards where user_id=reader;
 insert into public.lab_game_video_rewards(user_id,video_key) values(reader,v1);
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Mesmo vídeo pontuou novamente'; end if;
 insert into public.lab_game_video_rewards(user_id,video_key) values(reader,v2);
 get diagnostics affected=row_count;
 if affected<>1 then raise exception 'Novo dia deveria liberar outro vídeo'; end if;
end $$;
rollback;
