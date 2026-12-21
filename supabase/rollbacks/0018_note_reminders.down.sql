alter table public.notes drop column if exists reminder;
notify pgrst, 'reload schema';
