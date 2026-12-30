-- Profile frames and the first special mission of Gym Zone.
-- Frames: the ones of Iglu Member, the ones earned with 20 % of progress in a month (anyone), and the special ones,
-- given at random to members, one each month. What was earned is kept.
-- Mission: 10 workouts in January 2027 ask for one week of Iglu Member. The person sends screenshots and the founding
-- team approves it; nothing is given before that.
-- Rollback: supabase/rollbacks/0025_frames_missions.down.sql

create function admin_int.frame_kind(f text) returns text
language sql immutable set search_path = '' as $$
  select case
    when f in ('none') then 'free'
    when f in ('chrome', 'ice', 'aurora', 'gold', 'newyear', 'neon', 'fire', 'electric') then 'member'
    when f in ('wheel', 'lights', 'leaves', 'flag', 'water') then 'progress'
    when f in ('spartan', 'knight', 'moto', 'hero', 'penguin') then 'special'
  end
$$;

-- the frame each person wears. Without a row, a member wears the one of app_members
create table public.app_frames (
  user_id uuid primary key references auth.users on delete cascade,
  frame text not null,
  -- country of the small flags, only for the frame 'flag'
  flag text check (flag ~ '^[a-z]{2}(-[a-z]{2,3})?$'),
  updated_at timestamptz not null default now()
);
alter table public.app_frames enable row level security;
revoke all on public.app_frames from anon, authenticated;
grant select (user_id, frame, flag) on public.app_frames to authenticated;
create policy app_frames_read on public.app_frames for select to authenticated using (true);

create table public.app_frame_unlocks (
  user_id uuid not null references auth.users on delete cascade,
  frame text not null,
  kind text not null check (kind in ('progress', 'special')),
  month text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, frame)
);
create unique index app_frame_unlocks_one_special on public.app_frame_unlocks (user_id, month) where kind = 'special';
alter table public.app_frame_unlocks enable row level security;
revoke all on public.app_frame_unlocks from anon, authenticated;
grant select on public.app_frame_unlocks to authenticated;
create policy app_frame_unlocks_own on public.app_frame_unlocks for select to authenticated using (user_id = (select auth.uid()));

-- The month's progress is worked out in the app with the person's own data, so this trusts the app: it only opens drawings.
create function public.app_unlock_progress_frames() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'frames:auth_required'; end if;
  insert into public.app_frame_unlocks (user_id, frame, kind, month)
  select auth.uid(), f, 'progress', to_char(now(), 'YYYY-MM') from unnest(array['wheel', 'lights', 'leaves', 'flag', 'water']) f
  on conflict do nothing;
end $$;

-- One special frame at random each month, never repeated. Null when the person already has them all.
create function public.app_draw_frame() returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  m text := to_char(now(), 'YYYY-MM');
  got text;
begin
  if me is null or not admin_int.is_member(me) then raise exception 'iglu:not_member'; end if;
  if exists (select 1 from public.app_frame_unlocks u where u.user_id = me and u.kind = 'special' and u.month = m) then raise exception 'frames:already_drawn'; end if;
  select f into got from unnest(array['spartan', 'knight', 'moto', 'hero', 'penguin']) f
  where not exists (select 1 from public.app_frame_unlocks u where u.user_id = me and u.frame = f)
  order by random() limit 1;
  if got is null then return null; end if;
  insert into public.app_frame_unlocks (user_id, frame, kind, month) values (me, got, 'special', m);
  return got;
exception when unique_violation then raise exception 'frames:already_drawn';
end $$;

