-- Social Hub, phase 4: Communities.
-- Public and private communities with channels (announcements, chat, education),
-- roles (owner, admin, moderator, member) plus custom roles, events with RSVPs,
-- community posts, files under communities/<community>/<user>/ and live channels over
-- Realtime ("channel:<id>").
--
-- Safety rules enforced here (not in the client):
--   * Private communities: joining is a request that a moderator accepts; their channels,
--     posts, members and files are only visible to members.
--   * Only members can write; moderators can time members out, kick or ban them, and remove
--     messages and posts. A role can only act on lower roles.
--   * Rate limits for creating communities, joining and writing; new accounts (< 24 h)
--     cannot post links; scam patterns are flagged; reported content is hidden after
--     several reports and community moderators see the reports of their community.
-- Rollback: supabase/rollbacks/0010_social_communities.down.sql

-- ---------------------------------------------------------------- tables
create table public.social_communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null check (char_length(btrim(name)) between 3 and 60),
  description text not null default '' check (char_length(description) <= 500),
  category text not null check (category ~ '^[a-z0-9-]{2,32}$'),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  rules text[] not null default '{}' check (cardinality(rules) <= 12),
  cover_path text,
  owner_id uuid references public.social_profiles on delete set null,
  member_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_communities_popular_idx on public.social_communities (member_count desc, created_at desc);
create index social_communities_category_idx on public.social_communities (category, member_count desc);
create index social_communities_name_trgm on public.social_communities using gin (name gin_trgm_ops);
alter table public.social_communities enable row level security;
revoke all on public.social_communities from anon, authenticated;
grant select on public.social_communities to authenticated;
grant update (name, description, category, visibility, rules, cover_path) on public.social_communities to authenticated;
grant delete on public.social_communities to authenticated;

create table public.social_community_roles (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.social_communities on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 30),
  color text not null default '#7c8aa5' check (color ~ '^#[0-9a-f]{6}$'),
  permissions text[] not null default '{}'
    check (permissions <@ array['post_announcements', 'manage_channels', 'manage_events', 'pin_messages', 'moderate']),
  created_at timestamptz not null default now(),
  unique (community_id, name)
);
alter table public.social_community_roles enable row level security;
revoke all on public.social_community_roles from anon, authenticated;
grant select, delete on public.social_community_roles to authenticated;
grant insert (community_id, name, color, permissions) on public.social_community_roles to authenticated;
grant update (name, color, permissions) on public.social_community_roles to authenticated;

