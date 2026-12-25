-- Rankings of Gym Zone and trading, and the team that can read the Discord prompts.
-- Nobody is listed until they join, with a nickname of their choice. The figures come from what each
-- person logs, so the checks here keep them plausible; they cannot prove them.

create table public.ranking_members (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null check (name ~ '^[[:alnum:]][[:alnum:] _.-]{1,18}[[:alnum:]]$'),
  gym boolean not null default true,
  trading boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index ranking_members_name_idx on public.ranking_members (lower(name));
alter table public.ranking_members enable row level security;
revoke all on public.ranking_members from anon, authenticated;
grant select on public.ranking_members to authenticated;
create policy ranking_members_own on public.ranking_members for select to authenticated
  using (user_id = (select auth.uid()));

-- period: '2026-12' for months, '2026-12-21' (a Monday) for weeks, 'all' for the level
create table public.ranking_entries (
  user_id uuid not null references public.ranking_members on delete cascade,
  board text not null check (board in ('lifts', 'cardio', 'consistency', 'level', 'trading')),
  period text not null,
  value numeric not null,
  detail jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, board, period)
);
create index ranking_entries_board_idx on public.ranking_entries (board, period, value desc);
alter table public.ranking_entries enable row level security;
revoke all on public.ranking_entries from anon, authenticated;
-- no policies: only the functions below read or write it

