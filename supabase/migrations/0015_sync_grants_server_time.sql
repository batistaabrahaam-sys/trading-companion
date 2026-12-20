-- Cross-device sync fix. Additive and safe to run more than once.
-- Rollback: supabase/rollbacks/0015_sync_grants_server_time.down.sql
--
-- 1. Table privileges. Migrations 0001-0006 relied on Supabase granting table
--    privileges to the API roles by default. Newer projects no longer do, so every
--    upload from the app failed with "permission denied" and no device ever reached
--    the cloud. Signed-in users get access; Row Level Security (already enabled, one
--    policy per table: auth.uid() = user_id) keeps each user to their own rows.
--    Anonymous visitors get nothing.
-- 2. server_updated_at: the time the server stored the row. The app pulls changes by
--    this clock instead of the device clock, so edits made offline or on a device
--    whose clock is off still reach the other devices.
-- 3. profiles (settings) joins the realtime publication, so settings changes reach
--    open devices right away.

create or replace function public.tc_server_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.tc_server_time() from public, anon, authenticated;

do $$
declare
  t text;
  owner_col text;
begin
  foreach t in array array[
    'tasks', 'rules', 'notes', 'sessions', 'reminders', 'goals', 'recaps', 'profiles',
    'creators', 'video_states', 'video_notes', 'video_messages', 'video_transcripts',
    'music_favorites', 'music_playlists', 'music_history',
    'gym_workouts', 'gym_goals', 'gym_profiles',
    'books', 'book_marks', 'book_notes'
  ] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    owner_col := case when t = 'profiles' then 'id' else 'user_id' end;
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I add column if not exists server_updated_at timestamptz not null default clock_timestamp()', t);
    execute format('create index if not exists %I on public.%I (%I, server_updated_at)', t || '_server_updated_idx', t, owner_col);
    execute format('drop trigger if exists tc_server_time on public.%I', t);
    execute format('create trigger tc_server_time before insert or update on public.%I for each row execute function public.tc_server_time()', t);
  end loop;
end $$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles') then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- Make PostgREST see the new column right away.
notify pgrst, 'reload schema';