create table public.social_community_members (
  community_id uuid not null references public.social_communities on delete cascade,
  user_id uuid not null references public.social_profiles on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  -- pending: asked to join a private community; banned: cannot join again
  status text not null default 'active' check (status in ('active', 'pending', 'banned')),
  custom_role_id uuid references public.social_community_roles on delete set null,
  -- time-out set by moderators: cannot write until then
  muted_until timestamptz,
  notify boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index social_community_members_user_idx on public.social_community_members (user_id, status);
create index social_community_members_status_idx on public.social_community_members (community_id, status, joined_at);
alter table public.social_community_members enable row level security;
revoke all on public.social_community_members from anon, authenticated;
grant select on public.social_community_members to authenticated;
grant update (notify) on public.social_community_members to authenticated;
grant delete on public.social_community_members to authenticated;

create table public.social_channels (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.social_communities on delete cascade,
  name text not null check (name ~ '^[a-z0-9][a-z0-9-]{0,29}$'),
  kind text not null default 'chat' check (kind in ('announcements', 'chat', 'education')),
  topic text not null default '' check (char_length(topic) <= 200),
  position integer not null default 0,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (community_id, name)
);
create index social_channels_community_idx on public.social_channels (community_id, position);
alter table public.social_channels enable row level security;
revoke all on public.social_channels from anon, authenticated;
grant select, delete on public.social_channels to authenticated;
grant insert (community_id, name, kind, topic, position) on public.social_channels to authenticated;
grant update (name, kind, topic, position) on public.social_channels to authenticated;

create table public.social_channel_messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.social_channels on delete cascade,
  community_id uuid not null references public.social_communities on delete cascade,
  sender_id uuid references public.social_profiles on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  attachment jsonb,
  reply_to uuid references public.social_channel_messages on delete set null,
  pinned boolean not null default false,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index social_channel_messages_channel_idx on public.social_channel_messages (channel_id, created_at desc);
create index social_channel_messages_pinned_idx on public.social_channel_messages (channel_id) where pinned;
create index social_channel_messages_sender_idx on public.social_channel_messages (sender_id, created_at desc);
create index social_channel_messages_path_idx on public.social_channel_messages ((attachment ->> 'path')) where attachment is not null;
alter table public.social_channel_messages enable row level security;
revoke all on public.social_channel_messages from anon, authenticated;
grant select on public.social_channel_messages to authenticated;
grant insert (channel_id, body, attachment, reply_to) on public.social_channel_messages to authenticated;

create table public.social_channel_reactions (
  message_id uuid not null references public.social_channel_messages on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '🔥', '🙏')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.social_channel_reactions enable row level security;
revoke all on public.social_channel_reactions from anon, authenticated;
grant select, delete on public.social_channel_reactions to authenticated;
grant insert (message_id, emoji) on public.social_channel_reactions to authenticated;
grant update (emoji) on public.social_channel_reactions to authenticated;

create table public.social_channel_reads (
  channel_id uuid not null references public.social_channels on delete cascade,
  user_id uuid not null references public.social_profiles on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);
alter table public.social_channel_reads enable row level security;
revoke all on public.social_channel_reads from anon, authenticated;
grant select on public.social_channel_reads to authenticated;

create table public.social_community_events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.social_communities on delete cascade,
  created_by uuid references public.social_profiles on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  -- where it happens: a link or a short note ("Live Room del canal #general")
  location text not null default '' check (char_length(location) <= 200),
  starts_at timestamptz not null,
  ends_at timestamptz,
  going_count integer not null default 0,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index social_community_events_idx on public.social_community_events (community_id, starts_at);
alter table public.social_community_events enable row level security;
revoke all on public.social_community_events from anon, authenticated;
grant select, delete on public.social_community_events to authenticated;
grant insert (community_id, title, description, location, starts_at, ends_at) on public.social_community_events to authenticated;
grant update (title, description, location, starts_at, ends_at) on public.social_community_events to authenticated;

create table public.social_event_rsvps (
  event_id uuid not null references public.social_community_events on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index social_event_rsvps_user_idx on public.social_event_rsvps (user_id);
alter table public.social_event_rsvps enable row level security;
revoke all on public.social_event_rsvps from anon, authenticated;
grant select, delete on public.social_event_rsvps to authenticated;
grant insert (event_id) on public.social_event_rsvps to authenticated;

-- community posts point to their community
alter table public.social_posts
  add constraint social_posts_community_id_fkey foreign key (community_id)
  references public.social_communities on delete cascade;

-- ---------------------------------------------------------------- helpers
create function social_int.community_member(cid uuid, uid uuid) returns public.social_community_members
language sql stable security definer set search_path = '' as $$
  select m.* from public.social_community_members m where m.community_id = cid and m.user_id = uid
$$;

create function social_int.in_community(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_community_members m
    where m.community_id = cid and m.user_id = uid and m.status = 'active'
  )
$$;

create function social_int.can_view_community(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.is_member(uid) and (
    exists (select 1 from public.social_communities c where c.id = cid and c.visibility = 'public')
    or social_int.in_community(cid, uid)
    or social_int.is_staff(uid)
  ) and not exists (
    select 1 from public.social_community_members m
    where m.community_id = cid and m.user_id = uid and m.status = 'banned'
  )
$$;

create function social_int.role_rank(r text) returns integer
language sql immutable set search_path = '' as $$
  select case r when 'owner' then 3 when 'admin' then 2 when 'moderator' then 1 else 0 end
$$;

-- What a member may do. Owners and admins may do everything; moderators moderate, pin,
-- post announcements and manage events; custom roles add the permissions they list.
create function social_int.community_can(cid uuid, uid uuid, perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when m.role in ('owner', 'admin') then true
      when m.role = 'moderator' and perm in ('moderate', 'pin_messages', 'post_announcements', 'manage_events') then true
      else coalesce(perm = any (r.permissions), false)
    end
    from public.social_community_members m
    left join public.social_community_roles r on r.id = m.custom_role_id
    where m.community_id = cid and m.user_id = uid and m.status = 'active'
  ), false) or (perm = 'moderate' and social_int.is_staff(uid))
$$;

create function social_int.is_community_admin(cid uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.social_community_members m
    where m.community_id = cid and m.user_id = uid and m.status = 'active' and m.role in ('owner', 'admin')
  )
$$;

create function social_int.channel_community(ch uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.community_id from public.social_channels c where c.id = ch
$$;

create function social_int.in_channel_topic(topic text, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^channel:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then social_int.in_community(social_int.channel_community(substring(topic from 9)::uuid), uid)
    else false
  end
$$;

create function social_int.channel_event(ch uuid, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, 'channel:' || ch::text, true);
exception when others then
  null;
end $$;

-- Notifies active members who keep notifications on (the newest 500 first).
create function social_int.notify_members(cid uuid, actor uuid, kind text, entity jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    select m.user_id from public.social_community_members m
    where m.community_id = cid and m.status = 'active' and m.notify and m.user_id <> actor
    order by m.joined_at desc limit 500
  loop
    perform social_int.notify(r.user_id, actor, kind, entity);
  end loop;
end $$;

create function social_int.community_entity(cid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('community_id', c.id::text, 'community_slug', c.slug)
  from public.social_communities c where c.id = cid
$$;

-- ---------------------------------------------------------------- communities
create function social_int.communities_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.name := btrim(new.name);
  new.description := btrim(new.description);
  new.rules := array(select left(btrim(x), 300) from unnest(new.rules) x where btrim(x) <> '');
  if new.cover_path is not null and new.cover_path not like 'communities/' || new.id::text || '/%' then
    raise exception 'social:bad_path';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger social_communities_guard before update on public.social_communities
  for each row execute function social_int.communities_guard();

create policy social_communities_select on public.social_communities for select to authenticated
  using (social_int.is_member((select auth.uid())));
create policy social_communities_update on public.social_communities for update to authenticated
  using (social_int.is_community_admin(id, (select auth.uid())))
  with check (social_int.is_community_admin(id, (select auth.uid())));
create policy social_communities_delete on public.social_communities for delete to authenticated
  using (owner_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));

-- ---------------------------------------------------------------- roles
create function social_int.roles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.social_community_roles r where r.community_id = new.community_id) >= 20 then
    raise exception 'social:limit';
  end if;
  new.name := btrim(new.name);
  return new;
end $$;
create trigger social_community_roles_guard before insert or update on public.social_community_roles
  for each row execute function social_int.roles_guard();

create policy social_roles_select on public.social_community_roles for select to authenticated
  using (social_int.can_view_community(community_id, (select auth.uid())));
create policy social_roles_insert on public.social_community_roles for insert to authenticated
  with check (social_int.is_community_admin(community_id, (select auth.uid())));
create policy social_roles_update on public.social_community_roles for update to authenticated
  using (social_int.is_community_admin(community_id, (select auth.uid())))
  with check (social_int.is_community_admin(community_id, (select auth.uid())));
create policy social_roles_delete on public.social_community_roles for delete to authenticated
  using (social_int.is_community_admin(community_id, (select auth.uid())));

-- ---------------------------------------------------------------- members
create policy social_cmembers_select on public.social_community_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or (status = 'active' and social_int.can_view_community(community_id, (select auth.uid())))
    or social_int.community_can(community_id, (select auth.uid()), 'moderate')
  );
create policy social_cmembers_update_own on public.social_community_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- leave (or cancel a request); a ban stays
create policy social_cmembers_delete_own on public.social_community_members for delete to authenticated
  using (user_id = (select auth.uid()) and status <> 'banned');

create function social_int.cmembers_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid := coalesce(new.community_id, old.community_id);
  heir uuid;
begin
  update public.social_communities c set member_count = (
    select count(*) from public.social_community_members m where m.community_id = cid and m.status = 'active'
  ) where c.id = cid;
  if tg_op = 'DELETE' and old.role = 'owner' then
    -- the owner left: the most senior admin, moderator or member takes over
    select m.user_id into heir from public.social_community_members m
    where m.community_id = cid and m.status = 'active'
    order by social_int.role_rank(m.role) desc, m.joined_at asc limit 1;
    if heir is null then
      delete from public.social_communities c where c.id = cid;
    else
      update public.social_community_members m set role = 'owner', custom_role_id = null
      where m.community_id = cid and m.user_id = heir;
      update public.social_communities c set owner_id = heir where c.id = cid;
    end if;
  end if;
  return null;
end $$;
create trigger social_community_members_after after insert or update of status or delete on public.social_community_members
  for each row execute function social_int.cmembers_after();

-- ---------------------------------------------------------------- channels
create function social_int.channels_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.social_channels c where c.community_id = new.community_id) >= 30 then
    raise exception 'social:limit';
  end if;
  new.name := lower(btrim(new.name));
  return new;
end $$;
create trigger social_channels_guard before insert or update on public.social_channels
  for each row execute function social_int.channels_guard();

create policy social_channels_select on public.social_channels for select to authenticated
  using (social_int.can_view_community(community_id, (select auth.uid())));
create policy social_channels_insert on public.social_channels for insert to authenticated
  with check (social_int.community_can(community_id, (select auth.uid()), 'manage_channels'));
create policy social_channels_update on public.social_channels for update to authenticated
  using (social_int.community_can(community_id, (select auth.uid()), 'manage_channels'))
  with check (social_int.community_can(community_id, (select auth.uid()), 'manage_channels'));
create policy social_channels_delete on public.social_channels for delete to authenticated
  using (social_int.community_can(community_id, (select auth.uid()), 'manage_channels'));

-- ---------------------------------------------------------------- channel messages
create function social_int.channel_messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ch public.social_channels;
  me public.social_community_members;
begin
  new.sender_id := auth.uid();
  select * into ch from public.social_channels c where c.id = new.channel_id;
  if ch.id is null then raise exception 'social:forbidden'; end if;
  new.community_id := ch.community_id;
  me := social_int.community_member(ch.community_id, new.sender_id);
  if me.user_id is null or me.status <> 'active' or not social_int.can_act(new.sender_id) then
    raise exception 'social:not_in_community';
  end if;
  if me.muted_until is not null and me.muted_until > now() then raise exception 'social:timed_out'; end if;
  if ch.kind = 'announcements' and not social_int.community_can(ch.community_id, new.sender_id, 'post_announcements') then
    raise exception 'social:announcements_only';
  end if;

  new.body := btrim(new.body);
  if new.attachment is not null then
    if jsonb_typeof(new.attachment) <> 'object'
       or (new.attachment ->> 'path') not like 'communities/' || ch.community_id::text || '/' || new.sender_id::text || '/%'
       or not ((new.attachment ->> 'mime') = any (array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])) then
      raise exception 'social:bad_path';
    end if;
    new.attachment := jsonb_strip_nulls(jsonb_build_object(
      'path', new.attachment ->> 'path',
      'mime', new.attachment ->> 'mime',
      'size', (new.attachment ->> 'size')::bigint,
      'name', left(new.attachment ->> 'name', 120),
      'width', (new.attachment ->> 'width')::int,
      'height', (new.attachment ->> 'height')::int
    ));
  elsif new.body = '' then
    raise exception 'social:empty';
  end if;
  if new.reply_to is not null and not exists (
    select 1 from public.social_channel_messages r where r.id = new.reply_to and r.channel_id = new.channel_id
  ) then
    new.reply_to := null;
  end if;

  if (select count(*) from public.social_channel_messages x where x.sender_id = new.sender_id and x.created_at > now() - interval '1 minute') >= 20
     or (select count(*) from public.social_channel_messages x where x.sender_id = new.sender_id and x.created_at > now() - interval '1 day') >= 1000 then
    raise exception 'social:rate_limited';
  end if;
  if char_length(new.body) >= 20 and (
    select count(distinct x.channel_id) from public.social_channel_messages x
    where x.sender_id = new.sender_id and x.body = new.body and x.created_at > now() - interval '10 minutes'
  ) >= 3 then
    raise exception 'social:rate_limited';
  end if;
  if (select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = new.sender_id)
     and new.body ~* 'https?://|www\.' then
    raise exception 'social:new_account_links';
  end if;

  new.flags := social_int.content_flags(new.body);
  new.pinned := false;
  new.hidden := false;
  new.deleted_at := null;
  new.created_at := now();
  return new;
end $$;
create trigger social_channel_messages_guard before insert on public.social_channel_messages
  for each row execute function social_int.channel_messages_guard();

create function social_int.channel_messages_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ch public.social_channels;
begin
  select * into ch from public.social_channels c where c.id = new.channel_id;
  update public.social_channels c set last_message_at = new.created_at where c.id = new.channel_id;
  insert into public.social_channel_reads (channel_id, user_id, last_read_at) values (new.channel_id, new.sender_id, new.created_at)
    on conflict (channel_id, user_id) do update set last_read_at = excluded.last_read_at;
  perform social_int.channel_event(new.channel_id, 'message', jsonb_build_object('id', new.id));
  if ch.kind = 'announcements' then
    perform social_int.notify_members(ch.community_id, new.sender_id, 'community',
      social_int.community_entity(ch.community_id) || jsonb_build_object('channel_id', ch.id::text));
  end if;
  return null;
end $$;
create trigger social_channel_messages_after after insert on public.social_channel_messages
  for each row execute function social_int.channel_messages_after();

create policy social_channel_messages_select on public.social_channel_messages for select to authenticated
  using (
    social_int.in_community(community_id, (select auth.uid()))
    and (not hidden or sender_id = (select auth.uid()) or social_int.community_can(community_id, (select auth.uid()), 'moderate'))
  );
create policy social_channel_messages_insert on public.social_channel_messages for insert to authenticated
  with check (sender_id = (select auth.uid()));

create function social_int.channel_reactions_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.social_channel_reactions := coalesce(new, old);
begin
  perform social_int.channel_event(
    (select m.channel_id from public.social_channel_messages m where m.id = r.message_id),
    'reaction', jsonb_build_object('message_id', r.message_id));
  return null;
end $$;
create trigger social_channel_reactions_after after insert or update or delete on public.social_channel_reactions
  for each row execute function social_int.channel_reactions_after();

create policy social_creactions_select on public.social_channel_reactions for select to authenticated
  using (exists (
    select 1 from public.social_channel_messages m
    where m.id = message_id and social_int.in_community(m.community_id, (select auth.uid()))
  ));
create policy social_creactions_insert on public.social_channel_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.social_channel_messages m
    where m.id = message_id and m.deleted_at is null and social_int.in_community(m.community_id, (select auth.uid()))
  ));
