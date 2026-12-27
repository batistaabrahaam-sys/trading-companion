-- Real push notifications: they arrive with the app closed. Every minute (0021) the `push` Edge Function
-- claims what is due and sends it to each device of the user.

create schema if not exists push_int;
revoke all on schema push_int from public, anon, authenticated;

-- one row. The function creates the signing keys the first time it runs; nobody else can read them
create table push_int.config (
  one boolean primary key default true check (one),
  call_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_jwk jsonb,
  last_run timestamptz not null default now()
);
insert into push_int.config default values;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at desc);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
-- no policies: only the functions below read or write it

-- notices asked for by the user (the test button)
create table push_int.queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  body text not null,
  url text not null,
  created_at timestamptz not null default now()
);

create function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$
  select c.public_key from push_int.config c where auth.uid() is not null
$$;

create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'push:auth_required'; end if;
  -- only the push services of real browsers: the server will call this address
  if p_endpoint is null or char_length(p_endpoint) > 1000 or p_endpoint !~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
  then raise exception 'push:bad_endpoint'; end if;
  if p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$' or p_auth !~ '^[A-Za-z0-9_-]{16,40}$' then raise exception 'push:bad_keys'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  -- the ten latest devices
  delete from public.push_subscriptions s where s.user_id = uid and s.id not in (
    select x.id from public.push_subscriptions x where x.user_id = uid order by x.created_at desc, x.id limit 10);
end $$;

create function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()
$$;

create function public.push_test() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'push:auth_required'; end if;
  if (select count(*) from push_int.queue q where q.user_id = auth.uid()) >= 2 then return; end if;
  insert into push_int.queue (user_id, title, body, url)
  values (auth.uid(), 'Las notificaciones funcionan', 'Esta llegó desde el servidor, aunque la app esté cerrada.', '/app/settings');
end $$;

-- a time zone Postgres knows, so one bad value cannot stop everyone's notices
create function push_int.zone(z text) returns text
language plpgsql stable set search_path = '' as $$
begin
  perform now() at time zone z;
  return coalesce(z, 'UTC');
exception when others then return 'UTC';
end $$;

-- everything that falls due after t0 and up to t1, for people with a device listening
create function push_int.due(t0 timestamptz, t1 timestamptz)
returns table (user_id uuid, title text, body text, url text, tag text)
language sql stable security definer set search_path = '' as $$
  with people as materialized (
    select p.id, push_int.zone(p.settings ->> 'timezone') as tz, coalesce(p.settings ->> 'showTrading', 'true') <> 'false' as trading
    from public.profiles p
    where p.settings ->> 'notifications' = 'true' and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  )
  -- reminders: a time of day in the user's zone
  select r.user_id, r.title, 'Recordatorio, ' || r.time, '/app/routines', 'reminder:' || r.id
  from public.reminders r
  join people u on u.id = r.user_id
  cross join lateral generate_series((t0 at time zone u.tz)::date, (t1 at time zone u.tz)::date, interval '1 day') d
  where r.deleted_at is null and r.enabled and r.time ~ '^([01]\d|2[0-3]):[0-5]\d$'
    and (r.repeat = 'daily' or (r.repeat = 'weekdays' and extract(isodow from d) <= 5) or (r.repeat = 'once' and r.date = d::date))
    and (d::date + r.time::time) at time zone u.tz > t0 and (d::date + r.time::time) at time zone u.tz <= t1

  union all
  -- market sessions: some minutes before they open, in the market's zone
  select s.user_id, s.name || ' abre en ' || s.reminder_minutes || ' min',
    'Inicio ' || to_char(o.at at time zone u.tz, 'HH24:MI') || '. Revisa tu checklist.', '/app/sessions', 'session:' || s.id
  from public.sessions s
  join people u on u.id = s.user_id and u.trading
  cross join lateral (select push_int.zone(s.timezone) as tz) z
  cross join lateral generate_series((t0 at time zone z.tz)::date, (t1 at time zone z.tz)::date + 1, interval '1 day') d
  cross join lateral (select (d::date + (case when s.start ~ '^([01]\d|2[0-3]):[0-5]\d$' then s.start end)::time) at time zone z.tz as at) o
  where s.deleted_at is null and s.enabled and s.reminder_minutes between 0 and 1440
    and extract(dow from d)::int = any (s.days)
    and o.at - make_interval(mins => s.reminder_minutes) > t0 and o.at - make_interval(mins => s.reminder_minutes) <= t1

  union all
  -- notes: once, or every so many hours, days, weeks or months counted from the first time
  select n.user_id, 'Nota: ' || left(btrim(split_part(btrim(n.content, E' \n\r\t'), E'\n', 1)), 90), 'Recordatorio de tus notas', '/app/notes', 'note:' || n.id
  from public.notes n
  join people u on u.id = n.user_id
  cross join lateral (
    select case when n.reminder ->> 'at' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d' then (n.reminder ->> 'at')::timestamptz end as at,
      n.reminder ->> 'repeat' as rep,
      case when n.reminder ->> 'every' ~ '^\d{1,3}$' then least(365, greatest(1, (n.reminder ->> 'every')::int)) else 1 end as every
  ) r
  cross join lateral (
    select greatest(0, floor(extract(epoch from t0 - r.at) / (r.every * case r.rep when 'hours' then 3600 when 'days' then 86400 when 'weeks' then 604800 else 2678400 end))::int - 1) as k
  ) f
  where n.deleted_at is null and jsonb_typeof(n.reminder) = 'object' and r.at <= t1
    and exists (
      select 1
      from generate_series(case when r.rep = 'once' then 0 else f.k end,
        case r.rep when 'once' then 0 when 'months' then f.k + 4 + f.k / 40 else f.k + 4 end) k
      cross join lateral (
        select case r.rep
          when 'once' then r.at
          when 'hours' then r.at + make_interval(hours => k * r.every)
          when 'days' then ((r.at at time zone u.tz) + make_interval(days => k * r.every)) at time zone u.tz
          when 'weeks' then ((r.at at time zone u.tz) + make_interval(days => 7 * k * r.every)) at time zone u.tz
          when 'months' then ((r.at at time zone u.tz) + make_interval(months => k * r.every)) at time zone u.tz
        end as at
      ) o
      where o.at > t0 and o.at <= t1
    )

  union all
  -- Social Hub activity not read yet
  select s.user_id, coalesce(a.display_name, 'Penguin Companion'),
    case s.type
      when 'follow' then 'Empezó a seguirte' when 'follow_request' then 'Quiere seguirte' when 'follow_accept' then 'Aceptó tu solicitud de seguimiento'
      when 'like' then 'Le gustó tu publicación' when 'comment' then 'Comentó tu publicación' when 'reply' then 'Respondió a tu comentario'
      when 'repost' then 'Compartió tu publicación' when 'mention' then 'Te mencionó' when 'message_request' then 'Quiere enviarte un mensaje'
      when 'group_invite' then 'Te añadió a un grupo' when 'community_invite' then 'Te invitó a una comunidad' when 'community_request' then 'Pidió unirse a tu comunidad'
      when 'community_accept' then 'Aceptó tu solicitud para unirte a la comunidad' when 'community' then 'Publicó en una comunidad' when 'event' then 'Creó un evento'
      when 'challenge' then 'Se unió a tu reto' when 'badge' then 'Conseguiste una insignia' when 'story_reaction' then 'Reaccionó a tu Moment'
      when 'story_reply' then 'Respondió a tu Moment' when 'answer' then 'Respondió a tu pregunta' when 'live' then 'Abrió una sala en directo'
      else 'Tienes un aviso' end,
    '/app/social/notifications', 'social:' || s.type || ':' || coalesce(s.actor_id::text, '')
  from public.social_notifications s
  join people u on u.id = s.user_id
  left join public.social_profiles a on a.id = s.actor_id
  where s.created_at > t0 and s.created_at <= t1 and s.read_at is null

  union all
  -- messages: one notice per chat, without its text
  select m.user_id, case when c.kind = 'group' then c.title else max(p.display_name) end,
    case when c.kind = 'group' then max(p.display_name) || ' escribió en el grupo' when count(*) = 1 then 'Te envió un mensaje' else 'Te envió ' || count(*) || ' mensajes' end,
    '/app/social/messages/' || c.id, 'chat:' || c.id
  from public.social_messages x
  join public.social_conversations c on c.id = x.conversation_id
  join public.social_conversation_members m on m.conversation_id = c.id and m.user_id <> x.sender_id and m.state = 'active'
  join people u on u.id = m.user_id
  join public.social_profiles p on p.id = x.sender_id
  where x.created_at > t0 and x.created_at <= t1 and x.created_at > m.last_read_at and x.kind <> 'system' and not x.hidden and x.deleted_at is null
    and (m.muted_until is null or m.muted_until < now()) and not social_int.blocked(m.user_id, x.sender_id) and not social_int.muted(m.user_id, x.sender_id)
  group by m.user_id, c.id, c.kind, c.title