-- a number of `detail`, or 0; raises when it is out of range
create function social_int.ranking_num(d jsonb, k text, lo numeric, hi numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if d -> k is null or jsonb_typeof(d -> k) = 'null' then return 0; end if;
  if jsonb_typeof(d -> k) <> 'number' then raise exception 'ranking:bad_value'; end if;
  v := (d ->> k)::numeric;
  if v < lo or v > hi then raise exception 'ranking:bad_value'; end if;
  return v;
end $$;

create function public.ranking_join(p_name text, p_gym boolean, p_trading boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'ranking:auth_required'; end if;
  if not (coalesce(p_gym, false) or coalesce(p_trading, false)) then
    delete from public.ranking_members where user_id = uid;
    return;
  end if;
  insert into public.ranking_members (user_id, name, gym, trading)
  values (uid, btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), coalesce(p_gym, false), coalesce(p_trading, false))
  on conflict (user_id) do update set name = excluded.name, gym = excluded.gym, trading = excluded.trading;
  if not coalesce(p_gym, false) then
    delete from public.ranking_entries where user_id = uid and board <> 'trading';
  end if;
  if not coalesce(p_trading, false) then
    delete from public.ranking_entries where user_id = uid and board = 'trading';
  end if;
exception
  when unique_violation then raise exception 'ranking:name_taken';
  when check_violation then raise exception 'ranking:bad_name';
end $$;

-- p_entries: [{board, period, detail}]. The score is computed here, never sent by the client.
create function public.ranking_submit(p_entries jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m public.ranking_members;
  e jsonb;
  d jsonb;
  b text;
  p text;
  running boolean;
  score numeric;
  clean jsonb;
  k text;
  n numeric;
begin
  if uid is null then raise exception 'ranking:auth_required'; end if;
  select * into m from public.ranking_members where user_id = uid;
  if not found then return; end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) > 8 then raise exception 'ranking:bad_value'; end if;

  for e in select * from jsonb_array_elements(p_entries) loop
    b := e ->> 'board';
    p := e ->> 'period';
    d := coalesce(e -> 'detail', '{}'::jsonb);
    if (b = 'trading' and not m.trading) or (b <> 'trading' and not m.gym) then continue; end if;
    -- only the period that is running somewhere in the world: past results are closed
    running := case b
      when 'level' then p = 'all'
      when 'cardio' then p in (to_char(date_trunc('week', now() at time zone 'Pacific/Kiritimati'), 'YYYY-MM-DD'), to_char(date_trunc('week', now() at time zone 'Pacific/Pago_Pago'), 'YYYY-MM-DD'))
      else p in (to_char(now() at time zone 'Pacific/Kiritimati', 'YYYY-MM'), to_char(now() at time zone 'Pacific/Pago_Pago', 'YYYY-MM'))
    end;
    if running is not true then continue; end if;

    clean := '{}'::jsonb;
    score := 0;
    if b = 'lifts' then
      foreach k in array array['bench', 'incline', 'military', 'squat', 'deadlift', 'legpress'] loop
        n := social_int.ranking_num(d, k, 0, case k when 'legpress' then 1000 else 505 end);
        clean := clean || jsonb_build_object(k, n);
        score := score + n;
      end loop;
    elsif b = 'cardio' then
      clean := jsonb_build_object('minutes', social_int.ranking_num(d, 'minutes', 0, 5040), 'km', social_int.ranking_num(d, 'km', 0, 1500),
        'sessions', social_int.ranking_num(d, 'sessions', 0, 60), 'points', social_int.ranking_num(d, 'points', 0, 10080));
      if (clean ->> 'points')::numeric > 2 * (clean ->> 'minutes')::numeric + 1 then raise exception 'ranking:bad_value'; end if;
      score := (clean ->> 'points')::numeric;
    elsif b = 'consistency' then
      clean := jsonb_build_object('streak', social_int.ranking_num(d, 'streak', 0, 31), 'workouts', social_int.ranking_num(d, 'workouts', 0, 62),
        'load', social_int.ranking_num(d, 'load', 0, 100000), 'exercises', social_int.ranking_num(d, 'exercises', 0, 40), 'technique', social_int.ranking_num(d, 'technique', 0, 5));
      -- half is showing up, half is how hard: load, number of exercises and technique
      score := round(50 * least(1, (clean ->> 'streak')::numeric / 6) + 20 * least(1, (clean ->> 'load')::numeric / 8000)
        + 15 * least(1, (clean ->> 'exercises')::numeric / 6) + 15 * (clean ->> 'technique')::numeric / 5, 1);
    elsif b = 'level' then
      clean := jsonb_build_object('level', social_int.ranking_num(d, 'level', 1, 500), 'xp', social_int.ranking_num(d, 'xp', 0, 7000000));
      score := (clean ->> 'xp')::numeric;
    elsif b = 'trading' then
      clean := jsonb_build_object('streak', social_int.ranking_num(d, 'streak', 0, 31), 'days', social_int.ranking_num(d, 'days', 0, 31),
        'wins', social_int.ranking_num(d, 'wins', 0, 31), 'losses', social_int.ranking_num(d, 'losses', 0, 31),
        'winStreak', social_int.ranking_num(d, 'winStreak', 0, 31), 'profit', social_int.ranking_num(d, 'profit', -10000000, 10000000));
      -- consistency first, then wins, and profit last and capped, so size alone does not win
      n := (clean ->> 'profit')::numeric;
      score := round(5 * least(10, (clean ->> 'streak')::numeric)
        + case when (clean ->> 'wins')::numeric + (clean ->> 'losses')::numeric > 0
            then 20 * (clean ->> 'wins')::numeric / ((clean ->> 'wins')::numeric + (clean ->> 'losses')::numeric) else 0 end
        + 2 * least(5, (clean ->> 'winStreak')::numeric)
        + case when n > 0 then least(20, 5 * log(1 + n)) else 0 end, 1);
    else
      raise exception 'ranking:bad_value';
    end if;

    -- nothing done yet: not listed
    if score <= 0 or (b = 'consistency' and (clean ->> 'workouts')::numeric = 0) or (b = 'trading' and (clean ->> 'days')::numeric = 0) then
      delete from public.ranking_entries where user_id = uid and board = b and period = p;
    else
      insert into public.ranking_entries (user_id, board, period, value, detail) values (uid, b, p, score, clean)
      on conflict (user_id, board, period) do update set value = excluded.value, detail = excluded.detail, updated_at = now()
        where public.ranking_entries.detail is distinct from excluded.detail;
    end if;
  end loop;
end $$;

-- p_sort: a figure of `detail` to order by, or null for the score
create function public.ranking_board(p_board text, p_period text, p_sort text default null)
returns table (pos bigint, name text, value numeric, detail jsonb, me boolean)
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select rank() over (order by case when p_sort is null then e.value else (e.detail ->> p_sort)::numeric end desc nulls last) as pos,
      m.name, e.value, e.detail, e.user_id = auth.uid() as me, e.updated_at
    from public.ranking_entries e
    join public.ranking_members m on m.user_id = e.user_id
    where auth.uid() is not null and e.board = p_board and e.period = p_period
      and (p_sort is null or (e.detail ? p_sort and ((e.detail ->> p_sort)::numeric > 0 or p_sort = 'profit')))
      and not social_int.blocked(e.user_id, auth.uid())
      and not exists (select 1 from public.social_profiles s where s.id = e.user_id and s.suspended_until > now())
  )
  select r.pos, r.name, r.value, r.detail, r.me from ranked r
  where r.pos <= 50 or r.me
  order by r.pos, r.updated_at
  limit 101
$$;

-- ------------------------------------------------------------------ app team
create table public.app_team (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_team enable row level security;
revoke all on public.app_team from anon, authenticated;
grant select on public.app_team to authenticated;
create policy app_team_self on public.app_team for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on function public.ranking_join(text, boolean, boolean), public.ranking_submit(jsonb), public.ranking_board(text, text, text) from public, anon;
grant execute on function public.ranking_join(text, boolean, boolean), public.ranking_submit(jsonb), public.ranking_board(text, text, text) to authenticated;
revoke all on function social_int.ranking_num(jsonb, text, numeric, numeric) from public, anon, authenticated;

notify pgrst, 'reload schema';
