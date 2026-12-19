-- Social Hub, phase 6: Live Rooms (voice rooms served by LiveKit).
-- The database decides who may enter, speak or moderate; the server route
-- /api/social/live/token signs LiveKit access only for active participants.
-- Minors (14-17) can only listen, cannot raise their hand and are hidden from other participants.
-- Rollback: supabase/rollbacks/0012_social_live.down.sql

create table public.social_live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.social_profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  description text not null default '' check (char_length(description) <= 500),
  topic text check (topic is null or topic ~ '^[a-z0-9-]{2,32}$'),
  visibility text not null default 'public' check (visibility in ('public', 'followers', 'community')),
  community_id uuid references public.social_communities on delete cascade,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended')),
  scheduled_for timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  max_speakers integer not null default 6 check (max_speakers between 1 and 12),
  max_listeners integer not null default 200 check (max_listeners between 2 and 500),
  participants_count integer not null default 0,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  check ((visibility = 'community') = (community_id is not null))
);
create index social_live_rooms_status_idx on public.social_live_rooms (status, scheduled_for, started_at desc);
create index social_live_rooms_host_idx on public.social_live_rooms (host_id, created_at desc);
create index social_live_rooms_community_idx on public.social_live_rooms (community_id) where community_id is not null;

create table public.social_live_participants (
  room_id uuid not null references public.social_live_rooms on delete cascade,
  user_id uuid not null references public.social_profiles on delete cascade,
  role text not null default 'listener' check (role in ('host', 'speaker', 'listener')),
  hand_raised boolean not null default false,
  -- removed by the host: cannot come back to this room
  removed boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  left_at timestamptz,
  primary key (room_id, user_id)
);
create index social_live_participants_user_idx on public.social_live_participants (user_id) where left_at is null;
create index social_live_participants_active_idx on public.social_live_participants (room_id) where left_at is null;

