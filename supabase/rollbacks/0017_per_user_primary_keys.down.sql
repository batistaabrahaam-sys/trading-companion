-- Rollback of 0017. Fails if two accounts now have a row with the same id,
-- which 0017 allows on purpose; those rows must be resolved first.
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
    execute format('alter table public.%I add constraint %I primary key (id)', t, t || '_pkey');
  end loop;
end $$;

notify pgrst, 'reload schema';
