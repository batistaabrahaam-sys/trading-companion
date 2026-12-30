-- Events: what was the January mission becomes something the founding team can make and repeat from the administration
-- panel, with a name and dates. Two kinds: workouts in Gym Zone and days traded. Whoever reaches the target sends
-- screenshots, and the founding team approves them before the week of Iglu Member is given.
-- Also three frames for anyone, earned by using the app on five different days.
-- Rollback: supabase/rollbacks/0026_events.down.sql

create table public.app_events (
  id text primary key default gen_random_uuid()::text,
  area text not null check (area in ('gym', 'trading')),
  name text not null check (char_length(name) between 3 and 40),
  starts date not null,
  ends date not null,
  -- workouts, or days traded
  target int not null check (target between 1 and 100),
  created_by uuid,
  created_at timestamptz not null default now(),
  check (ends between starts and starts + 92),
  -- a day traded is a day: there cannot be more than the event has
  check (area <> 'trading' or target <= ends - starts + 1),
  -- the same workout never counts for two events
  constraint app_events_gym_dates exclude using gist (daterange(starts, ends, '[]') with &&) where (area = 'gym'),
  constraint app_events_trading_dates exclude using gist (daterange(starts, ends, '[]') with &&) where (area = 'trading')
);
alter table public.app_events enable row level security;
revoke all on public.app_events from anon, authenticated;
grant select (id, area, name, starts, ends, target) on public.app_events to authenticated;
create policy app_events_read on public.app_events for select to authenticated using (true);
insert into public.app_events (id, area, name, starts, ends, target) values
  ('gym-2027-01', 'gym', 'Evento de enero', '2027-01-01', '2027-01-31', 10),
  ('welcome-2027', 'trading', 'Welcome 2027', '2027-01-01', '2027-01-31', 13);

-- `mission` is the id of the event
alter table public.app_mission_claims drop constraint app_mission_claims_mission_check;
alter table public.app_mission_claims add constraint app_mission_claims_event foreign key (mission) references public.app_events (id);

drop function public.app_mission_decide(uuid, boolean, text);
drop function public.app_mission_list();
drop function public.app_mission_claim(text[]);
drop function admin_int.mission_count(uuid);

-- How much of the event is done: how many, on how many different days, and how many are well noted (workouts written
-- down on the day or the one after; days traded with TP, SL or BE). Never what they contain.
create function admin_int.event_count(uid uuid, ev text, out done int, out days int, out noted int)
language plpgsql stable security definer set search_path = '' as $$
declare
  e public.app_events;
  today date := (now() at time zone 'Pacific/Kiritimati')::date;
begin
  select * into e from public.app_events x where x.id = ev;
  if e.area = 'gym' then
    select count(*)::int, count(distinct g.date)::int, count(*) filter (where g.created_at < g.date + interval '2 days 12 hours')::int into done, days, noted
    from public.gym_workouts g
    where g.user_id = uid and g.deleted_at is null and g.date between e.starts and e.ends and g.date <= today
      and (g.duration_min is not null or jsonb_array_length(g.exercises) > 0);
  else
    -- days that do not exist, such as 2027-01-32, are not in the series
    select count(*)::int, count(*)::int, count(*) filter (where p.settings -> 'trading' -> 'results' -> d.day ->> 'outcome' in ('tp', 'sl', 'be'))::int into done, days, noted
    from public.profiles p
    cross join lateral (select to_char(s, 'YYYY-MM-DD') as day from generate_series(e.starts::timestamp, least(e.ends, today)::timestamp, interval '1 day') s) d
    where p.id = uid and case when jsonb_typeof(p.settings -> 'trading' -> 'days') = 'array' then p.settings -> 'trading' -> 'days' ? d.day else false end;
  end if;
end $$;