create policy social_creactions_update on public.social_channel_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_creactions_delete on public.social_channel_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create policy social_creads_select on public.social_channel_reads for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- events
create function social_int.events_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.going_count := 0;
    if new.starts_at < now() - interval '5 minutes' then raise exception 'social:event_in_past'; end if;
    if (select count(*) from public.social_community_events e
        where e.community_id = new.community_id and e.created_at > now() - interval '1 day') >= 10 then
      raise exception 'social:rate_limited';
    end if;
  end if;
  new.title := btrim(new.title);
  new.description := btrim(new.description);
  new.location := btrim(new.location);
  return new;
end $$;
create trigger social_community_events_guard before insert or update on public.social_community_events
  for each row execute function social_int.events_guard();

create function social_int.events_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform social_int.notify_members(new.community_id, new.created_by, 'event',
    social_int.community_entity(new.community_id) || jsonb_build_object('event_id', new.id::text));
  return null;
end $$;
create trigger social_community_events_after after insert on public.social_community_events
  for each row execute function social_int.events_after();

create policy social_events_select on public.social_community_events for select to authenticated
  using (social_int.can_view_community(community_id, (select auth.uid())));
create policy social_events_insert on public.social_community_events for insert to authenticated
  with check (social_int.community_can(community_id, (select auth.uid()), 'manage_events'));
