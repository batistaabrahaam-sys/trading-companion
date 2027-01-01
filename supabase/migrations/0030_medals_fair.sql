-- Medals are only for who really used the app.
--   * Only what was noted in its moment counts, with a limit per day: see month_actions().
--   * To win there must be new records on 15 different days. The day is the one of the server, when the record arrives, so
--     nobody can fill two months in one evening.
--   * The app works out the percentage, so the founding team looks at the numbers of the first ones and approves the
--     winner, or discards them and the next one goes up. Nobody decides on their own medal.
-- Rollback: supabase/rollbacks/0030_medals_fair.down.sql

create table admin_int.progress_days (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  period text not null,
  -- records of the two months at the end of that day, and how many of them were new
  actions int not null,
  gained int not null,
  primary key (user_id, day)
);
alter table admin_int.progress_days enable row level security;
revoke all on admin_int.progress_days from public, anon, authenticated;

create table admin_int.medal_discards (
  period text not null,
  user_id uuid not null references auth.users on delete cascade,
  by_user uuid,
  created_at timestamptz not null default now(),
  primary key (period, user_id)
);
alter table admin_int.medal_discards enable row level security;
revoke all on admin_int.medal_discards from public, anon, authenticated;

alter table admin_int.medal_periods add column status text not null default 'review' check (status in ('review', 'given', 'empty')), add column decided_by uuid;

-- different days with something new
create or replace function admin_int.medal_min() returns int language sql immutable set search_path = '' as $$ select 15 $$;

-- What counts of a month: up to 8 tasks a day (a one-off made at least 10 minutes before it was finished), one workout a
-- day written down on the day or the one after, days traded and days read. Nothing from the future.
create or replace function admin_int.month_actions(uid uuid, m text) returns int
language sql stable security definer set search_path = '' as $$
  with today as (select to_char(now() at time zone 'Pacific/Kiritimati', 'YYYY-MM-DD') as d),
  done as (
    select to_char(t.completed_at at time zone 'UTC', 'YYYY-MM-DD') as day, t.id from public.tasks t
    where t.user_id = uid and t.deleted_at is null and t.recurrence ->> 'type' = 'none' and t.completed_at <= now() and t.completed_at >= t.created_at + interval '10 minutes'
    union
    select d, t.id from public.tasks t cross join lateral jsonb_array_elements_text(case when jsonb_typeof(to_jsonb(t.completions)) = 'array' then to_jsonb(t.completions) else '[]' end) d
    where t.user_id = uid and t.deleted_at is null and t.recurrence ->> 'type' <> 'none'
  )
  select (
    (select coalesce(sum(least(x.n, 8)), 0) from (select count(*) as n from done, today where done.day like m || '-__' and done.day <= today.d group by done.day) x)
    + (select count(distinct g.date) from public.gym_workouts g where g.user_id = uid and g.deleted_at is null and to_char(g.date, 'YYYY-MM') = m and g.date <= (select d from today)::date
       and g.created_at < g.date + interval '2 days 12 hours' and (g.duration_min is not null or jsonb_array_length(g.exercises) > 0))
    + (select count(distinct d) from public.profiles p cross join lateral jsonb_array_elements_text(case when jsonb_typeof(p.settings -> 'trading' -> 'days') = 'array' then p.settings -> 'trading' -> 'days' else '[]' end) d
       where p.id = uid and d like m || '-__' and d <= (select today.d from today))
    + (select count(distinct k.key) from public.books b cross join lateral jsonb_each(case when jsonb_typeof(b.reading_log) = 'object' then b.reading_log else '{}' end) k
       where b.user_id = uid and b.deleted_at is null and k.key like m || '-__' and k.key <= (select today.d from today))
  )::int
$$;

-- Everyone of a period, best first: average, then days, then records. Discarded ones are out.
create function admin_int.medal_table(per text) returns table (user_id uuid, avg numeric, days int, actions int, pos bigint)
language sql stable security definer set search_path = '' as $$
  select x.user_id, x.s / 2.0, x.d, x.a, rank() over (order by x.s desc, x.d desc, x.a desc)
  from (
    select p.user_id, sum(p.score) as s, sum(p.actions)::int as a,
      (select count(*)::int from admin_int.progress_days y where y.user_id = p.user_id and y.period = per) as d
    from admin_int.progress_months p where admin_int.medal_period(p.month) = per group by p.user_id
  ) x
  where x.s > 0 and x.a > 0 and not exists (select 1 from admin_int.medal_discards q where q.period = per and q.user_id = x.user_id)
$$;

