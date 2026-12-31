-- Undoes 0027_station_event.sql. The events of Station and their requests are lost; weeks already given stay.
delete from public.app_mission_claims where mission in (select id from public.app_events where area = 'station');
delete from public.app_events where area = 'station';
alter table public.app_events drop constraint app_events_station_dates;
alter table public.app_events drop constraint app_events_station_days;
alter table public.app_events drop constraint app_events_area_check;
alter table public.app_events add constraint app_events_area_check check (area in ('gym', 'trading'));

-- as in 0026
create or replace function admin_int.event_count(uid uuid, ev text, out done int, out days int, out noted int)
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
drop function if exists admin_int.station_count(uuid, date, date);
notify pgrst, 'reload schema';
