-- Social Hub, phase 1: social identity, relationships, safety and notifications.
--
-- Every table is protected by Row Level Security. Helper functions that read other
-- users' private data live in the schema `social_int`, which the REST API does not
-- expose, so nobody can call them directly (for example to learn whether someone is
-- a minor). Rollback: supabase/rollbacks/0007_social_core.down.sql
--
-- Age policy: Social Hub requires age 14+ (Spain, LOPDGDD art. 7). Accounts aged 14-17
-- are "protected": always private, messages only from mutual follows, never suggested
-- to other users, listener-only in live rooms. The birth date itself is not stored,
-- only the day the user turns 18.

create extension if not exists pg_trgm;

create schema if not exists social_int;
revoke all on schema social_int from public;
grant usage on schema social_int to authenticated;

-- ---------------------------------------------------------------- staff
create table public.social_staff (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null default 'moderator' check (role in ('moderator', 'admin')),
  created_at timestamptz not null default now()
);
alter table public.social_staff enable row level security;
revoke all on public.social_staff from anon, authenticated;
grant select on public.social_staff to authenticated;
create policy social_staff_self on public.social_staff for select to authenticated
  using (user_id = (select auth.uid()));

create function social_int.is_staff(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_staff s where s.user_id = uid)
$$;

-- ---------------------------------------------------------------- private data
create table public.social_private (
  user_id uuid primary key references auth.users on delete cascade,
  adult_on date not null,
  accepted_rules_at timestamptz not null default now(),
  notif_prefs jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.social_private enable row level security;
revoke all on public.social_private from anon, authenticated;
grant select on public.social_private to authenticated;
grant update (notif_prefs) on public.social_private to authenticated;
create policy social_private_select_own on public.social_private for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_private_update_own on public.social_private for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function social_int.is_minor(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.adult_on > current_date from public.social_private p where p.user_id = uid), false)
$$;

-- ---------------------------------------------------------------- profiles
create table public.social_profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  bio text not null default '' check (char_length(bio) <= 280),
  avatar_path text,
  banner_path text,
  interests text[] not null default '{}' check (cardinality(interests) <= 12),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  dm_policy text not null default 'following' check (dm_policy in ('everyone', 'following', 'mutual', 'nobody')),
  followers_count integer not null default 0,
  following_count integer not null default 0,
  posts_count integer not null default 0,
  suspended_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_profiles_username_trgm on public.social_profiles using gin (username gin_trgm_ops);
create index social_profiles_name_trgm on public.social_profiles using gin (display_name gin_trgm_ops);
create index social_profiles_followers_idx on public.social_profiles (followers_count desc);
alter table public.social_profiles enable row level security;
revoke all on public.social_profiles from anon, authenticated;
grant select on public.social_profiles to authenticated;
grant update (username, display_name, bio, avatar_path, banner_path, interests, visibility, dm_policy)
  on public.social_profiles to authenticated;

create function social_int.is_member(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_profiles p where p.id = uid)
$$;

-- a member who is not suspended by the moderation team
create function social_int.can_act(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_profiles p
    where p.id = uid and (p.suspended_until is null or p.suspended_until < now())
  )
$$;

-- ---------------------------------------------------------------- blocks and mutes
create table public.social_blocks (
  blocker_id uuid not null references public.social_profiles on delete cascade,
  blocked_id uuid not null references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index social_blocks_blocked_idx on public.social_blocks (blocked_id);
alter table public.social_blocks enable row level security;
revoke all on public.social_blocks from anon, authenticated;
grant select, insert, delete on public.social_blocks to authenticated;
create policy social_blocks_select_own on public.social_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));
create policy social_blocks_insert_own on public.social_blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));
create policy social_blocks_delete_own on public.social_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

create function social_int.blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_blocks k
    where (k.blocker_id = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id = a)
  )
$$;

-- the same check for a storage folder name, which may not be a valid id
create function social_int.blocked_text(a text, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_blocks k
    where (k.blocker_id::text = a and k.blocked_id = b) or (k.blocker_id = b and k.blocked_id::text = a)
  )
$$;

create table public.social_mutes (
  muter_id uuid not null references public.social_profiles on delete cascade,
  muted_id uuid not null references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);
