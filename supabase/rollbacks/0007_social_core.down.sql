-- Rollback of 0007_social_core.sql: Social Hub core (profiles, follows, blocks, mutes, notifications, reports). Storage folder: profiles/. Run the 0009 and 0008 rollbacks first.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold; files in Storage are not removed by SQL:
-- empty the listed folders of the 'social' bucket from the dashboard or the Storage API first.
begin;

drop policy if exists social_files_profiles_read on storage.objects;
drop policy if exists social_files_profiles_write on storage.objects;
drop policy if exists social_files_profiles_update on storage.objects;
drop policy if exists social_files_profiles_delete on storage.objects;
drop policy if exists social_realtime_user_topic on realtime.messages;

drop table if exists public.social_reports cascade;
drop table if exists public.social_notifications cascade;
drop table if exists public.social_follows cascade;
drop table if exists public.social_mutes cascade;
drop table if exists public.social_blocks cascade;
drop table if exists public.social_profiles cascade;
drop table if exists public.social_private cascade;
drop table if exists public.social_staff cascade;

drop function if exists public.social_leave;
drop function if exists public.social_me;
drop function if exists public.social_onboard;
drop function if exists public.social_search_people;
drop function if exists public.social_suggested_people;
drop function if exists social_int.blocked;
drop function if exists social_int.blocked_text;
drop function if exists social_int.blocks_after;
drop function if exists social_int.can_act;
drop function if exists social_int.can_see;
drop function if exists social_int.follows;
drop function if exists social_int.follows_after;
drop function if exists social_int.follows_guard;
drop function if exists social_int.is_member;
drop function if exists social_int.is_minor;
drop function if exists social_int.is_staff;
drop function if exists social_int.muted;
drop function if exists social_int.mutual;
drop function if exists social_int.notify;
drop function if exists social_int.ping;
drop function if exists social_int.profiles_after;
drop function if exists social_int.profiles_guard;
drop function if exists social_int.reports_after;
drop function if exists social_int.reports_guard;
drop function if exists social_int.username_ok;

drop function if exists social_int.on_report_threshold;
drop schema if exists social_int cascade;
-- Storage tables cannot be changed from SQL: once the 'social' bucket is empty,
-- delete it from the dashboard (Storage) or with the Storage API.
-- pg_trgm is left installed: other features may use it

commit;
