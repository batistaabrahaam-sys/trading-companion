-- Rollback of 0014_task_counter_notes: removes task counters and observations (their data is lost).
alter table if exists public.tasks drop constraint if exists tasks_notes_check;
alter table if exists public.tasks drop constraint if exists tasks_target_check;
alter table if exists public.tasks drop column if exists notes;
alter table if exists public.tasks drop column if exists progress;
alter table if exists public.tasks drop column if exists target;
notify pgrst, 'reload schema';