alter table public.social_mutes enable row level security;
revoke all on public.social_mutes from anon, authenticated;
grant select, insert, delete on public.social_mutes to authenticated;
create policy social_mutes_own on public.social_mutes for all to authenticated
  using (muter_id = (select auth.uid())) with check (muter_id = (select auth.uid()));

create function social_int.muted(muter uuid, muted uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_mutes m where m.muter_id = muter and m.muted_id = muted)
$$;

-- profiles: visible to every member except across a block
create policy social_profiles_select on public.social_profiles for select to authenticated
  using (id = (select auth.uid()) or not social_int.blocked(id, (select auth.uid())));
create policy social_profiles_update_own on public.social_profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------------------------------------------------------------- follows
create table public.social_follows (
  follower_id uuid not null references public.social_profiles on delete cascade,
  followee_id uuid not null references public.social_profiles on delete cascade,
  status text not null default 'accepted' check (status in ('accepted', 'pending')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index social_follows_followee_idx on public.social_follows (followee_id, status, created_at desc);
create index social_follows_follower_idx on public.social_follows (follower_id, status, created_at desc);
alter table public.social_follows enable row level security;
revoke all on public.social_follows from anon, authenticated;
grant select, insert, delete on public.social_follows to authenticated;
grant update (status) on public.social_follows to authenticated;

create function social_int.follows(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_follows f where f.follower_id = a and f.followee_id = b and f.status = 'accepted')
$$;

create function social_int.mutual(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.follows(a, b) and social_int.follows(b, a)
$$;

-- whether `viewer` may see the content (posts, lists, stories) of `owner`
create function social_int.can_see(owner uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = viewer or (
    not social_int.blocked(owner, viewer) and (
      exists (select 1 from public.social_profiles p where p.id = owner and p.visibility = 'public')
      or social_int.follows(viewer, owner)
    )
  )
$$;

create policy social_follows_select on public.social_follows for select to authenticated
  using (
    follower_id = (select auth.uid()) or followee_id = (select auth.uid()) or (
      status = 'accepted'
      and not social_int.blocked(follower_id, (select auth.uid()))
      and not social_int.blocked(followee_id, (select auth.uid()))
      and (social_int.can_see(follower_id, (select auth.uid())) or social_int.can_see(followee_id, (select auth.uid())))
    )
  );
create policy social_follows_insert on public.social_follows for insert to authenticated
  with check (
    follower_id = (select auth.uid())
    and social_int.is_member((select auth.uid()))
    and not social_int.blocked(follower_id, followee_id)
  );
-- the followee accepts a request
create policy social_follows_accept on public.social_follows for update to authenticated
  using (followee_id = (select auth.uid())) with check (followee_id = (select auth.uid()) and status = 'accepted');
-- unfollow, cancel a request, or remove a follower
create policy social_follows_delete on public.social_follows for delete to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- ---------------------------------------------------------------- notifications
create table public.social_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.social_profiles on delete cascade,
  actor_id uuid references public.social_profiles on delete cascade,
  type text not null check (type in (
    'follow', 'follow_request', 'follow_accept', 'like', 'comment', 'reply', 'repost', 'mention',
    'message_request', 'group_invite', 'community_invite', 'community_request', 'community_accept',
    'community', 'event', 'challenge', 'badge', 'story_reaction', 'story_reply', 'answer', 'live', 'moderation'
  )),
  entity jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index social_notifications_user_idx on public.social_notifications (user_id, created_at desc);
create index social_notifications_unread_idx on public.social_notifications (user_id) where read_at is null;
alter table public.social_notifications enable row level security;
revoke all on public.social_notifications from anon, authenticated;
grant select, delete on public.social_notifications to authenticated;
grant update (read_at) on public.social_notifications to authenticated;
create policy social_notifications_select_own on public.social_notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_notifications_update_own on public.social_notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_notifications_delete_own on public.social_notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- Private realtime channel per user ("user:<id>"): badge updates for notifications and messages.
create policy social_realtime_user_topic on realtime.messages for select to authenticated
  using (realtime.topic() = 'user:' || (select auth.uid())::text);

-- Ping a user's private channel. Never fails the calling statement.
create function social_int.ping(uid uuid, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, 'user:' || uid::text, true);
exception when others then
  null;
end $$;

-- Create a notification, honoring blocks, mutes, preferences and de-duplication.
create function social_int.notify(p_target uuid, p_actor uuid, p_kind text, p_entity jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare
  prefs jsonb;
begin
  if p_target is null or p_target = p_actor then return; end if;
  if p_actor is not null and (social_int.blocked(p_target, p_actor) or social_int.muted(p_target, p_actor)) then return; end if;
  select p.notif_prefs into prefs from public.social_private p where p.user_id = p_target;
  if prefs is not null and (prefs ->> p_kind) = 'false' then return; end if;
  if exists (
    select 1 from public.social_notifications n
    where n.user_id = p_target and n.actor_id is not distinct from p_actor and n.type = p_kind and n.entity = p_entity
      and n.created_at > now() - interval '1 hour'
  ) then return; end if;
  insert into public.social_notifications (user_id, actor_id, type, entity) values (p_target, p_actor, p_kind, p_entity);
  perform social_int.ping(p_target, 'notification', jsonb_build_object('type', p_kind));
end $$;

-- ---------------------------------------------------------------- reports
create table public.social_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users on delete cascade,
  target_type text not null check (target_type in (
    'user', 'post', 'comment', 'message', 'channel_message', 'community', 'story', 'knowledge', 'answer', 'live_room', 'challenge'
  )),
  target_id uuid not null,
  reason text not null check (reason in (
    'spam', 'scam', 'impersonation', 'harassment', 'minor_safety', 'inappropriate', 'misleading_profit', 'violence', 'other'
  )),
  details text not null default '' check (char_length(details) <= 1000),
  community_id uuid,
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  resolution text not null default '' check (char_length(resolution) <= 500),
  resolved_by uuid references auth.users on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index social_reports_open_idx on public.social_reports (status, created_at desc);
create index social_reports_target_idx on public.social_reports (target_type, target_id);
alter table public.social_reports enable row level security;
revoke all on public.social_reports from anon, authenticated;
grant select, insert on public.social_reports to authenticated;
grant update (status, resolution) on public.social_reports to authenticated;
create policy social_reports_insert on public.social_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and status = 'open');
create policy social_reports_select on public.social_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));
create policy social_reports_update_staff on public.social_reports for update to authenticated
  using (social_int.is_staff((select auth.uid()))) with check (social_int.is_staff((select auth.uid())));

-- Hides reported content once several different people report it (later phases add cases).
create function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  null;
end $$;

create function social_int.reports_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.social_reports r
        where r.reporter_id = new.reporter_id and r.created_at > now() - interval '1 day') >= 30 then
      raise exception 'social:rate_limited';
    end if;
    return new;
  end if;
  new.resolved_by := auth.uid();
  new.resolved_at := case when new.status = 'open' then null else now() end;
  return new;
end $$;
create trigger social_reports_guard before insert or update on public.social_reports
  for each row execute function social_int.reports_guard();

create function social_int.reports_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(distinct r.reporter_id) from public.social_reports r
      where r.target_type = new.target_type and r.target_id = new.target_id and r.status = 'open') >= 3 then
    perform social_int.on_report_threshold(new.target_type, new.target_id);
  end if;
  return null;
