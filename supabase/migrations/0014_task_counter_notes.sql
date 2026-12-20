-- Task counters and observations. Additive and safe to run more than once.
-- Until it runs, the app keeps syncing and simply leaves these columns out.
-- Rollback: supabase/rollbacks/0014_task_counter_notes.down.sql

-- How many times a task has to be done to count as done (null or 1 = a plain task).
alter table if exists public.tasks
  add column if not exists target integer;

-- Counter progress: per day for recurring tasks, under "once" for one-off tasks.
alter table if exists public.tasks
  add column if not exists progress jsonb;

-- Observations.
alter table if exists public.tasks
  add column if not exists notes text;

do $$
begin
  if to_regclass('public.tasks') is not null
     and not exists (select 1 from pg_constraint where conname = 'tasks_target_check') then
    alter table public.tasks add constraint tasks_target_check check (target is null or target between 1 and 999);
  end if;
  if to_regclass('public.tasks') is not null
     and not exists (select 1 from pg_constraint where conname = 'tasks_notes_check') then
    alter table public.tasks add constraint tasks_notes_check check (notes is null or char_length(notes) <= 1000);
  end if;
end $$;

-- Make PostgREST see the new columns right away.
notify pgrst, 'reload schema';