$$;

-- For the Edge Function only. Takes what is due since the last run, once: two calls at the same time cannot send it twice.
create function public.push_claim(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c push_int.config;
  t1 timestamptz := clock_timestamp();
  out jsonb;
begin
  select * into c from push_int.config for update;
  if p_key is distinct from c.call_key then raise exception 'push:forbidden'; end if;
  if c.public_key is null then return jsonb_build_object('setup', true); end if;
  with due as (
    -- after an outage, nothing older than ten minutes
    select * from push_int.due(greatest(c.last_run, t1 - interval '10 minutes'), t1)
    union all
    select q.user_id, q.title, q.body, q.url, 'test' from push_int.queue q
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
    'title', d.title, 'body', d.body, 'url', d.url, 'tag', d.tag)), '[]'::jsonb)
  into out from due d join public.push_subscriptions s on s.user_id = d.user_id;
  delete from push_int.queue where true;
  update push_int.config set last_run = t1 where one;
  return jsonb_build_object('public_key', c.public_key, 'private_jwk', c.private_jwk, 'items', out);
end $$;

create function public.push_setup(p_key text, p_public text, p_private jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update push_int.config set public_key = p_public, private_jwk = p_private where call_key = p_key and public_key is null;
end $$;

-- devices the push service says no longer exist
create function public.push_drop(p_key text, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from push_int.config where call_key = p_key) then raise exception 'push:forbidden'; end if;
  delete from public.push_subscriptions where id = any (p_ids);
end $$;

revoke all on all functions in schema push_int from public, anon, authenticated;
revoke all on function public.push_public_key(), public.push_subscribe(text, text, text), public.push_unsubscribe(text), public.push_test(),
  public.push_claim(text), public.push_setup(text, text, jsonb), public.push_drop(text, uuid[]) from public, anon, authenticated;
grant execute on function public.push_public_key(), public.push_subscribe(text, text, text), public.push_unsubscribe(text), public.push_test() to authenticated;
grant execute on function public.push_claim(text), public.push_setup(text, text, jsonb), public.push_drop(text, uuid[]) to service_role;

notify pgrst, 'reload schema';