end $$;
create trigger social_reports_after after insert on public.social_reports
  for each row execute function social_int.reports_after();

-- ---------------------------------------------------------------- profile rules
create function social_int.username_ok(u text) returns boolean
language sql immutable as $$
  select u ~ '^[a-z0-9_]{3,20}$'
    and u !~ '(admin|soporte|support|oficial|official|moderador|moderator|staff|penguin|tradingcompanion|verificad|verified)'
    and u not in ('root', 'system', 'sistema', 'help', 'ayuda', 'security', 'seguridad', 'equipo', 'team', 'me', 'yo', 'null', 'undefined')
$$;

create function social_int.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.username is distinct from old.username and not social_int.username_ok(new.username) then
    raise exception 'social:username_reserved';
  end if;
  if social_int.is_minor(new.id) then
    new.visibility := 'private';
    if new.dm_policy in ('everyone', 'following') then new.dm_policy := 'mutual'; end if;
  end if;
  if new.avatar_path is not null and new.avatar_path not like 'profiles/' || new.id::text || '/%' then
    raise exception 'social:bad_path';
  end if;
  if new.banner_path is not null and new.banner_path not like 'profiles/' || new.id::text || '/%' then
    raise exception 'social:bad_path';
  end if;
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end $$;
create trigger social_profiles_guard before insert or update on public.social_profiles
  for each row execute function social_int.profiles_guard();

