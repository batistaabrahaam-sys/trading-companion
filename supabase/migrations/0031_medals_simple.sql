-- The founding team asked to take out the rules of 0030: the medal goes back to how 0029 left it, given by itself to the best
-- average with at least 20 records in the two months.
-- Rollback: run 0030 again.
drop function public.app_medal_admin(), public.app_medal_decide(text, uuid, boolean);
create or replace function admin_int.medal_min() returns int language sql immutable set search_path = '' as $$ select 20 $$;

create or replace function admin_int.month_actions(uid uuid, m text) returns int
language sql stable security definer set search_path = '' as $$
  select (
    (select count(*) from public.tasks t where t.user_id = uid and t.deleted_at is null and t.recurrence ->> 'type' = 'none' and to_char(t.completed_at at time zone 'UTC', 'YYYY-MM') = m)
    + (select count(distinct (t.id, d)) from public.tasks t cross join lateral jsonb_array_elements_text(case when jsonb_typeof(to_jsonb(t.completions)) = 'array' then to_jsonb(t.completions) else '[]' end) d
       where t.user_id = uid and t.deleted_at is null and t.recurrence ->> 'type' <> 'none' and d like m || '-__')
    + (select count(*) from public.gym_workouts g where g.user_id = uid and g.deleted_at is null and to_char(g.date, 'YYYY-MM') = m and (g.duration_min is not null or jsonb_array_length(g.exercises) > 0))
    + (select count(distinct d) from public.profiles p cross join lateral jsonb_array_elements_text(case when jsonb_typeof(p.settings -> 'trading' -> 'days') = 'array' then p.settings -> 'trading' -> 'days' else '[]' end) d
       where p.id = uid and d like m || '-__')
    + (select count(distinct k.key) from public.books b cross join lateral jsonb_each(case when jsonb_typeof(b.reading_log) = 'object' then b.reading_log else '{}' end) k
       where b.user_id = uid and b.deleted_at is null and k.key like m || '-__')
  )::int
$$;

create or replace function public.app_progress_report(p_month text, p_score int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  per text;
  mine record;
begin
  if me is null then raise exception 'medal:auth_required'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_score is null or p_score not between 0 and 100 then raise exception 'medal:bad_value'; end if;
  if p_month < '2027-01' or now() < (p_month || '-01')::date - interval '14 hours' or now() > (p_month || '-01')::date + interval '1 month 3 days 12 hours' then raise exception 'medal:closed'; end if;
  insert into admin_int.progress_months as x (user_id, month, score, actions) values (me, p_month, p_score, admin_int.month_actions(me, p_month))
  on conflict (user_id, month) do update set score = excluded.score, actions = excluded.actions, updated_at = now();
  per := admin_int.medal_period(p_month);
  select sum(x.score) as s, sum(x.actions) as a into mine from admin_int.progress_months x where x.user_id = me and admin_int.medal_period(x.month) = per;
  return (
    select jsonb_build_object('period', per, 'done', mine.a, 'need', admin_int.medal_min(), 'of', count(*),
      'place', case when mine.a >= admin_int.medal_min() then 1 + count(*) filter (where (o.s, o.a) > (mine.s, mine.a)) end)
    from (select sum(x.score) as s, sum(x.actions) as a from admin_int.progress_months x where admin_int.medal_period(x.month) = per group by x.user_id
      having sum(x.actions) >= admin_int.medal_min()) o
  );
end $$;

create or replace function admin_int.medals_close() returns int
language plpgsql security definer set search_path = '' as $$
declare
  per text;
  w record;
  n int := 0;
begin
  for per in
    select to_char(s, 'YYYY-MM') from generate_series(timestamp '2027-01-01', (now() at time zone 'UTC') - interval '2 months 3 days 12 hours', interval '2 months') s
    where not exists (select 1 from admin_int.medal_periods p where p.period = to_char(s, 'YYYY-MM'))
  loop
    insert into admin_int.medal_periods (period) values (per) on conflict do nothing;
    if not found then continue; end if;
    update admin_int.progress_months x set actions = admin_int.month_actions(x.user_id, x.month) where admin_int.medal_period(x.month) = per;
    for w in
      select r.user_id, r.s from (
        select x.user_id, sum(x.score) as s, rank() over (order by sum(x.score) desc, sum(x.actions) desc) as pos
        from admin_int.progress_months x where admin_int.medal_period(x.month) = per group by x.user_id having sum(x.actions) >= admin_int.medal_min() and sum(x.score) > 0
      ) r where r.pos = 1
    loop
      insert into public.app_medals (user_id, period, score) values (w.user_id, per, w.s / 2.0);
      -- a week from now, or on top of what is left. Who has it without an end keeps it like that
      insert into public.app_members as m (user_id, card, until, source) values (w.user_id, case when random() < 0.5 then 'silver' else 'black' end, now() + interval '7 days', 'medal')
      on conflict (user_id) do update set
        since = case when m.until <= now() then now() else m.since end,
        source = case when m.until is null then m.source else 'medal' end,
        until = greatest(m.until, case when m.until is not null then now() end) + interval '7 days', updated_at = now();
      insert into admin_int.member_log (by_user, user_id, given) values (null, w.user_id, true);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
drop function admin_int.medal_table(text);
drop table admin_int.progress_days, admin_int.medal_discards;
alter table admin_int.medal_periods drop column status, drop column decided_by;
notify pgrst, 'reload schema';
