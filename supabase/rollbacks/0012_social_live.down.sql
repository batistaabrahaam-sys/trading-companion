-- Rollback of 0012_social_live.sql: live rooms and their participants.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold. Rooms open in LiveKit end when their tokens expire.
begin;

drop policy if exists social_realtime_live_read on realtime.messages;

-- the report threshold goes back to its 0011 version
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  elsif kind = 'channel_message' then update public.social_channel_messages set hidden = true where id = target;
  elsif kind = 'knowledge' then update public.social_knowledge set hidden = true where id = target;
  elsif kind = 'answer' then update public.social_knowledge_answers set hidden = true where id = target;
  elsif kind = 'challenge' then update public.social_challenges set hidden = true where id = target;
  end if;
end $$;

drop function if exists public.social_live_token_grant(uuid);
drop function if exists public.social_live_remove(uuid, uuid);
drop function if exists public.social_live_set_role(uuid, uuid, text);
drop function if exists public.social_live_hand(uuid, boolean);
drop function if exists public.social_live_ping(uuid);
drop function if exists public.social_live_leave(uuid);
drop function if exists public.social_live_join(uuid);
drop function if exists public.social_live_end(uuid);
drop function if exists public.social_live_start(uuid);

drop table if exists public.social_live_participants cascade;
drop table if exists public.social_live_rooms cascade;

delete from public.social_notifications where type = 'live';
delete from public.social_reports where target_type = 'live_room';

drop function if exists social_int.live_close(uuid);
drop function if exists social_int.live_sweep(uuid);
drop function if exists social_int.live_recount(uuid);
drop function if exists social_int.live_rooms_after();
drop function if exists social_int.live_announce(uuid);
drop function if exists social_int.live_rooms_guard();
drop function if exists social_int.live_event(uuid, text, jsonb);
drop function if exists social_int.in_live_topic(text, uuid);
drop function if exists social_int.room_host(uuid);
drop function if exists social_int.can_see_room(uuid, uuid);
drop function if exists social_int.room_visible(uuid, text, uuid, boolean, uuid);

commit;
