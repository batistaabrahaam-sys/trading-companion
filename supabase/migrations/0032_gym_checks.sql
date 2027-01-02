-- Photo that confirms a workout (src/app/api/gym/check): only how many were sent that day, so that nobody uses up the free
-- image checks of everybody. The photo is never stored.
-- Rollback: supabase/rollbacks/0032_gym_checks.down.sql
create table admin_int.gym_checks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  day date not null,
  used int not null
);
revoke all on admin_int.gym_checks from public, anon, authenticated;

-- Counts one photo and returns how many are left today, or -1 when there were none left.
create function public.app_gym_check_take() returns int
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'UTC')::date;
  most constant int := 12;
  n int;
begin
  if me is null then raise exception 'gym:auth_required'; end if;
  insert into admin_int.gym_checks as c (user_id, day, used) values (me, today, 1)
  on conflict (user_id) do update set used = case when c.day = today then least(c.used + 1, most + 1) else 1 end, day = today
  returning used into n;
  return most - n;
end $$;
revoke all on function public.app_gym_check_take() from public, anon;
grant execute on function public.app_gym_check_take() to authenticated;
notify pgrst, 'reload schema';
