-- Sessions marked as done, with how the person felt: { "2027-01-04": { "done": true, "feeling": "confident" } }.
-- Null means nothing was marked yet. The policies and grants of the table already cover the column.
-- Rollback: supabase/rollbacks/0028_session_log.down.sql
alter table public.sessions add column log jsonb check (log is null or jsonb_typeof(log) = 'object');
