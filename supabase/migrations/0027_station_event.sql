-- Events in Station: days with something new on a board or a notepad. The first one runs in January 2027.
-- A day counts from 75 letters, or one picture, link, video or drawing. Keep it like stationDays() in
-- src/lib/station/points.ts.
-- Rollback: supabase/rollbacks/0027_station_event.down.sql

alter table public.app_events drop constraint app_events_area_check;
alter table public.app_events add constraint app_events_area_check check (area in ('gym', 'trading', 'station'));
alter table public.app_events add constraint app_events_station_days check (area <> 'station' or target <= ends - starts + 1);
alter table public.app_events add constraint app_events_station_dates exclude using gist (daterange(starts, ends, '[]') with &&) where (area = 'station');

-- done and days: days with something new; noted: boards and notepads it is on. Never what they contain.
create function admin_int.station_count(uid uuid, d1 date, d2 date, out done int, out days int, out noted int)
language sql stable security definer set search_path = '' as $$
  with work as (
    select b.id, i.v ->> 'at' as day,
      case when i.v ->> 't' in ('note', 'text') then char_length(btrim(regexp_replace(coalesce(i.v ->> 'text', ''), '\s+', ' ', 'g')))::numeric
        when i.v ->> 't' in ('image', 'video', 'link') then 75
        when i.v ->> 't' = 'pen' and char_length(coalesce(i.v ->> 'd', '')) >= 120 then 75
        else 0 end as letters
    from public.station_boards b cross join lateral jsonb_array_elements(b.items) i(v)
    where b.user_id = uid and b.deleted_at is null
    union all
    select b.id, p.day,
      case when jsonb_typeof(p.v -> 0) = 'number' and jsonb_typeof(p.v -> 1) = 'number' then greatest(0, (p.v ->> 1)::numeric - (p.v ->> 0)::numeric) else 0 end
    from public.station_boards b
    cross join lateral jsonb_each(case when jsonb_typeof(b.pad -> 'days') = 'object' then b.pad -> 'days' else '{}'::jsonb end) p(day, v)
    where b.user_id = uid and b.deleted_at is null
  ), good as (
    select w.day from work w
    -- days that do not exist are not in the series
    where w.day in (select to_char(s, 'YYYY-MM-DD') from generate_series(d1::timestamp, d2::timestamp, interval '1 day') s)
    group by w.day having sum(w.letters) >= 75
  )
  select (select count(*)::int from good), (select count(*)::int from good), (select count(distinct w.id)::int from work w join good g on g.day = w.day where w.letters > 0)
$$;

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
  elsif e.area = 'station' then
    select c.done, c.days, c.noted into done, days, noted from admin_int.station_count(uid, e.starts, least(e.ends, today)) c;
  else
    -- days that do not exist, such as 2027-01-32, are not in the series
    select count(*)::int, count(*)::int, count(*) filter (where p.settings -> 'trading' -> 'results' -> d.day ->> 'outcome' in ('tp', 'sl', 'be'))::int into done, days, noted
    from public.profiles p
    cross join lateral (select to_char(s, 'YYYY-MM-DD') as day from generate_series(e.starts::timestamp, least(e.ends, today)::timestamp, interval '1 day') s) d
    where p.id = uid and case when jsonb_typeof(p.settings -> 'trading' -> 'days') = 'array' then p.settings -> 'trading' -> 'days' ? d.day else false end;
  end if;
end $$;

insert into public.app_events (id, area, name, starts, ends, target) values
  ('station-2027-01', 'station', 'Mente en orden', '2027-01-01', '2027-01-31', 10);

revoke all on all functions in schema admin_int from public, anon, authenticated;
notify pgrst, 'reload schema';