-- `place` is among everyone who takes part; `done` are the days with something new, out of `need`.
create or replace function public.app_progress_report(p_month text, p_score int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  per text;
  total int;
  before int;
begin
  if me is null then raise exception 'medal:auth_required'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_score is null or p_score not between 0 and 100 then raise exception 'medal:bad_value'; end if;
  if p_month < '2027-01' or now() < (p_month || '-01')::date - interval '14 hours' or now() > (p_month || '-01')::date + interval '1 month 3 days 12 hours' then raise exception 'medal:closed'; end if;
  insert into admin_int.progress_months as x (user_id, month, score, actions) values (me, p_month, p_score, admin_int.month_actions(me, p_month))
  on conflict (user_id, month) do update set score = excluded.score, actions = excluded.actions, updated_at = now();
  per := admin_int.medal_period(p_month);
  select sum(x.actions) into total from admin_int.progress_months x where x.user_id = me and admin_int.medal_period(x.month) = per;
  select coalesce(max(y.actions), 0) into before from admin_int.progress_days y where y.user_id = me and y.period = per;
  if total > before then
    insert into admin_int.progress_days as y (user_id, day, period, actions, gained) values (me, (now() at time zone 'UTC')::date, per, total, total - before)
    on conflict (user_id, day) do update set actions = excluded.actions, gained = y.gained + excluded.gained where y.period = excluded.period;
  end if;
  return jsonb_build_object('period', per, 'need', admin_int.medal_min(),
    'done', (select count(*) from admin_int.progress_days y where y.user_id = me and y.period = per),
    'of', (select count(*) from admin_int.medal_table(per)), 'place', (select t.pos from admin_int.medal_table(per) t where t.user_id = me));
end $$;

-- Once a day: the two months that ended, three days later, wait for the founding team.
create or replace function admin_int.medals_close() returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  insert into admin_int.medal_periods (period, status)
  select to_char(s, 'YYYY-MM'), case when exists (select 1 from admin_int.medal_table(to_char(s, 'YYYY-MM')) t where t.days >= admin_int.medal_min()) then 'review' else 'empty' end
  from generate_series(timestamp '2027-01-01', (now() at time zone 'UTC') - interval '2 months 3 days 12 hours', interval '2 months') s
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- For the founding team: the periods that wait and the one that is running, with the first five of each and what helps to
-- judge them. Never what they wrote.
create function public.app_medal_admin() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or admin_int.role_of(auth.uid()) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('period', p.period, 'status', p.status, 'need', admin_int.medal_min(), 'people', (
      select coalesce(jsonb_agg(jsonb_build_object('user_id', t.user_id, 'score', t.avg, 'days', t.days, 'actions', t.actions,
        'top_day', (select max(y.gained) from admin_int.progress_days y where y.user_id = t.user_id and y.period = p.period),
        'late', (select count(*) from public.gym_workouts g where g.user_id = t.user_id and g.deleted_at is null and admin_int.medal_period(to_char(g.date, 'YYYY-MM')) = p.period and g.created_at >= g.date + interval '2 days 12 hours'),
        'quick', (select count(*) from public.tasks k where k.user_id = t.user_id and k.deleted_at is null and k.recurrence ->> 'type' = 'none'
          and admin_int.medal_period(to_char(k.completed_at at time zone 'UTC', 'YYYY-MM')) = p.period and k.completed_at < k.created_at + interval '10 minutes')) order by t.pos, t.user_id), '[]')
      from (select * from admin_int.medal_table(p.period) z where p.status = 'running' or z.days >= admin_int.medal_min() order by z.pos, z.user_id limit 5) t)) order by p.period), '[]')
    from (
      select m.period, m.status from admin_int.medal_periods m where m.status = 'review'
      union all
      select c.period, 'running' from (select admin_int.medal_period(to_char(now() at time zone 'UTC', 'YYYY-MM')) as period) c
      where c.period >= '2027-01' and not exists (select 1 from admin_int.medal_periods m where m.period = c.period)
    ) p
  );
end $$;

-- Yes: the medal and a week of Iglu Member, only for the first one. No: that person is out of these two months.
create function public.app_medal_decide(p_period text, p_user uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  w record;
begin
  if me is null or admin_int.role_of(me) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  if p_user = me then raise exception 'medal:own'; end if;
  perform 1 from admin_int.medal_periods m where m.period = p_period and m.status = 'review' for update;
  if not found or p_ok is null then raise exception 'medal:not_pending'; end if;
  select * into w from admin_int.medal_table(p_period) t where t.user_id = p_user and t.days >= admin_int.medal_min();
  if not found then raise exception 'medal:not_pending'; end if;
  if not p_ok then
    insert into admin_int.medal_discards (period, user_id, by_user) values (p_period, p_user, me);
    if not exists (select 1 from admin_int.medal_table(p_period) t where t.days >= admin_int.medal_min()) then
      update admin_int.medal_periods m set status = 'empty', decided_by = me where m.period = p_period;
    end if;
    return;
  end if;
  if exists (select 1 from admin_int.medal_table(p_period) t where t.days >= admin_int.medal_min() and t.pos < w.pos) then raise exception 'medal:not_first'; end if;
  update admin_int.medal_periods m set status = 'given', decided_by = me where m.period = p_period;
  insert into public.app_medals (user_id, period, score) values (p_user, p_period, w.avg);
  -- a week from now, or on top of what is left. Who has it without an end keeps it like that
  insert into public.app_members as m (user_id, card, until, source) values (p_user, case when random() < 0.5 then 'silver' else 'black' end, now() + interval '7 days', 'medal')
  on conflict (user_id) do update set
    since = case when m.until <= now() then now() else m.since end,
    source = case when m.until is null then m.source else 'medal' end,
    until = greatest(m.until, case when m.until is not null then now() end) + interval '7 days', updated_at = now();
  insert into admin_int.member_log (by_user, user_id, given) values (me, p_user, true);
end $$;

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_medal_admin(), public.app_medal_decide(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.app_medal_admin(), public.app_medal_decide(text, uuid, boolean) to authenticated;
notify pgrst, 'reload schema';