create function public.app_event_claim(p_event text, p_files text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  e public.app_events;
  f text;
begin
  if me is null then raise exception 'event:auth_required'; end if;
  select * into e from public.app_events x where x.id = p_event;
  -- a week more to send the screenshots of the last days
  if e.id is null or now() < (e.starts - 1 + time '10:00') at time zone 'UTC' or now() > (e.ends + 8 + time '12:00') at time zone 'UTC' then raise exception 'event:closed'; end if;
  if p_files is null or cardinality(p_files) not between 1 and 10 then raise exception 'event:files'; end if;
  foreach f in array p_files loop
    if f is null or f !~ ('^' || me::text || '/[0-9a-zA-Z-]{8,64}$') then raise exception 'event:files'; end if;
  end loop;
  if (select c.done from admin_int.event_count(me, e.id) c) < e.target then raise exception 'event:not_yet'; end if;
  insert into public.app_mission_claims as c (user_id, mission, files) values (me, e.id, p_files)
  on conflict (user_id, mission) do update set status = 'pending', files = excluded.files, note = null, created_at = now(), decided_at = null, decided_by = null
    where c.status = 'rejected';
  if not found then raise exception 'event:already_sent'; end if;
end $$;

-- For the founding team: the events, with how many asked for the prize, and the requests that wait.
create function public.app_event_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or admin_int.role_of(auth.uid()) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  return jsonb_build_object(
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'area', e.area, 'name', e.name, 'starts', e.starts, 'ends', e.ends, 'target', e.target,
        'claims', (select count(*) from public.app_mission_claims c where c.mission = e.id),
        'approved', (select count(*) from public.app_mission_claims c where c.mission = e.id and c.status = 'approved')) order by e.starts desc, e.name), '[]') from public.app_events e),
    'pending', (select coalesce(jsonb_agg(jsonb_build_object('event', c.mission, 'user_id', c.user_id, 'files', c.files, 'done', m.done, 'days', m.days, 'noted', m.noted,
        'member', admin_int.is_member(c.user_id)) order by c.created_at), '[]')
      from public.app_mission_claims c cross join lateral admin_int.event_count(c.user_id, c.mission) m where c.status = 'pending'));
end $$;

