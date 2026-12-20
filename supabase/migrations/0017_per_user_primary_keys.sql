-- 0017: per-user primary keys for the synced tables.
--
-- Some ids are derived from content, the same for every account: the Gym profile
-- (stableId("gym-profile")), music favorites and history (per video), video
-- states (per video) and creators (per name). With PRIMARY KEY (id) only the
-- first account to upload such a row could own it; every other account's upsert
-- hit that row, RLS refused the update (403) and the whole sync failed.
--
-- The key becomes (user_id, id): each account has its own rows. No row changes,
-- and PostgREST upserts without on_conflict use the new primary key on their own,
-- so already-deployed clients start working too. video_transcripts already has a
-- per-user key (user_id, video_id).

do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'rules', 'notes', 'sessions', 'reminders', 'goals', 'recaps',
    'creators', 'video_states', 'video_notes', 'video_messages',
    'music_favorites', 'music_playlists', 'music_history',
    'gym_workouts', 'gym_goals', 'gym_profiles',
    'books', 'book_marks', 'book_notes'
  ] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_pkey');
    execute format('alter table public.%I add constraint %I primary key (user_id, id)', t, t || '_pkey');
  end loop;
end $$;

notify pgrst, 'reload schema';