-- ---------------------------------------------------------------- visibility
create function social_int.room_visible(host uuid, vis text, cid uuid, is_hidden boolean, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.is_member(viewer) and not social_int.blocked(host, viewer)
    and (not is_hidden or host = viewer or social_int.is_staff(viewer))
    and case vis
      when 'public' then social_int.can_see(host, viewer)
      when 'followers' then host = viewer or social_int.follows(viewer, host)
      else social_int.in_community(cid, viewer)
    end
$$;
create function social_int.can_see_room(room uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_live_rooms r
    where r.id = room and social_int.room_visible(r.host_id, r.visibility, r.community_id, r.hidden, viewer)
  )
$$;
create function social_int.room_host(room uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.host_id from public.social_live_rooms r where r.id = room
$$;

alter table public.social_live_rooms enable row level security;
revoke all on public.social_live_rooms from anon, authenticated;
grant select, delete on public.social_live_rooms to authenticated;
grant insert (title, description, topic, visibility, community_id, scheduled_for, max_speakers, max_listeners)
  on public.social_live_rooms to authenticated;
grant update (title, description) on public.social_live_rooms to authenticated;
create policy social_live_rooms_select on public.social_live_rooms for select to authenticated
  using (social_int.room_visible(host_id, visibility, community_id, hidden, (select auth.uid())));
create policy social_live_rooms_insert on public.social_live_rooms for insert to authenticated
  with check (social_int.can_act((select auth.uid())));
create policy social_live_rooms_update on public.social_live_rooms for update to authenticated
  using (host_id = (select auth.uid()) and status <> 'ended') with check (host_id = (select auth.uid()));
-- a live room is ended first (social_live_end); rooms that are not live can be deleted
create policy social_live_rooms_delete on public.social_live_rooms for delete to authenticated
  using ((host_id = (select auth.uid()) or social_int.is_staff((select auth.uid()))) and status <> 'live');

alter table public.social_live_participants enable row level security;
revoke all on public.social_live_participants from anon, authenticated;
grant select on public.social_live_participants to authenticated;
-- who is in a room: everyone who can see the room, except minors, whom only they themselves and staff see
-- (minors cannot speak or raise their hand, so the host never needs to act on them)
create policy social_live_participants_select on public.social_live_participants for select to authenticated
  using (
    social_int.can_see_room(room_id, (select auth.uid()))
    and not social_int.blocked(user_id, (select auth.uid()))
    and (
      user_id = (select auth.uid())
      or not social_int.is_minor(user_id)
      or social_int.is_staff((select auth.uid()))
    )
  );

-- ---------------------------------------------------------------- realtime: live:<room>
create function social_int.in_live_topic(topic text, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^live:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then social_int.can_see_room(substring(topic from 6)::uuid, uid)
    else false
  end
$$;
create function social_int.live_event(room uuid, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, 'live:' || room::text, true);
exception when others then
  null;
end $$;
-- read only: rooms change through the functions below, which broadcast to the topic
create policy social_realtime_live_read on realtime.messages for select to authenticated
  using (social_int.in_live_topic(realtime.topic(), (select auth.uid())));

-- ---------------------------------------------------------------- rules
create function social_int.live_rooms_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    if new.title is distinct from old.title or new.description is distinct from old.description then
      new.title := btrim(new.title);
      new.flags := social_int.content_flags(new.title || ' ' || new.description);
    end if;
    return new;
  end if;
  new.host_id := uid;
  if social_int.is_minor(uid) then raise exception 'social:listener_only'; end if;
  if (select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = uid) then
    raise exception 'social:new_account';
  end if;
  if (select count(*) from public.social_live_rooms r where r.host_id = uid and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'social:rate_limited';
  end if;
  if new.community_id is not null then
    new.visibility := 'community';
    if not social_int.community_can(new.community_id, uid, 'manage_events') then raise exception 'social:forbidden'; end if;
  elsif new.visibility = 'community' then
    raise exception 'social:forbidden';
  end if;
  if new.scheduled_for is null then
    -- one live room per host at a time
    if exists (select 1 from public.social_live_rooms r where r.host_id = uid and r.status = 'live') then
      raise exception 'social:limit';
    end if;
    new.status := 'live';
    new.started_at := now();
  else
    if new.scheduled_for < now() then raise exception 'social:event_in_past'; end if;
    if new.scheduled_for > now() + interval '30 days' then raise exception 'social:limit'; end if;
    new.status := 'scheduled';
    new.started_at := null;
  end if;
  new.title := btrim(new.title);
  new.ended_at := null;
  new.participants_count := 0;
  new.hidden := false;
  new.created_at := now();
  new.flags := social_int.content_flags(new.title || ' ' || new.description);
  return new;
end $$;
create trigger social_live_rooms_guard before insert or update on public.social_live_rooms
  for each row execute function social_int.live_rooms_guard();

-- Tells the host's audience that a room has started: community members, or followers.
create function social_int.live_announce(room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_live_rooms;
  f uuid;
begin
  select * into r from public.social_live_rooms x where x.id = room;
  if r.community_id is not null then
    perform social_int.notify_members(r.community_id, r.host_id, 'live', jsonb_build_object('room_id', r.id, 'title', r.title));
    return;
  end if;
  for f in
    select fo.follower_id from public.social_follows fo
    where fo.followee_id = r.host_id and fo.status = 'accepted'
    order by fo.created_at desc limit 500
  loop
    perform social_int.notify(f, r.host_id, 'live', jsonb_build_object('room_id', r.id, 'title', r.title));
  end loop;
end $$;

create function social_int.live_rooms_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'live' then
    insert into public.social_live_participants (room_id, user_id, role) values (new.id, new.host_id, 'host');
    update public.social_live_rooms set participants_count = 1 where id = new.id;
    perform social_int.live_announce(new.id);
  end if;
  return null;
end $$;
create trigger social_live_rooms_after after insert on public.social_live_rooms
  for each row execute function social_int.live_rooms_after();

create function social_int.live_recount(room uuid) returns void
language sql security definer set search_path = '' as $$
  update public.social_live_rooms r
  set participants_count = (select count(*) from public.social_live_participants p where p.room_id = room and p.left_at is null)
  where r.id = room
$$;

-- People whose app stopped sending pings (closed tab, lost connection) leave after 2 minutes;
-- a room whose host has been away for 5 minutes ends.
create function social_int.live_sweep(room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  update public.social_live_participants p set left_at = p.last_seen, hand_raised = false
  where p.room_id = room and p.left_at is null and p.role <> 'host' and p.last_seen < now() - interval '2 minutes';
  get diagnostics n = row_count;
  if exists (
    select 1 from public.social_live_rooms r join public.social_live_participants p on p.room_id = r.id and p.user_id = r.host_id
    where r.id = room and r.status = 'live' and (p.left_at is not null or p.last_seen < now() - interval '5 minutes')
  ) then
    perform social_int.live_close(room);
  elsif n > 0 then
    perform social_int.live_recount(room);
    perform social_int.live_event(room, 'participants', '{}');
  end if;
end $$;

create function social_int.live_close(room uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.social_live_rooms set status = 'ended', ended_at = now(), participants_count = 0
  where id = room and status <> 'ended';
  update public.social_live_participants set left_at = now(), hand_raised = false
  where room_id = room and left_at is null;
  perform social_int.live_event(room, 'ended', '{}');
end $$;

-- ---------------------------------------------------------------- actions
create function public.social_live_start(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_live_rooms;
begin
  select * into r from public.social_live_rooms x where x.id = p_room for update;
  if r.id is null or r.host_id <> auth.uid() then raise exception 'social:forbidden'; end if;
  if r.status = 'ended' then raise exception 'social:room_ended'; end if;
  if r.status = 'live' then return; end if;
  if exists (select 1 from public.social_live_rooms x where x.host_id = r.host_id and x.status = 'live') then
    raise exception 'social:limit';
  end if;
  update public.social_live_rooms set status = 'live', started_at = now() where id = p_room;
  insert into public.social_live_participants (room_id, user_id, role) values (p_room, r.host_id, 'host')
  on conflict (room_id, user_id) do update set role = 'host', left_at = null, last_seen = now(), joined_at = now();
  perform social_int.live_recount(p_room);
  perform social_int.live_announce(p_room);
  perform social_int.live_event(p_room, 'started', '{}');
end $$;

create function public.social_live_end(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_live_rooms;
begin
  select * into r from public.social_live_rooms x where x.id = p_room;
  if r.id is null or (r.host_id <> auth.uid() and not social_int.is_staff(auth.uid())) then
    raise exception 'social:forbidden';
  end if;
  perform social_int.live_close(p_room);
end $$;

-- Enter a live room. Returns the role: host, speaker or listener.
create function public.social_live_join(p_room uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.social_live_rooms;
  p public.social_live_participants;
  active integer;
begin
  if not social_int.can_act(uid) then raise exception 'social:forbidden'; end if;
  perform social_int.live_sweep(p_room);
  select * into r from public.social_live_rooms x where x.id = p_room for update;
  if r.id is null or not social_int.room_visible(r.host_id, r.visibility, r.community_id, r.hidden, uid) then
    raise exception 'social:not_found';
  end if;
  if r.status = 'ended' then raise exception 'social:room_ended'; end if;
  if r.status = 'scheduled' then raise exception 'social:not_started'; end if;
  select * into p from public.social_live_participants x where x.room_id = p_room and x.user_id = uid;
  if p.removed then raise exception 'social:removed_from_room'; end if;
  if p.user_id is null or p.left_at is not null then
    select count(*) into active from public.social_live_participants x where x.room_id = p_room and x.left_at is null;
    if active >= r.max_listeners + r.max_speakers + 1 then raise exception 'social:room_full'; end if;
  end if;
  insert into public.social_live_participants (room_id, user_id, role)
  values (p_room, uid, case when uid = r.host_id then 'host' else 'listener' end)
  on conflict (room_id, user_id) do update set
    left_at = null,
    last_seen = now(),
    joined_at = case when social_live_participants.left_at is null then social_live_participants.joined_at else now() end,
    -- coming back after leaving starts as a listener again
    role = case when uid = r.host_id then 'host'
                when social_live_participants.left_at is null then social_live_participants.role
                else 'listener' end,
    hand_raised = case when social_live_participants.left_at is null then social_live_participants.hand_raised else false end
  returning * into p;
  perform social_int.live_recount(p_room);
  perform social_int.live_event(p_room, 'participants', '{}');
  return p.role;
end $$;

create function public.social_live_leave(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if social_int.room_host(p_room) = uid then
    perform social_int.live_close(p_room);
    return;
  end if;
  update public.social_live_participants set left_at = now(), hand_raised = false
  where room_id = p_room and user_id = uid and left_at is null;
  if found then
    perform social_int.live_recount(p_room);
    perform social_int.live_event(p_room, 'participants', '{}');
  end if;
end $$;

-- Sent by the app every ~45 s while in a room. Returns the room status.
create function public.social_live_ping(p_room uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  st text;
begin
  update public.social_live_participants set last_seen = now()
  where room_id = p_room and user_id = auth.uid() and left_at is null;
  perform social_int.live_sweep(p_room);
  select r.status into st from public.social_live_rooms r where r.id = p_room;
  if st = 'live' and not exists (
    select 1 from public.social_live_participants p where p.room_id = p_room and p.user_id = auth.uid() and p.left_at is null
  ) then
    return 'left';
  end if;
  return coalesce(st, 'ended');
end $$;

create function public.social_live_hand(p_room uuid, p_raised boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_raised and social_int.is_minor(auth.uid()) then raise exception 'social:listener_only'; end if;
  update public.social_live_participants set hand_raised = p_raised
  where room_id = p_room and user_id = auth.uid() and left_at is null and role = 'listener';
  if not found then raise exception 'social:forbidden'; end if;
  perform social_int.live_event(p_room, 'participants', '{}');
end $$;

-- The host invites a listener to speak (or moves a speaker back to listening).
create function public.social_live_set_role(p_room uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_live_rooms;
begin
  select * into r from public.social_live_rooms x where x.id = p_room for update;
  if r.id is null or r.host_id <> auth.uid() or r.status <> 'live' then raise exception 'social:forbidden'; end if;
  if p_role not in ('speaker', 'listener') or p_user = r.host_id then raise exception 'social:forbidden'; end if;
  if p_role = 'speaker' then
    if social_int.is_minor(p_user) then raise exception 'social:listener_only'; end if;
    if (select count(*) from public.social_live_participants x
        where x.room_id = p_room and x.left_at is null and x.role = 'speaker') >= r.max_speakers then
      raise exception 'social:limit';
    end if;
  end if;
  update public.social_live_participants set role = p_role, hand_raised = false
  where room_id = p_room and user_id = p_user and left_at is null;
  if not found then raise exception 'social:not_found'; end if;
  perform social_int.live_event(p_room, 'role', jsonb_build_object('user_id', p_user, 'role', p_role));
end $$;

-- The host (or staff) removes someone from the room; they cannot come back to it.
create function public.social_live_remove(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_live_rooms;
begin
  select * into r from public.social_live_rooms x where x.id = p_room;
  if r.id is null or (r.host_id <> auth.uid() and not social_int.is_staff(auth.uid())) or p_user = r.host_id then
    raise exception 'social:forbidden';
  end if;
  insert into public.social_live_participants (room_id, user_id, role, removed, left_at)
  values (p_room, p_user, 'listener', true, now())
  on conflict (room_id, user_id) do update set removed = true, left_at = coalesce(social_live_participants.left_at, now()),
    hand_raised = false, role = 'listener';
  perform social_int.live_recount(p_room);
  perform social_int.live_event(p_room, 'removed', jsonb_build_object('user_id', p_user));
end $$;

-- Used by the server route that signs LiveKit tokens, with the caller's own session:
-- only active participants of a live room get access, and only hosts and speakers may publish audio.
create function public.social_live_token_grant(p_room uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.social_live_participants;
  pr public.social_profiles;
begin
  select x.* into p from public.social_live_participants x
  join public.social_live_rooms r on r.id = x.room_id
  where x.room_id = p_room and x.user_id = uid and x.left_at is null and not x.removed and r.status = 'live';
  if p.user_id is null then raise exception 'social:forbidden'; end if;
  update public.social_live_participants set last_seen = now() where room_id = p_room and user_id = uid;
  select * into pr from public.social_profiles x where x.id = uid;
  return jsonb_build_object(
    'identity', uid,
    'name', pr.display_name,
    'role', p.role,
    'can_publish', p.role in ('host', 'speaker'),
    'hidden', social_int.is_minor(uid)
  );
end $$;

-- ---------------------------------------------------------------- moderation
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  elsif kind = 'channel_message' then update public.social_channel_messages set hidden = true where id = target;
  elsif kind = 'knowledge' then update public.social_knowledge set hidden = true where id = target;
  elsif kind = 'answer' then update public.social_knowledge_answers set hidden = true where id = target;
  elsif kind = 'challenge' then update public.social_challenges set hidden = true where id = target;
  elsif kind = 'live_room' then update public.social_live_rooms set hidden = true where id = target;
  end if;
end $$;

revoke all on function social_int.live_announce(uuid) from public, anon, authenticated;
revoke all on function social_int.live_close(uuid) from public, anon, authenticated;
revoke all on function social_int.live_sweep(uuid) from public, anon, authenticated;
revoke all on function social_int.live_recount(uuid) from public, anon, authenticated;
revoke all on function social_int.live_event(uuid, text, jsonb) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'social_live_start(uuid)', 'social_live_end(uuid)', 'social_live_join(uuid)', 'social_live_leave(uuid)',
    'social_live_ping(uuid)', 'social_live_hand(uuid, boolean)', 'social_live_set_role(uuid, uuid, text)',
    'social_live_remove(uuid, uuid)', 'social_live_token_grant(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
