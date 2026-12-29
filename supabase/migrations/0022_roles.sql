-- Kinds of user and the administration panel. No row means "Usuario Penguin".
-- The first founder is added by hand with SQL; from then on only a founder changes kinds, with app_set_role().

create table public.app_roles (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('moderator', 'cofounder', 'founder')),
  updated_at timestamptz not null default now()
);
alter table public.app_roles enable row level security;
revoke all on public.app_roles from anon, authenticated;
-- the badge is public inside the app; nobody writes here directly
grant select on public.app_roles to authenticated;
create policy app_roles_read on public.app_roles for select to authenticated using (true);

create schema if not exists admin_int;
revoke all on schema admin_int from public, anon, authenticated;
create table admin_int.role_log (
  id bigint generated always as identity primary key,
  by_user uuid,
  user_id uuid not null,
  old_role text not null,
  new_role text not null,
  created_at timestamptz not null default now()
);

create function admin_int.role_of(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select r.role from public.app_roles r where r.user_id = uid), 'user')
$$;

create function public.app_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  old text;
begin
  if me is null or admin_int.role_of(me) <> 'founder' then raise exception 'admin:forbidden'; end if;
  -- a founder is neither made nor removed from the app
  if p_role is null or p_role not in ('user', 'moderator', 'cofounder') then raise exception 'admin:bad_role'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'admin:not_found'; end if;
  old := admin_int.role_of(p_user);
  if old = 'founder' then raise exception 'admin:founder'; end if;
  if old = p_role then return; end if;
  if p_role = 'user' then delete from public.app_roles where user_id = p_user;
  else
    insert into public.app_roles (user_id, role) values (p_user, p_role)
    on conflict (user_id) do update set role = excluded.role, updated_at = now();
  end if;
  insert into admin_int.role_log (by_user, user_id, old_role, new_role) values (me, p_user, old, p_role);
end $$;

-- Everyone in the app and how much they used it in the last seven days. Only how many: never the content of anything,
-- nor emails, weights or money.
create function public.app_people() returns table (
  id uuid, name text, username text, role text, joined timestamptz, last_active timestamptz,
  tasks int, workouts int, reading_minutes int, notes int, trading_days int, posts int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - interval '7 days';
  -- a day of margin: the days are written in each person's time zone
  d0 date := (now() - interval '6 days')::date;
  d1 date := (now() + interval '1 day')::date;
begin
  if auth.uid() is null or admin_int.role_of(auth.uid()) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  return query
  select u.id,
    coalesce(nullif(btrim(s.display_name), ''), nullif(btrim(p.settings ->> 'displayName'), '')),
    s.username::text,
    admin_int.role_of(u.id),
    u.created_at,
    greatest(u.last_sign_in_at, p.server_updated_at,
      (select max(x.refreshed_at at time zone 'UTC') from auth.sessions x where x.user_id = u.id),
      (select max(x.server_updated_at) from public.tasks x where x.user_id = u.id),
      (select max(x.server_updated_at) from public.gym_workouts x where x.user_id = u.id),
      (select max(x.server_updated_at) from public.notes x where x.user_id = u.id)),
    ((select count(*) from public.tasks t cross join lateral jsonb_array_elements_text(case when jsonb_typeof(t.completions) = 'array' then t.completions else '[]' end) c
       where t.user_id = u.id and t.deleted_at is null and c ~ '^\d{4}-\d\d-\d\d$' and c between d0::text and d1::text)
     + (select count(*) from public.tasks t where t.user_id = u.id and t.deleted_at is null and coalesce(t.recurrence ->> 'type', 'none') = 'none' and t.completed_at > since))::int,
    (select count(*) from public.gym_workouts g where g.user_id = u.id and g.deleted_at is null and g.date between d0 and d1)::int,
    (select coalesce(sum(case when e.value ~ '^\d{1,6}(\.\d+)?$' then e.value::numeric end), 0) / 60 from public.books b
       cross join lateral jsonb_each_text(case when jsonb_typeof(b.reading_log) = 'object' then b.reading_log else '{}' end) e
       where b.user_id = u.id and b.deleted_at is null and e.key between d0::text and d1::text)::int,
    (select count(*) from public.notes n where n.user_id = u.id and n.deleted_at is null and n.created_at > since)::int,
    (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(p.settings -> 'trading' -> 'days') = 'array' then p.settings -> 'trading' -> 'days' else '[]' end) c
       where c between d0::text and d1::text)::int,
    (select count(*) from public.social_posts o where o.author_id = u.id and o.removed_at is null and o.created_at > since)::int
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.social_profiles s on s.id = u.id
  order by 6 desc nulls last;
end $$;

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_set_role(uuid, text), public.app_people() from public, anon, authenticated;
grant execute on function public.app_set_role(uuid, text), public.app_people() to authenticated;

notify pgrst, 'reload schema';