-- Makes an event, or changes the one of p_id. What it asks for and when it starts stay as they are once someone sent
-- screenshots.
create function public.app_event_save(p_id text, p_area text, p_name text, p_starts date, p_ends date, p_target int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  e public.app_events;
begin
  if me is null or admin_int.role_of(me) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  if p_id is null then
    if p_ends < (now() at time zone 'Pacific/Niue')::date then raise exception 'event:past'; end if;
    insert into public.app_events (area, name, starts, ends, target, created_by) values (p_area, n, p_starts, p_ends, p_target, me);
    return;
  end if;
  select * into e from public.app_events x where x.id = p_id for update;
  if not found then raise exception 'event:not_found'; end if;
  if (e.area, e.starts, e.target) is distinct from (p_area, p_starts, p_target) and exists (select 1 from public.app_mission_claims c where c.mission = p_id) then raise exception 'event:has_claims'; end if;
  update public.app_events x set area = p_area, name = n, starts = p_starts, ends = p_ends, target = p_target where x.id = p_id;
exception
  when exclusion_violation then raise exception 'event:overlap';
  when check_violation or not_null_violation then raise exception 'event:bad_value';
end $$;

create function public.app_event_delete(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or admin_int.role_of(auth.uid()) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  delete from public.app_events e where e.id = p_id;
exception when foreign_key_violation then raise exception 'event:has_claims';
end $$;

create function public.app_event_decide(p_user uuid, p_event text, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or admin_int.role_of(me) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  update public.app_mission_claims c set status = case when p_ok then 'approved' else 'rejected' end, note = nullif(left(trim(p_note), 300), ''),
    files = '{}', decided_at = now(), decided_by = me
  where c.user_id = p_user and c.mission = p_event and c.status = 'pending';
  if not found then raise exception 'event:not_pending'; end if;
  if p_ok then
    -- a week from now, or on top of what is left. Who has it without an end keeps it like that
    insert into public.app_members as m (user_id, card, until, source) values (p_user, case when random() < 0.5 then 'silver' else 'black' end, now() + interval '7 days', 'mission')
    on conflict (user_id) do update set
      since = case when m.until <= now() then now() else m.since end,
      source = case when m.until is null then m.source else 'mission' end,
      until = greatest(m.until, case when m.until is not null then now() end) + interval '7 days', updated_at = now();
    insert into admin_int.member_log (by_user, user_id, given) values (me, p_user, true);
  end if;
end $$;

-- ---------------------------------------------------------------- frames for five days of use
create or replace function admin_int.frame_kind(f text) returns text
language sql immutable set search_path = '' as $$
  select case
    when f in ('none') then 'free'
    when f in ('chrome', 'ice', 'aurora', 'gold', 'newyear', 'neon', 'fire', 'electric') then 'member'
    when f in ('wheel', 'lights', 'leaves', 'flag', 'water') then 'progress'
    when f in ('snake', 'peak', 'shark') then 'active'
    when f in ('spartan', 'knight', 'moto', 'hero', 'penguin') then 'special'
  end
$$;
alter table public.app_frame_unlocks drop constraint app_frame_unlocks_kind_check;
alter table public.app_frame_unlocks add constraint app_frame_unlocks_kind_check check (kind in ('progress', 'special', 'active'));

create or replace function public.app_choose_frame(p_frame text, p_flag text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  k text := admin_int.frame_kind(p_frame);
begin
  if me is null then raise exception 'frames:auth_required'; end if;
  if k is null or (p_frame = 'flag' and p_flag is null) then raise exception 'frames:bad_value'; end if;
  if k in ('member', 'special') and not admin_int.is_member(me) then raise exception 'iglu:not_member'; end if;
  if k in ('progress', 'special', 'active') and not exists (select 1 from public.app_frame_unlocks u where u.user_id = me and u.frame = p_frame) then raise exception 'frames:locked'; end if;
  insert into public.app_frames as f (user_id, frame, flag) values (me, p_frame, case when p_frame = 'flag' then p_flag end)
  on conflict (user_id) do update set frame = excluded.frame, flag = excluded.flag, updated_at = now();
end $$;

-- The first five days someone opens the app. Nobody reads them; they only count.
create table admin_int.active_days (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  primary key (user_id, day)
);
alter table admin_int.active_days enable row level security;
revoke all on admin_int.active_days from public, anon, authenticated;
-- who already used the app does not start from zero
insert into admin_int.active_days (user_id, day)
select user_id, day from (
  select x.user_id, x.day, row_number() over (partition by x.user_id order by x.day) as n from (
    select t.user_id, t.created_at::date as day from public.tasks t
    union select g.user_id, g.created_at::date from public.gym_workouts g
    union select o.user_id, o.created_at::date from public.notes o
  ) x where x.day between date '2026-06-01' and now()::date and exists (select 1 from auth.users u where u.id = x.user_id)
) y where y.n <= 5;

-- Notes that the person is here today, in their time zone. Gives how many of the five days there are.
create function public.app_checkin() returns int
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  zone text;
  n int;
begin
  if me is null then raise exception 'frames:auth_required'; end if;
  if exists (select 1 from public.app_frame_unlocks u where u.user_id = me and u.kind = 'active') then return 5; end if;
  select z.name into zone from public.profiles p join pg_catalog.pg_timezone_names z on z.name = p.settings ->> 'timezone' where p.id = me;
  insert into admin_int.active_days (user_id, day) values (me, (now() at time zone coalesce(zone, 'UTC'))::date) on conflict do nothing;
  select count(*)::int into n from admin_int.active_days a where a.user_id = me;
  if n >= 5 then
    insert into public.app_frame_unlocks (user_id, frame, kind, month)
    select me, f, 'active', to_char(now(), 'YYYY-MM') from unnest(array['snake', 'peak', 'shark']) f
    on conflict do nothing;
  end if;
  return least(n, 5);
end $$;

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_event_claim(text, text[]), public.app_event_admin(), public.app_event_save(text, text, text, date, date, int), public.app_event_delete(text),
  public.app_event_decide(uuid, text, boolean, text), public.app_checkin() from public, anon, authenticated;
grant execute on function public.app_event_claim(text, text[]), public.app_event_admin(), public.app_event_save(text, text, text, date, date, int), public.app_event_delete(text),
  public.app_event_decide(uuid, text, boolean, text), public.app_checkin() to authenticated;

notify pgrst, 'reload schema';