-- Join Social Hub. Validates the age (14+) and the username, then creates the profile.
create function public.social_onboard(p_username text, p_display_name text, p_birth_date date, p_interests text[] default '{}')
returns public.social_profiles
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  years int;
  minor boolean;
  stored date;
  row public.social_profiles;
begin
  if uid is null then raise exception 'social:auth_required'; end if;
  if exists (select 1 from public.social_profiles p where p.id = uid) then raise exception 'social:already_member'; end if;
  -- Someone who left Social Hub and comes back keeps the age declared the first time.
  select p.adult_on into stored from public.social_private p where p.user_id = uid;
  if stored is null then
    if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '120 years' then
      raise exception 'social:bad_birth_date';
    end if;
    years := extract(year from age(current_date, p_birth_date))::int;
    if years < 14 then raise exception 'social:min_age'; end if;
    minor := years < 18;
  else
    if stored - interval '4 years' > current_date then raise exception 'social:min_age'; end if;
    minor := stored > current_date;
    update public.social_private p set accepted_rules_at = now() where p.user_id = uid;
  end if;
  p_username := lower(btrim(p_username));
  if not social_int.username_ok(p_username) then raise exception 'social:username_reserved'; end if;
  if exists (select 1 from public.social_profiles p where p.username = p_username) then raise exception 'social:username_taken'; end if;
  if stored is null then
    insert into public.social_private (user_id, adult_on) values (uid, (p_birth_date + interval '18 years')::date);
  end if;
  insert into public.social_profiles (id, username, display_name, interests, visibility, dm_policy)
  values (
    uid, p_username, coalesce(nullif(btrim(p_display_name), ''), p_username),
    coalesce(p_interests[1:12], '{}'),
    case when minor then 'private' else 'public' end,
    case when minor then 'mutual' else 'following' end
  )
  returning * into row;
  return row;
end $$;
revoke all on function public.social_onboard(text, text, date, text[]) from public, anon;
grant execute on function public.social_onboard(text, text, date, text[]) to authenticated;

-- Leave Social Hub: deletes the social profile and everything that hangs from it
-- (posts, comments, follows, Moments, messages, memberships...). Files in Storage are
-- removed by the client first, through the Storage API. The declared age is kept so
-- that leaving and joining again cannot change it.
create function public.social_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'social:auth_required'; end if;
  delete from public.social_profiles p where p.id = uid;
  update public.social_private p set notif_prefs = '{}' where p.user_id = uid;
end $$;
revoke all on function public.social_leave() from public, anon;
grant execute on function public.social_leave() to authenticated;

-- Account status for the signed-in user only (never for others).
create function public.social_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member', social_int.is_member(auth.uid()),
    'protected', social_int.is_minor(auth.uid()),
    'staff', social_int.is_staff(auth.uid()),
    'suspended_until', (select p.suspended_until from public.social_profiles p where p.id = auth.uid() and p.suspended_until > now()),
    'new_account', coalesce((select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = auth.uid()), true)
  )
$$;
revoke all on function public.social_me() from public, anon;
grant execute on function public.social_me() to authenticated;

-- ---------------------------------------------------------------- follow rules
create function social_int.follows_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.social_follows f
        where f.follower_id = new.follower_id and f.created_at > now() - interval '1 day') >= 200 then
      raise exception 'social:rate_limited';
    end if;
    new.status := case
      when exists (select 1 from public.social_profiles p where p.id = new.followee_id and p.visibility = 'private') then 'pending'
      else 'accepted' end;
    new.created_at := now();
  end if;
  return new;
end $$;
create trigger social_follows_guard before insert on public.social_follows
  for each row execute function social_int.follows_guard();