create policy social_events_update on public.social_community_events for update to authenticated
  using (social_int.community_can(community_id, (select auth.uid()), 'manage_events'))
  with check (social_int.community_can(community_id, (select auth.uid()), 'manage_events'));
create policy social_events_delete on public.social_community_events for delete to authenticated
  using (social_int.community_can(community_id, (select auth.uid()), 'manage_events'));

create function social_int.rsvps_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ev uuid := coalesce(new.event_id, old.event_id);
begin
  update public.social_community_events e
  set going_count = (select count(*) from public.social_event_rsvps r where r.event_id = ev)
  where e.id = ev;
  return null;
end $$;
create trigger social_event_rsvps_after after insert or delete on public.social_event_rsvps
  for each row execute function social_int.rsvps_after();

create policy social_rsvps_select on public.social_event_rsvps for select to authenticated
  using (exists (
    select 1 from public.social_community_events e
    where e.id = event_id and social_int.can_view_community(e.community_id, (select auth.uid()))
  ));
create policy social_rsvps_insert on public.social_event_rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.social_community_events e
    where e.id = event_id and social_int.in_community(e.community_id, (select auth.uid()))
      and coalesce(e.ends_at, e.starts_at + interval '3 hours') > now()
  ));
create policy social_rsvps_delete on public.social_event_rsvps for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- community posts
-- Replaces the phase-2 version: community posts are visible to whoever can see the community.
create or replace function social_int.post_visible(
  p_author uuid, p_audience text, p_community uuid, p_hidden boolean, p_removed timestamptz, p_flags text[], viewer uuid
) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_author = viewer then true
    when social_int.is_staff(viewer) then true
    when p_removed is not null or p_hidden then false
    when social_int.blocked(p_author, viewer) then false
    when cardinality(p_flags) > 0 and social_int.is_minor(viewer) then false
    when p_community is not null then social_int.can_view_community(p_community, viewer)
    when p_audience = 'followers' then social_int.follows(viewer, p_author)
    else social_int.can_see(p_author, viewer)
  end