create function public.app_choose_frame(p_frame text, p_flag text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  k text := admin_int.frame_kind(p_frame);
begin
  if me is null then raise exception 'frames:auth_required'; end if;
  if k is null or (p_frame = 'flag' and p_flag is null) then raise exception 'frames:bad_value'; end if;
  if k in ('member', 'special') and not admin_int.is_member(me) then raise exception 'iglu:not_member'; end if;
  if k in ('progress', 'special') and not exists (select 1 from public.app_frame_unlocks u where u.user_id = me and u.frame = p_frame) then raise exception 'frames:locked'; end if;
  insert into public.app_frames as f (user_id, frame, flag) values (me, p_frame, case when p_frame = 'flag' then p_flag end)
  on conflict (user_id) do update set frame = excluded.frame, flag = excluded.flag, updated_at = now();
end $$;

-- ---------------------------------------------------------------- mission
create table public.app_mission_claims (
  user_id uuid not null references auth.users on delete cascade,
  mission text not null check (mission in ('gym-2027-01')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  files text[] not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  primary key (user_id, mission)
);
alter table public.app_mission_claims enable row level security;
revoke all on public.app_mission_claims from anon, authenticated;
grant select (user_id, mission, status, note, created_at, decided_at) on public.app_mission_claims to authenticated;
create policy app_mission_claims_own on public.app_mission_claims for select to authenticated using (user_id = (select auth.uid()));

-- Workouts of the mission's month: how many, on how many different days, and how many were written down on the day or
-- the one after. Never what they contain.
create function admin_int.mission_count(uid uuid, out workouts int, out days int, out on_time int)
language sql stable security definer set search_path = '' as $$
  select count(*)::int, count(distinct g.date)::int, count(*) filter (where g.created_at < g.date + interval '2 days 12 hours')::int
  from public.gym_workouts g
  where g.user_id = uid and g.deleted_at is null and g.date between date '2027-01-01' and date '2027-01-31'
    and g.date <= (now() at time zone 'Pacific/Kiritimati')::date
    and (g.duration_min is not null or jsonb_array_length(g.exercises) > 0)
$$;

create function public.app_mission_claim(p_files text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  f text;
begin
  if me is null then raise exception 'mission:auth_required'; end if;
  -- a week more to send the screenshots of the last days
  if now() < timestamptz '2026-12-31 10:00+00' or now() > timestamptz '2027-02-08 12:00+00' then raise exception 'mission:closed'; end if;
  if p_files is null or cardinality(p_files) not between 1 and 10 then raise exception 'mission:files'; end if;
  foreach f in array p_files loop
    if f is null or f !~ ('^' || me::text || '/[0-9a-zA-Z-]{8,64}$') then raise exception 'mission:files'; end if;
  end loop;
  if (select c.workouts from admin_int.mission_count(me) c) < 10 then raise exception 'mission:not_yet'; end if;
  insert into public.app_mission_claims as c (user_id, mission, files) values (me, 'gym-2027-01', p_files)
  on conflict (user_id, mission) do update set status = 'pending', files = excluded.files, note = null, created_at = now(), decided_at = null, decided_by = null
    where c.status = 'rejected';
  if not found then raise exception 'mission:already_sent'; end if;
end $$;

create function public.app_mission_list() returns table (
  user_id uuid, status text, files text[], note text, created_at timestamptz, workouts int, days int, on_time int, member boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or admin_int.role_of(auth.uid()) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  return query select c.user_id, c.status, c.files, c.note, c.created_at, m.workouts, m.days, m.on_time, admin_int.is_member(c.user_id)
    from public.app_mission_claims c cross join lateral admin_int.mission_count(c.user_id) m
    order by c.status <> 'pending', c.created_at desc limit 200;
end $$;

create function public.app_mission_decide(p_user uuid, p_ok boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or admin_int.role_of(me) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  update public.app_mission_claims c set status = case when p_ok then 'approved' else 'rejected' end, note = nullif(left(trim(p_note), 300), ''),
    files = '{}', decided_at = now(), decided_by = me
  where c.user_id = p_user and c.mission = 'gym-2027-01' and c.status = 'pending';
  if not found then raise exception 'mission:not_pending'; end if;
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

-- screenshots: private, seen only by who sends them and by the founding team, deleted once decided
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('missions', 'missions', false, 4194304, array['image/webp', 'image/jpeg', 'image/png']);
create policy "missions_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'missions' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "missions_select" on storage.objects for select to authenticated
  using (bucket_id = 'missions' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.app_roles r where r.user_id = (select auth.uid()) and r.role in ('founder', 'cofounder'))));
create policy "missions_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'missions' and ((storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.app_roles r where r.user_id = (select auth.uid()) and r.role in ('founder', 'cofounder'))));

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_unlock_progress_frames(), public.app_draw_frame(), public.app_choose_frame(text, text), public.app_mission_claim(text[]),
  public.app_mission_list(), public.app_mission_decide(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.app_unlock_progress_frames(), public.app_draw_frame(), public.app_choose_frame(text, text), public.app_mission_claim(text[]),
  public.app_mission_list(), public.app_mission_decide(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
