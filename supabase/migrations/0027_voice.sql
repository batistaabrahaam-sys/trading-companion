-- Voice assistant: how much each account uses it a day (UTC, like the free allowance of Workers AI).
-- 40 orders each, and a ceiling for everyone together so that the free allowance is never passed.
create table admin_int.voice_use (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  uses int not null default 0,
  neurons int not null default 0,
  primary key (user_id, day)
);
create index voice_use_day on admin_int.voice_use (day);
alter table admin_int.voice_use enable row level security;
revoke all on admin_int.voice_use from public, anon, authenticated;

-- Counts one order before it is sent. Gives how many are left today.
-- 46.63 neurons a minute of audio, and up to 25 to understand the text.
create function public.app_voice_use(p_seconds int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'UTC')::date;
  cost int := ceil(least(greatest(coalesce(p_seconds, 30), 1), 30) * 0.78) + 25;
  n int;
begin
  if me is null then raise exception 'voice:auth_required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(27, 1);
  if coalesce((select v.uses from admin_int.voice_use v where v.user_id = me and v.day = today), 0) >= 40 then raise exception 'voice:limit'; end if;
  if coalesce((select sum(v.neurons) from admin_int.voice_use v where v.day = today), 0) + cost > 9500 then raise exception 'voice:full'; end if;
  insert into admin_int.voice_use as v (user_id, day, uses, neurons) values (me, today, 1, cost)
  on conflict (user_id, day) do update set uses = v.uses + 1, neurons = v.neurons + excluded.neurons
  returning v.uses into n;
  delete from admin_int.voice_use v where v.user_id = me and v.day < today - 30;
  return 40 - n;
end $$;

revoke all on function public.app_voice_use(int) from public, anon, authenticated;
grant execute on function public.app_voice_use(int) to authenticated;

notify pgrst, 'reload schema';