$$;

create function social_int.community_posts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me public.social_community_members;
begin
  if new.community_id is null then return new; end if;
  me := social_int.community_member(new.community_id, auth.uid());
  if me.user_id is null or me.status <> 'active' then raise exception 'social:not_in_community'; end if;
  if me.muted_until is not null and me.muted_until > now() then raise exception 'social:timed_out'; end if;
  if new.repost_of is not null then raise exception 'social:forbidden'; end if;
  -- inside a community the community decides who sees it
  new.audience := 'public';
  return new;
end $$;
create trigger social_posts_community_guard before insert on public.social_posts
  for each row execute function social_int.community_posts_guard();

-- Following also shows posts from my communities.
create or replace function public.social_feed_following(p_before timestamptz default null, p_lim int default 20)
returns setof public.social_posts
language sql stable set search_path = '' as $$
  select p.* from public.social_posts p
  where (p.author_id = auth.uid()
         or p.author_id in (select f.followee_id from public.social_follows f where f.follower_id = auth.uid() and f.status = 'accepted')
         or p.community_id in (select m.community_id from public.social_community_members m where m.user_id = auth.uid() and m.status = 'active'))
    and (p_before is null or p.created_at < p_before)
    and not exists (select 1 from public.social_mutes m where m.muter_id = auth.uid() and m.muted_id = p.author_id)
  order by p.created_at desc
  limit least(greatest(p_lim, 1), 50)
$$;

