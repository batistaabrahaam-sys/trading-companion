-- Undoes 0026_events.sql and leaves the January mission of 0025 as it was. Requests of other events and the frames of
-- five days are lost; weeks already given stay.
drop function if exists public.app_checkin();
drop table if exists admin_int.active_days;
delete from public.app_frames where frame in ('snake', 'peak', 'shark');
delete from public.app_frame_unlocks where kind = 'active';
alter table public.app_frame_unlocks drop constraint app_frame_unlocks_kind_check;
alter table public.app_frame_unlocks add constraint app_frame_unlocks_kind_check check (kind in ('progress', 'special'));
drop function if exists public.app_event_decide(uuid, text, boolean, text);
drop function if exists public.app_event_delete(text);
drop function if exists public.app_event_save(text, text, text, date, date, int);
drop function if exists public.app_event_admin();
drop function if exists public.app_event_claim(text, text[]);
drop function if exists admin_int.event_count(uuid, text);
delete from public.app_mission_claims where mission <> 'gym-2027-01';
alter table public.app_mission_claims drop constraint app_mission_claims_event;
alter table public.app_mission_claims add constraint app_mission_claims_mission_check check (mission in ('gym-2027-01'));
drop table if exists public.app_events;

-- as in 0025
create or replace function public.app_choose_frame(p_frame text, p_flag text default null) returns void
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
create or replace function admin_int.frame_kind(f text) returns text
language sql immutable set search_path = '' as $$
  select case
    when f in ('none') then 'free'
    when f in ('chrome', 'ice', 'aurora', 'gold', 'newyear', 'neon', 'fire', 'electric') then 'member'
    when f in ('wheel', 'lights', 'leaves', 'flag', 'water') then 'progress'
    when f in ('spartan', 'knight', 'moto', 'hero', 'penguin') then 'special'
  end
$$;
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

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_mission_claim(text[]), public.app_mission_list(), public.app_mission_decide(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.app_mission_claim(text[]), public.app_mission_list(), public.app_mission_decide(uuid, boolean, text) to authenticated;
notify pgrst, 'reload schema';
