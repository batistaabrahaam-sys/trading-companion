-- 0018: reminders on notes.
-- { at: timestamptz ISO, repeat: once|hours|days|weeks|months, every: int }, null = none.
-- Read and fired by the app (notifications engine); nothing runs on the server.
alter table public.notes add column if not exists reminder jsonb;

notify pgrst, 'reload schema';