-- ---------------------------------------------------------------- RPCs
create function public.social_create_community(
  p_name text, p_slug text, p_description text, p_category text, p_visibility text, p_rules text[]
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  cid uuid;
  v_slug text := lower(btrim(p_slug));
begin
  if me is null then raise exception 'social:auth_required'; end if;
  if not social_int.can_act(me) then raise exception 'social:not_member'; end if;
  if (select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = me) then
    raise exception 'social:new_account_communities';
  end if;
  if (select count(*) from public.social_communities c where c.owner_id = me and c.created_at > now() - interval '1 day') >= 3
     or (select count(*) from public.social_communities c where c.owner_id = me) >= 10 then
    raise exception 'social:rate_limited';
  end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then raise exception 'social:bad_slug'; end if;
  if exists (select 1 from public.social_communities c where c.slug = v_slug) then raise exception 'social:slug_taken'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 60 then raise exception 'social:bad_title'; end if;
  insert into public.social_communities (slug, name, description, category, visibility, rules, owner_id)
  values (v_slug, btrim(p_name), btrim(coalesce(p_description, '')), p_category,
          coalesce(p_visibility, 'public'),
          array(select left(btrim(x), 300) from unnest(coalesce(p_rules, '{}')) x where btrim(x) <> ''), me)
  returning id into cid;
  insert into public.social_community_members (community_id, user_id, role, status) values (cid, me, 'owner', 'active');
  insert into public.social_channels (community_id, name, kind, topic, position) values
    (cid, 'anuncios', 'announcements', 'Novedades del equipo de la comunidad', 0),
    (cid, 'general', 'chat', 'Conversación libre sobre el tema de la comunidad', 1),
    (cid, 'aprendizaje', 'education', 'Guías, recursos y dudas', 2);
  return v_slug;
end $$;

create function public.social_join_community(p_community uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  c public.social_communities;
  m public.social_community_members;
  r record;
begin
  if me is null then raise exception 'social:auth_required'; end if;
  if not social_int.can_act(me) then raise exception 'social:not_member'; end if;
  select * into c from public.social_communities x where x.id = p_community;
  if c.id is null then raise exception 'social:not_found'; end if;
  m := social_int.community_member(p_community, me);
  if m.status = 'banned' then raise exception 'social:banned'; end if;
  if m.user_id is not null then return m.status; end if;
  if (select count(*) from public.social_community_members x where x.user_id = me and x.joined_at > now() - interval '1 day') >= 30 then
    raise exception 'social:rate_limited';
  end if;
  if c.visibility = 'public' then
    insert into public.social_community_members (community_id, user_id) values (p_community, me);
    return 'active';
  end if;
  insert into public.social_community_members (community_id, user_id, status) values (p_community, me, 'pending');
  for r in
    select x.user_id from public.social_community_members x
    where x.community_id = p_community and x.status = 'active' and x.role in ('owner', 'admin', 'moderator')
  loop
    perform social_int.notify(r.user_id, me, 'community_request', social_int.community_entity(p_community));
  end loop;
  return 'pending';
end $$;

create function public.social_community_answer(p_community uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not social_int.community_can(p_community, auth.uid(), 'moderate') then raise exception 'social:forbidden'; end if;
  if p_accept then
    update public.social_community_members m set status = 'active', joined_at = now()
    where m.community_id = p_community and m.user_id = p_user and m.status = 'pending';
    if found then
      perform social_int.notify(p_user, auth.uid(), 'community_accept', social_int.community_entity(p_community));
    end if;
  else
    delete from public.social_community_members m
    where m.community_id = p_community and m.user_id = p_user and m.status = 'pending';
  end if;
end $$;

-- Moderation of a member by someone with a higher role.
create function social_int.check_over(p_community uuid, p_user uuid) returns public.social_community_members
language plpgsql security definer set search_path = '' as $$
declare
  me public.social_community_members := social_int.community_member(p_community, auth.uid());
  them public.social_community_members := social_int.community_member(p_community, p_user);
begin
  if them.user_id is null or p_user = auth.uid() then raise exception 'social:forbidden'; end if;
  if social_int.is_staff(auth.uid()) and them.role <> 'owner' then return them; end if;
  if me.status is distinct from 'active' or not social_int.community_can(p_community, auth.uid(), 'moderate')
     or social_int.role_rank(me.role) <= social_int.role_rank(them.role) then
    raise exception 'social:forbidden';
  end if;
  return them;
end $$;

create function public.social_community_kick(p_community uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform social_int.check_over(p_community, p_user);
  delete from public.social_community_members m where m.community_id = p_community and m.user_id = p_user;
end $$;

create function public.social_community_ban(p_community uuid, p_user uuid, p_ban boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ban then
    perform social_int.check_over(p_community, p_user);
    update public.social_community_members m
    set status = 'banned', role = 'member', custom_role_id = null, muted_until = null
    where m.community_id = p_community and m.user_id = p_user;
  else
    if not social_int.community_can(p_community, auth.uid(), 'moderate') then raise exception 'social:forbidden'; end if;
    delete from public.social_community_members m
    where m.community_id = p_community and m.user_id = p_user and m.status = 'banned';
  end if;
end $$;

create function public.social_community_timeout(p_community uuid, p_user uuid, p_minutes int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform social_int.check_over(p_community, p_user);
  update public.social_community_members m
  set muted_until = case when coalesce(p_minutes, 0) <= 0 then null
                         else now() + make_interval(mins => least(p_minutes, 60 * 24 * 28)) end
  where m.community_id = p_community and m.user_id = p_user;
end $$;

-- Owners name admins; owners and admins name moderators. Ownership moves with transfer.
create function public.social_community_set_role(p_community uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.social_community_members := social_int.community_member(p_community, auth.uid());
  them public.social_community_members := social_int.community_member(p_community, p_user);
begin
  if p_role not in ('admin', 'moderator', 'member') or them.user_id is null or them.status <> 'active'
     or me.status is distinct from 'active' or p_user = auth.uid() then
    raise exception 'social:forbidden';
  end if;
  if not (me.role = 'owner' and them.role <> 'owner')
     and not (me.role = 'admin' and them.role in ('moderator', 'member') and p_role in ('moderator', 'member')) then
    raise exception 'social:forbidden';
  end if;
  update public.social_community_members m set role = p_role where m.community_id = p_community and m.user_id = p_user;
end $$;

create function public.social_community_set_custom_role(p_community uuid, p_user uuid, p_role uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not social_int.is_community_admin(p_community, auth.uid()) then raise exception 'social:forbidden'; end if;
  if p_role is not null and not exists (
    select 1 from public.social_community_roles r where r.id = p_role and r.community_id = p_community
  ) then
    raise exception 'social:forbidden';
  end if;
  update public.social_community_members m set custom_role_id = p_role
  where m.community_id = p_community and m.user_id = p_user and m.status = 'active';
end $$;

create function public.social_community_transfer(p_community uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.social_community_members m
    where m.community_id = p_community and m.user_id = auth.uid() and m.role = 'owner'
  ) or not exists (
    select 1 from public.social_community_members m
    where m.community_id = p_community and m.user_id = p_user and m.status = 'active' and m.role = 'admin'
  ) then
    raise exception 'social:forbidden';
  end if;
  update public.social_community_members m set role = 'admin' where m.community_id = p_community and m.user_id = auth.uid();
  update public.social_community_members m set role = 'owner', custom_role_id = null
  where m.community_id = p_community and m.user_id = p_user;
  update public.social_communities c set owner_id = p_user where c.id = p_community;
end $$;

create function public.social_delete_channel_message(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  msg public.social_channel_messages;
begin
  select * into msg from public.social_channel_messages m where m.id = p_id;
  if msg.id is null or not (
    msg.sender_id = auth.uid() or social_int.community_can(msg.community_id, auth.uid(), 'moderate')
  ) then
    raise exception 'social:forbidden';
  end if;
  update public.social_channel_messages m set deleted_at = now(), body = '', attachment = null, pinned = false
  where m.id = p_id;
  delete from public.social_channel_reactions r where r.message_id = p_id;
  perform social_int.channel_event(msg.channel_id, 'message_update', jsonb_build_object('id', p_id));
end $$;

create function public.social_pin_channel_message(p_id uuid, p_pin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  msg public.social_channel_messages;
begin
  select * into msg from public.social_channel_messages m where m.id = p_id;
  if msg.id is null or msg.deleted_at is not null
     or not social_int.community_can(msg.community_id, auth.uid(), 'pin_messages') then
    raise exception 'social:forbidden';
  end if;
  if p_pin and (select count(*) from public.social_channel_messages m where m.channel_id = msg.channel_id and m.pinned) >= 25 then
    raise exception 'social:limit';
  end if;
  update public.social_channel_messages m set pinned = p_pin where m.id = p_id;
  perform social_int.channel_event(msg.channel_id, 'message_update', jsonb_build_object('id', p_id));
end $$;

create function public.social_channel_mark_read(p_channel uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not social_int.in_community(social_int.channel_community(p_channel), auth.uid()) then return; end if;
  insert into public.social_channel_reads (channel_id, user_id, last_read_at) values (p_channel, auth.uid(), now())
    on conflict (channel_id, user_id) do update set last_read_at = excluded.last_read_at;
end $$;

-- Moderators remove posts and comments published inside their community.
create function public.social_community_remove_post(p_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select p.community_id into cid from public.social_posts p where p.id = p_post;
  if cid is null or not social_int.community_can(cid, auth.uid(), 'moderate') then raise exception 'social:forbidden'; end if;
  update public.social_posts p set removed_at = now() where p.id = p_post;
end $$;

create function public.social_community_remove_comment(p_comment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cid uuid;
begin
  select p.community_id into cid from public.social_comments c join public.social_posts p on p.id = c.post_id where c.id = p_comment;
  if cid is null or not social_int.community_can(cid, auth.uid(), 'moderate') then raise exception 'social:forbidden'; end if;
  update public.social_comments c set removed_at = now() where c.id = p_comment;
end $$;

-- My communities with unread channels, most recent activity first.
create function public.social_my_communities()
returns table (
  id uuid, slug text, name text, category text, visibility text, cover_path text, member_count integer,
  my_role text, unread boolean, last_activity timestamptz
)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.category, c.visibility, c.cover_path, c.member_count, m.role,
    exists (
      select 1 from public.social_channels ch
      left join public.social_channel_reads r on r.channel_id = ch.id and r.user_id = m.user_id
      where ch.community_id = c.id and ch.last_message_at > coalesce(r.last_read_at, m.joined_at)
    ),
    coalesce((select max(ch.last_message_at) from public.social_channels ch where ch.community_id = c.id), m.joined_at)
  from public.social_community_members m
  join public.social_communities c on c.id = m.community_id
  where m.user_id = auth.uid() and m.status = 'active'
  order by 10 desc
  limit 200
$$;

-- Unread state of the channels of one community.
create function public.social_channel_unread(p_community uuid)
returns table (channel_id uuid, unread boolean)
language sql stable security definer set search_path = '' as $$
  select ch.id, ch.last_message_at > coalesce(r.last_read_at, m.joined_at)
  from public.social_channels ch
  join public.social_community_members m on m.community_id = ch.community_id and m.user_id = auth.uid() and m.status = 'active'
  left join public.social_channel_reads r on r.channel_id = ch.id and r.user_id = auth.uid()
  where ch.community_id = p_community and ch.last_message_at is not null
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'social_create_community(text, text, text, text, text, text[])', 'social_join_community(uuid)',
    'social_community_answer(uuid, uuid, boolean)', 'social_community_kick(uuid, uuid)',
    'social_community_ban(uuid, uuid, boolean)', 'social_community_timeout(uuid, uuid, int)',
    'social_community_set_role(uuid, uuid, text)', 'social_community_set_custom_role(uuid, uuid, uuid)',
    'social_community_transfer(uuid, uuid)', 'social_delete_channel_message(uuid)',
    'social_pin_channel_message(uuid, boolean)', 'social_channel_mark_read(uuid)',
    'social_community_remove_post(uuid)', 'social_community_remove_comment(uuid)',
    'social_my_communities()', 'social_channel_unread(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- reports
-- Reports about community content go to that community's moderators too.
create function social_int.reports_community() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.community_id := case new.target_type
    when 'community' then (select c.id from public.social_communities c where c.id = new.target_id)
    when 'channel_message' then (select m.community_id from public.social_channel_messages m where m.id = new.target_id)
    when 'post' then (select p.community_id from public.social_posts p where p.id = new.target_id)
    when 'comment' then (select p.community_id from public.social_comments c join public.social_posts p on p.id = c.post_id where c.id = new.target_id)
    else null
  end;
  return new;
end $$;
create trigger social_reports_community before insert on public.social_reports
  for each row execute function social_int.reports_community();

create policy social_reports_select_community on public.social_reports for select to authenticated
  using (community_id is not null and target_type <> 'community'
         and social_int.community_can(community_id, (select auth.uid()), 'moderate'));
create policy social_reports_update_community on public.social_reports for update to authenticated
  using (community_id is not null and target_type <> 'community'
         and social_int.community_can(community_id, (select auth.uid()), 'moderate'))
  with check (community_id is not null and social_int.community_can(community_id, (select auth.uid()), 'moderate'));

create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  elsif kind = 'channel_message' then update public.social_channel_messages set hidden = true where id = target;
  end if;
end $$;

-- ---------------------------------------------------------------- storage: communities/<community>/<user>/<file>
create policy social_files_communities_read on storage.objects for select to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'communities' and (
      (storage.foldername(name))[3] = (select auth.uid())::text
      or exists (select 1 from public.social_communities c where c.cover_path = name)
      or exists (
        select 1 from public.social_channel_messages m
        where (m.attachment ->> 'path') = name and m.deleted_at is null
          and social_int.in_community(m.community_id, (select auth.uid()))
      )
    )
  );
create policy social_files_communities_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'communities'
    and (storage.foldername(name))[3] = (select auth.uid())::text
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and social_int.in_community(((storage.foldername(name))[2])::uuid, (select auth.uid()))
  );
create policy social_files_communities_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'communities'
    and (storage.foldername(name))[3] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------- realtime: channel:<id>
create policy social_realtime_channel_read on realtime.messages for select to authenticated
  using (social_int.in_channel_topic(realtime.topic(), (select auth.uid())));
create policy social_realtime_channel_write on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and social_int.in_channel_topic(realtime.topic(), (select auth.uid())));

revoke all on all functions in schema social_int from public;
grant execute on all functions in schema social_int to authenticated;