create function social_int.follows_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was boolean := tg_op in ('UPDATE', 'DELETE') and old.status = 'accepted';
  now_ boolean := tg_op in ('INSERT', 'UPDATE') and new.status = 'accepted';
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  if was <> now_ then
    update public.social_profiles set followers_count = greatest(0, followers_count + case when now_ then 1 else -1 end) where id = r.followee_id;
    update public.social_profiles set following_count = greatest(0, following_count + case when now_ then 1 else -1 end) where id = r.follower_id;
  end if;
  if tg_op = 'INSERT' then
    perform social_int.notify(new.followee_id, new.follower_id, case when new.status = 'pending' then 'follow_request' else 'follow' end);
  elsif tg_op = 'UPDATE' and now_ and not was then
    perform social_int.notify(new.follower_id, new.followee_id, 'follow_accept');
  end if;
  return null;
end $$;
create trigger social_follows_after after insert or update or delete on public.social_follows
  for each row execute function social_int.follows_after();

-- a block removes follows in both directions
create function social_int.blocks_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.social_follows f
  where (f.follower_id = new.blocker_id and f.followee_id = new.blocked_id)
     or (f.follower_id = new.blocked_id and f.followee_id = new.blocker_id);
  return null;
end $$;
create trigger social_blocks_after after insert on public.social_blocks
  for each row execute function social_int.blocks_after();

-- making a profile public accepts pending follow requests
create function social_int.profiles_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'private' and new.visibility = 'public' then
    update public.social_follows set status = 'accepted' where followee_id = new.id and status = 'pending';
  end if;
  return null;
end $$;
create trigger social_profiles_after after update of visibility on public.social_profiles
  for each row execute function social_int.profiles_after();

-- ---------------------------------------------------------------- people search and suggestions
-- Protected (minor) accounts never appear in search or suggestions, except to people they follow.
create function public.social_search_people(q text, lim int default 20)
returns setof public.social_profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.social_profiles p
  where social_int.is_member(auth.uid())
    and char_length(btrim(q)) >= 2
    and (p.username ilike '%' || btrim(q) || '%' or p.display_name ilike '%' || btrim(q) || '%')
    and not social_int.blocked(p.id, auth.uid())
    and (not social_int.is_minor(p.id) or p.id = auth.uid() or social_int.follows(p.id, auth.uid()))
  order by (p.username = lower(btrim(q))) desc, p.followers_count desc
  limit least(greatest(lim, 1), 50)
$$;
revoke all on function public.social_search_people(text, int) from public, anon;
grant execute on function public.social_search_people(text, int) to authenticated;

create function public.social_suggested_people(lim int default 8)
returns setof public.social_profiles
language sql stable security definer set search_path = '' as $$
  select p.* from public.social_profiles p
  where social_int.is_member(auth.uid())
    and p.id <> auth.uid()
    and p.visibility = 'public'
    and not social_int.is_minor(p.id)
    and not social_int.blocked(p.id, auth.uid())
    and not exists (select 1 from public.social_follows f where f.follower_id = auth.uid() and f.followee_id = p.id)
  order by
    cardinality(array(select unnest(p.interests) intersect select unnest(
      (select me.interests from public.social_profiles me where me.id = auth.uid())))) desc,
    p.followers_count desc, p.created_at desc
  limit least(greatest(lim, 1), 30)
$$;
revoke all on function public.social_suggested_people(int) from public, anon;
grant execute on function public.social_suggested_people(int) to authenticated;

-- ---------------------------------------------------------------- media storage
-- One private bucket. Files are read through short-lived signed URLs, so each folder's
-- policy mirrors who may see the content. Later phases add folders (posts, stories, dm, ...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', false, 52428800, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg',
  'application/pdf'
])
on conflict (id) do nothing;

create policy social_files_profiles_read on storage.objects for select to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'profiles'
    and not social_int.blocked_text((storage.foldername(name))[2], (select auth.uid()))
  );
create policy social_files_profiles_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'profiles'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy social_files_profiles_update on storage.objects for update to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = 'profiles' and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy social_files_profiles_delete on storage.objects for delete to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = 'profiles' and (storage.foldername(name))[2] = (select auth.uid())::text);

revoke all on all functions in schema social_int from public;
grant execute on all functions in schema social_int to authenticated;
