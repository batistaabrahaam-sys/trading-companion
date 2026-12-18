-- Rollback of 0009_social_messenger.sql: Messenger (conversations, members, messages, reactions). Storage folder: dm/.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold; files in Storage are not removed by SQL:
-- empty the listed folders of the 'social' bucket from the dashboard or the Storage API first.
begin;

drop policy if exists social_files_dm_read on storage.objects;
drop policy if exists social_files_dm_write on storage.objects;
drop policy if exists social_files_dm_delete on storage.objects;
drop policy if exists social_realtime_conv_read on realtime.messages;
drop policy if exists social_realtime_conv_write on realtime.messages;

drop table if exists public.social_message_reactions cascade;
drop table if exists public.social_messages cascade;
drop table if exists public.social_conversation_members cascade;
drop table if exists public.social_conversations cascade;

drop function if exists public.social_accept_request;
drop function if exists public.social_create_group;
drop function if exists public.social_delete_message;
drop function if exists public.social_group_add;
drop function if exists public.social_group_remove;
drop function if exists public.social_group_rename;
drop function if exists public.social_group_set_role;
drop function if exists public.social_inbox;
drop function if exists public.social_mark_read;
drop function if exists public.social_reply_story;
drop function if exists public.social_start_direct;
drop function if exists public.social_unread_conversations;
drop function if exists social_int.can_add_to_group;
drop function if exists social_int.conv_cleared;
drop function if exists social_int.conv_event;
drop function if exists social_int.conv_members_after;
drop function if exists social_int.conv_role;
drop function if exists social_int.display_name;
drop function if exists social_int.in_conv;
drop function if exists social_int.in_conv_topic;
drop function if exists social_int.message_preview;
drop function if exists social_int.messages_after;
drop function if exists social_int.messages_guard;
drop function if exists social_int.msg_conv;
drop function if exists social_int.msg_reactions_after;
drop function if exists social_int.system_message;
drop function if exists social_int.trusted_insert;

-- back to the previous version of the report threshold handler
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  end if;
end $$;


commit;
