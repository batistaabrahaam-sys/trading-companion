-- Rollback of 0015_sync_grants_server_time. Removing the grants stops cross-device sync
-- again (uploads fail with "permission denied"); the data already stored is kept.
do $$
declare t text;
begin
  foreach t in array array[
    'tasks', 'rules', 'notes', 'sessions', 'reminders', 'goals', 'recaps', 'profiles',
    'creators', 'video_states', 'video_notes', 'video_messages', 'video_transcripts',
    'music_favorites', 'music_playlists', 'music_history',
    'gym_workouts', 'gym_goals', 'gym_profiles',
    'books', 'book_marks', 'book_notes'
  ] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists tc_server_time on public.%I', t);
    execute format('drop index if exists public.%I', t || '_server_updated_idx');
    execute format('alter table public.%I drop column if exists server_updated_at', t);
    execute format('revoke select, insert, update, delete on public.%I from authenticated', t);
  end loop;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles') then
    alter publication supabase_realtime drop table public.profiles;
  end if;
end $$;
drop function if exists public.tc_server_time();
notify pgrst, 'reload schema';
