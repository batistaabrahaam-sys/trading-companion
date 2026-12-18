-- Monthly progress, task states and reading log. Additive and safe to run more than once.
-- Monthly progress and pins are computed from the data you already have, so they
-- need no table of their own: this migration only adds two columns.
-- Until it runs, the app keeps syncing and simply leaves these columns out.

-- Task state: 'active' (En progreso / Hecho) or 'suspended' (Suspendido).
alter table if exists public.tasks
  add column if not exists status text not null default 'active';

do $$
begin
  if to_regclass('public.tasks') is not null
     and not exists (select 1 from pg_constraint where conname = 'tasks_status_check') then
    alter table public.tasks add constraint tasks_status_check check (status in ('active', 'suspended'));
  end if;
end $$;

-- Reading seconds per day for each book (feeds the "Lectura" area of the monthly progress).
alter table if exists public.books
  add column if not exists reading_log jsonb not null default '{}'::jsonb;

-- Make PostgREST see the new columns right away.
notify pgrst, 'reload schema';
