-- Social Hub, phase 3: Messenger.
-- Private chats and groups with text, photos, PDF files and voice messages; replies,
-- reactions, read receipts, typing (Realtime broadcast), mute, delete and requests.
--
-- Safety rules enforced here (not in the client):
--   * Who may start a chat follows the recipient's dm_policy. Strangers (when allowed)
--     only send a request that carries a single message until it is accepted.
--   * Accounts of 14-17 year olds (protected) only chat with mutual followers, and can
--     only be added to groups by mutual followers.
--   * New accounts (< 24 h) cannot send requests to strangers.
--   * Blocks stop direct messages both ways. Rate limits and a "same text to many chats"
--     check slow down spam. Scam patterns are flagged for the reader.
-- Rollback: supabase/rollbacks/0009_social_messenger.down.sql

-- ---------------------------------------------------------------- tables
create table public.social_conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group')),
  -- "<smaller uuid>:<bigger uuid>" for direct chats: one chat per pair
  direct_key text unique,
  title text check (title is null or char_length(btrim(title)) between 1 and 60),
  created_by uuid references public.social_profiles on delete set null,
  member_count integer not null default 0,
  last_message_at timestamptz not null default now(),
  last_message_preview text not null default '',
  last_sender_id uuid,
  created_at timestamptz not null default now(),
  check ((kind = 'direct') = (direct_key is not null)),
  check (kind = 'direct' or title is not null)
);
create index social_conversations_created_by_idx on public.social_conversations (created_by, created_at desc);

create table public.social_conversation_members (
  conversation_id uuid not null references public.social_conversations on delete cascade,
  user_id uuid not null references public.social_profiles on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  -- 'request': a message request this member has not accepted yet
  state text not null default 'active' check (state in ('active', 'request')),
  last_read_at timestamptz not null default now(),
  -- "delete chat" for me: messages before this moment are hidden for me
  cleared_at timestamptz,
  muted_until timestamptz,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index social_conv_members_user_idx on public.social_conversation_members (user_id, state);

create table public.social_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.social_conversations on delete cascade,
  sender_id uuid references public.social_profiles on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'image', 'file', 'voice', 'story_reply', 'system')),
  body text not null default '' check (char_length(body) <= 4000),
  -- {path, mime, size, name?, width?, height?, duration?}
  attachment jsonb,
  reply_to uuid references public.social_messages on delete set null,
  story_id uuid references public.social_stories on delete set null,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index social_messages_conv_idx on public.social_messages (conversation_id, created_at desc);
create index social_messages_sender_idx on public.social_messages (sender_id, created_at desc);
create index social_messages_attachment_idx on public.social_messages ((attachment ->> 'path')) where attachment is not null;

create table public.social_message_reactions (
  message_id uuid not null references public.social_messages on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '🔥', '🙏')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ---------------------------------------------------------------- helpers
create function social_int.in_conv(conv uuid, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_conversation_members m where m.conversation_id = conv and m.user_id = uid)
$$;

create function social_int.conv_role(conv uuid, uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.social_conversation_members m where m.conversation_id = conv and m.user_id = uid
$$;

create function social_int.conv_cleared(conv uuid, uid uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select m.cleared_at from public.social_conversation_members m where m.conversation_id = conv and m.user_id = uid
$$;

create function social_int.msg_conv(msg uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.conversation_id from public.social_messages m where m.id = msg
$$;

-- "conv:<uuid>" realtime topics; never errors on a malformed topic
create function social_int.in_conv_topic(topic text, uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when topic ~ '^conv:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then social_int.in_conv(substring(topic from 6)::uuid, uid)
    else false
  end
$$;

-- whether `a` may add `b` to a group: b follows a (mutual if either is 14-17), no blocks
create function social_int.can_add_to_group(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.is_member(b)
    and not social_int.blocked(a, b)
    and case
      when social_int.is_minor(a) or social_int.is_minor(b) then social_int.mutual(a, b)
      else social_int.follows(b, a)
    end
$$;

-- System notes ("X joined") and Moment replies are only written by the functions in this
-- file. They mark the insert as trusted for the rest of the transaction; the setting
-- cannot be reached through the API (no exposed function sets it).
create function social_int.trusted_insert(on_ boolean) returns void
language sql volatile set search_path = '' as $$
  select set_config('social.trusted', case when on_ then 'on' else '' end, true);
  select null::void
$$;

create function social_int.system_message(conv uuid, body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform social_int.trusted_insert(true);
  insert into public.social_messages (conversation_id, sender_id, kind, body) values (conv, null, 'system', body);
  perform social_int.trusted_insert(false);
end $$;

create function social_int.display_name(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.display_name from public.social_profiles p where p.id = uid), 'Alguien')
$$;

-- ---------------------------------------------------------------- RLS
alter table public.social_conversations enable row level security;
revoke all on public.social_conversations from anon, authenticated;
grant select on public.social_conversations to authenticated;
create policy social_conversations_select on public.social_conversations for select to authenticated
  using (social_int.in_conv(id, (select auth.uid())));

alter table public.social_conversation_members enable row level security;
revoke all on public.social_conversation_members from anon, authenticated;
grant select, delete on public.social_conversation_members to authenticated;
grant update (muted_until, cleared_at) on public.social_conversation_members to authenticated;
create policy social_conv_members_select on public.social_conversation_members for select to authenticated
  using (social_int.in_conv(conversation_id, (select auth.uid())));
create policy social_conv_members_update on public.social_conversation_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- leave a group (direct chats are "deleted" with cleared_at instead)
create policy social_conv_members_leave on public.social_conversation_members for delete to authenticated
  using (user_id = (select auth.uid())
         and exists (select 1 from public.social_conversations c where c.id = conversation_id and c.kind = 'group'));

alter table public.social_messages enable row level security;
revoke all on public.social_messages from anon, authenticated;
grant select on public.social_messages to authenticated;
grant insert (conversation_id, kind, body, attachment, reply_to) on public.social_messages to authenticated;
create policy social_messages_select on public.social_messages for select to authenticated
  using (
    social_int.in_conv(conversation_id, (select auth.uid()))
    and (social_int.conv_cleared(conversation_id, (select auth.uid())) is null
         or created_at > social_int.conv_cleared(conversation_id, (select auth.uid())))
    and (not hidden or sender_id = (select auth.uid()) or social_int.is_staff((select auth.uid())))
  );
create policy social_messages_insert on public.social_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and social_int.in_conv(conversation_id, (select auth.uid()))
              and social_int.can_act((select auth.uid())));

alter table public.social_message_reactions enable row level security;
revoke all on public.social_message_reactions from anon, authenticated;
grant select, insert, delete on public.social_message_reactions to authenticated;
grant update (emoji) on public.social_message_reactions to authenticated;
create policy social_msg_reactions_select on public.social_message_reactions for select to authenticated
  using (social_int.in_conv(social_int.msg_conv(message_id), (select auth.uid())));
create policy social_msg_reactions_insert on public.social_message_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
              and social_int.in_conv(social_int.msg_conv(message_id), (select auth.uid())));
create policy social_msg_reactions_update on public.social_message_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_msg_reactions_delete on public.social_message_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- message rules
create function social_int.messages_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  conv public.social_conversations;
  mine public.social_conversation_members;
  other public.social_conversation_members;
  allowed text[];
begin
  -- system messages and Moment replies only come from the server-side functions below
  if new.kind in ('system', 'story_reply') and coalesce(current_setting('social.trusted', true), '') <> 'on' then
    raise exception 'social:forbidden';
  end if;
  if new.kind = 'system' then
    new.sender_id := null;
    return new;
  end if;
  new.sender_id := auth.uid();
  select * into conv from public.social_conversations c where c.id = new.conversation_id;
  select * into mine from public.social_conversation_members m where m.conversation_id = new.conversation_id and m.user_id = new.sender_id;
  if conv.id is null or mine.user_id is null or not social_int.can_act(new.sender_id) then
    raise exception 'social:forbidden';
  end if;

  new.body := btrim(new.body);
  if new.kind in ('text', 'story_reply') then
    if new.body = '' then raise exception 'social:empty'; end if;
    new.attachment := null;
  else
    allowed := case new.kind
      when 'image' then array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
      when 'file' then array['application/pdf']
      when 'voice' then array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg']
    end;
    if new.attachment is null
       or jsonb_typeof(new.attachment) <> 'object'
       or (new.attachment ->> 'path') not like 'dm/' || new.sender_id::text || '/%'
       or not ((new.attachment ->> 'mime') = any (allowed)) then
      raise exception 'social:bad_path';
    end if;
    new.attachment := jsonb_strip_nulls(jsonb_build_object(
      'path', new.attachment ->> 'path',
      'mime', new.attachment ->> 'mime',
      'size', (new.attachment ->> 'size')::bigint,
      'name', left(new.attachment ->> 'name', 120),
      'width', (new.attachment ->> 'width')::int,
      'height', (new.attachment ->> 'height')::int,
      'duration', (new.attachment ->> 'duration')::real
    ));
  end if;
  if new.reply_to is not null and not exists (
    select 1 from public.social_messages r where r.id = new.reply_to and r.conversation_id = new.conversation_id
  ) then
    new.reply_to := null;
  end if;

  if conv.kind = 'direct' then
    select * into other from public.social_conversation_members m
    where m.conversation_id = new.conversation_id and m.user_id <> new.sender_id;
    if other.user_id is null or social_int.blocked(new.sender_id, other.user_id) then
      raise exception 'social:blocked';
    end if;
    -- a pending request carries one message until it is accepted
    if other.state = 'request' and exists (
      select 1 from public.social_messages x where x.conversation_id = new.conversation_id and x.sender_id = new.sender_id
    ) then
      raise exception 'social:dm_request_pending';
    end if;
  end if;
  -- replying accepts a request
  if mine.state = 'request' then
    update public.social_conversation_members m set state = 'active'
    where m.conversation_id = new.conversation_id and m.user_id = new.sender_id;
  end if;

  if (select count(*) from public.social_messages x where x.sender_id = new.sender_id and x.created_at > now() - interval '1 minute') >= 30
     or (select count(*) from public.social_messages x where x.sender_id = new.sender_id and x.created_at > now() - interval '1 day') >= 3000 then
    raise exception 'social:rate_limited';
  end if;
  -- the same text pasted into many chats is a spam pattern
  if char_length(new.body) >= 20 and (
    select count(distinct x.conversation_id) from public.social_messages x
    where x.sender_id = new.sender_id and x.body = new.body and x.created_at > now() - interval '10 minutes'
  ) >= 5 then
    raise exception 'social:rate_limited';
  end if;

  new.flags := social_int.content_flags(new.body);
  new.hidden := false;
  new.deleted_at := null;
  new.created_at := now();
  return new;
end $$;
create trigger social_messages_guard before insert on public.social_messages
  for each row execute function social_int.messages_guard();

create function social_int.message_preview(m public.social_messages) returns text
language sql immutable as $$
  select case m.kind
    when 'image' then '📷 Foto'
    when 'file' then '📎 ' || coalesce(m.attachment ->> 'name', 'Archivo')
    when 'voice' then '🎤 Mensaje de voz'
    when 'story_reply' then 'Respondió a un Moment: ' || left(m.body, 100)
    else left(m.body, 120)
  end
$$;

create function social_int.messages_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  first_request boolean;
begin
  update public.social_conversations c
  set last_message_at = new.created_at,
      last_message_preview = social_int.message_preview(new),
      last_sender_id = new.sender_id
  where c.id = new.conversation_id;
  if new.sender_id is not null then
    update public.social_conversation_members m set last_read_at = new.created_at
    where m.conversation_id = new.conversation_id and m.user_id = new.sender_id;
  end if;
  for r in
    select m.user_id, m.state from public.social_conversation_members m
    where m.conversation_id = new.conversation_id and m.user_id is distinct from new.sender_id
  loop
    perform social_int.ping(r.user_id, 'message', jsonb_build_object('conversation_id', new.conversation_id));
    if r.state = 'request' and new.sender_id is not null then
      select count(*) = 1 into first_request from public.social_messages x
      where x.conversation_id = new.conversation_id and x.sender_id = new.sender_id;
      if first_request then
        perform social_int.notify(r.user_id, new.sender_id, 'message_request',
          jsonb_build_object('conversation_id', new.conversation_id::text));
      end if;
    end if;
  end loop;
  begin
    perform realtime.send(jsonb_build_object('id', new.id), 'message', 'conv:' || new.conversation_id::text, true);
  exception when others then null;
  end;
  return null;
end $$;
create trigger social_messages_after after insert on public.social_messages
  for each row execute function social_int.messages_after();

create function social_int.conv_event(conv uuid, event text, payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(payload, event, 'conv:' || conv::text, true);
exception when others then
  null;
end $$;

create function social_int.msg_reactions_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
begin
  perform social_int.conv_event(social_int.msg_conv(r.message_id), 'reaction', jsonb_build_object('message_id', r.message_id));
  return null;
end $$;
create trigger social_msg_reactions_after after insert or update or delete on public.social_message_reactions
  for each row execute function social_int.msg_reactions_after();

-- member counts, ownership hand-over and "left the group" notes
create function social_int.conv_members_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  conv public.social_conversations;
  heir uuid;
begin
  if tg_op = 'INSERT' then
    update public.social_conversations c set member_count = member_count + 1 where c.id = new.conversation_id;
    return null;
  end if;
  update public.social_conversations c set member_count = greatest(member_count - 1, 0)
  where c.id = old.conversation_id returning * into conv;
  if conv.id is null then return null; end if;
  if conv.member_count = 0 then
    delete from public.social_conversations c where c.id = conv.id;
    return null;
  end if;
  if conv.kind = 'group' then
    if old.role = 'owner' then
      select m.user_id into heir from public.social_conversation_members m
      where m.conversation_id = conv.id
      order by (m.role = 'admin') desc, m.joined_at asc limit 1;
      update public.social_conversation_members m set role = 'owner' where m.conversation_id = conv.id and m.user_id = heir;
    end if;
    if auth.uid() = old.user_id then
      perform social_int.system_message(conv.id, social_int.display_name(old.user_id) || ' salió del grupo');
    end if;
  end if;
  return null;
end $$;
create trigger social_conv_members_after after insert or delete on public.social_conversation_members
  for each row execute function social_int.conv_members_after();

-- ---------------------------------------------------------------- RPCs
-- Open (or create) the direct chat with someone, following their message settings.
create function public.social_start_direct(p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  key text;
  conv uuid;
  their public.social_profiles;
  st text;
begin
  if me is null then raise exception 'social:auth_required'; end if;
  if not social_int.can_act(me) then raise exception 'social:not_member'; end if;
  if p_user is null or p_user = me then raise exception 'social:forbidden'; end if;
  select * into their from public.social_profiles p where p.id = p_user;
  if their.id is null or social_int.blocked(me, p_user) then raise exception 'social:blocked'; end if;
  key := least(me::text, p_user::text) || ':' || greatest(me::text, p_user::text);
  select c.id into conv from public.social_conversations c where c.direct_key = key;
  if conv is not null then return conv; end if;

  if social_int.is_minor(me) or social_int.is_minor(p_user) then
    if not social_int.mutual(me, p_user) then raise exception 'social:protected'; end if;
    st := 'active';
  elsif their.dm_policy = 'nobody' then
    raise exception 'social:dm_not_allowed';
  elsif their.dm_policy = 'mutual' then
    if not social_int.mutual(me, p_user) then raise exception 'social:dm_not_allowed'; end if;
    st := 'active';
  elsif their.dm_policy = 'following' then
    if not social_int.follows(p_user, me) then raise exception 'social:dm_not_allowed'; end if;
    st := 'active';
  else
    st := case when social_int.follows(p_user, me) then 'active' else 'request' end;
  end if;

  if st = 'request' then
    if (select p.created_at > now() - interval '24 hours' from public.social_profiles p where p.id = me) then
      raise exception 'social:new_account_requests';
    end if;
    if (select count(*) from public.social_conversations c
        where c.created_by = me and c.kind = 'direct' and c.created_at > now() - interval '1 day') >= 20 then
      raise exception 'social:rate_limited';
    end if;
  end if;

  insert into public.social_conversations (kind, direct_key, created_by) values ('direct', key, me) returning id into conv;
  insert into public.social_conversation_members (conversation_id, user_id, state) values (conv, me, 'active'), (conv, p_user, st);
  return conv;
end $$;

create function public.social_create_group(p_title text, p_members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  conv uuid;
  ids uuid[];
  m uuid;
begin
  if me is null then raise exception 'social:auth_required'; end if;
  if not social_int.can_act(me) then raise exception 'social:not_member'; end if;
  p_title := btrim(coalesce(p_title, ''));
  if char_length(p_title) not between 1 and 60 then raise exception 'social:bad_title'; end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(p_members) x where x is not null and x <> me;
  if cardinality(ids) < 1 then raise exception 'social:group_empty'; end if;
  if cardinality(ids) > 99 then raise exception 'social:group_limit'; end if;
  if (select count(*) from public.social_conversations c
      where c.created_by = me and c.kind = 'group' and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'social:rate_limited';
  end if;
  foreach m in array ids loop
    if not social_int.can_add_to_group(me, m) then raise exception 'social:group_not_allowed'; end if;
  end loop;
  insert into public.social_conversations (kind, title, created_by) values ('group', p_title, me) returning id into conv;
  insert into public.social_conversation_members (conversation_id, user_id, role) values (conv, me, 'owner');
  insert into public.social_conversation_members (conversation_id, user_id) select conv, x from unnest(ids) x;
  perform social_int.system_message(conv, social_int.display_name(me) || ' creó el grupo «' || p_title || '»');
  foreach m in array ids loop
    perform social_int.notify(m, me, 'group_invite', jsonb_build_object('conversation_id', conv::text, 'title', p_title));
  end loop;
  return conv;
end $$;

create function public.social_group_add(p_conv uuid, p_members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ids uuid[];
  m uuid;
  t text;
begin
  if coalesce(social_int.conv_role(p_conv, me), '') not in ('owner', 'admin') or not social_int.can_act(me) then
    raise exception 'social:forbidden';
  end if;
  select coalesce(array_agg(distinct x), '{}') into ids from unnest(p_members) x
  where x is not null and not social_int.in_conv(p_conv, x);
  if (select c.member_count from public.social_conversations c where c.id = p_conv) + cardinality(ids) > 100 then
    raise exception 'social:group_limit';
  end if;
  select c.title into t from public.social_conversations c where c.id = p_conv;
  foreach m in array ids loop
    if not social_int.can_add_to_group(me, m) then raise exception 'social:group_not_allowed'; end if;
    insert into public.social_conversation_members (conversation_id, user_id) values (p_conv, m);
    perform social_int.system_message(p_conv, social_int.display_name(me) || ' añadió a ' || social_int.display_name(m));
    perform social_int.notify(m, me, 'group_invite', jsonb_build_object('conversation_id', p_conv::text, 'title', t));
  end loop;
end $$;

create function public.social_group_remove(p_conv uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  my_role text := social_int.conv_role(p_conv, me);
  their_role text := social_int.conv_role(p_conv, p_user);
begin
  if their_role is null or p_user = me then raise exception 'social:forbidden'; end if;
  if not (my_role = 'owner' or (my_role = 'admin' and their_role = 'member')) then raise exception 'social:forbidden'; end if;
  delete from public.social_conversation_members m where m.conversation_id = p_conv and m.user_id = p_user;
  perform social_int.system_message(p_conv, social_int.display_name(me) || ' eliminó a ' || social_int.display_name(p_user));
end $$;

create function public.social_group_set_role(p_conv uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if social_int.conv_role(p_conv, auth.uid()) <> 'owner' or p_role not in ('admin', 'member')
     or coalesce(social_int.conv_role(p_conv, p_user), 'owner') = 'owner' then
    raise exception 'social:forbidden';
  end if;
  update public.social_conversation_members m set role = p_role where m.conversation_id = p_conv and m.user_id = p_user;
  perform social_int.conv_event(p_conv, 'read', jsonb_build_object('user_id', p_user));
end $$;

create function public.social_group_rename(p_conv uuid, p_title text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(social_int.conv_role(p_conv, auth.uid()), '') not in ('owner', 'admin') then raise exception 'social:forbidden'; end if;
  p_title := btrim(coalesce(p_title, ''));
  if char_length(p_title) not between 1 and 60 then raise exception 'social:bad_title'; end if;
  update public.social_conversations c set title = p_title where c.id = p_conv and c.kind = 'group';
  perform social_int.system_message(p_conv, social_int.display_name(auth.uid()) || ' cambió el nombre a «' || p_title || '»');
end $$;

-- Delete a message for everyone: the sender, a group owner/admin or staff.
create function public.social_delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  msg public.social_messages;
  kind text;
begin
  select * into msg from public.social_messages m where m.id = p_id;
  if msg.id is null or msg.kind = 'system' then raise exception 'social:forbidden'; end if;
  select c.kind into kind from public.social_conversations c where c.id = msg.conversation_id;
  if not (msg.sender_id = me
          or (kind = 'group' and social_int.conv_role(msg.conversation_id, me) in ('owner', 'admin'))
          or social_int.is_staff(me)) then
    raise exception 'social:forbidden';
  end if;
  update public.social_messages m set deleted_at = now(), body = '', attachment = null, flags = '{}' where m.id = p_id;
  delete from public.social_message_reactions r where r.message_id = p_id;
  perform social_int.conv_event(msg.conversation_id, 'message_update', jsonb_build_object('id', p_id));
end $$;

create function public.social_mark_read(p_conv uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- a pending request is not marked as read: the sender should not learn it was seen
  update public.social_conversation_members m set last_read_at = now()
  where m.conversation_id = p_conv and m.user_id = auth.uid() and m.state = 'active';
  if found then
    perform social_int.conv_event(p_conv, 'read', jsonb_build_object('user_id', auth.uid()));
  end if;
end $$;

create function public.social_accept_request(p_conv uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.social_conversation_members m set state = 'active', last_read_at = now()
  where m.conversation_id = p_conv and m.user_id = auth.uid() and m.state = 'request';
  if not found then raise exception 'social:forbidden'; end if;
  -- lets the sender's open chat know it can keep writing
  perform social_int.conv_event(p_conv, 'read', jsonb_build_object('user_id', auth.uid()));
end $$;

-- Reply to a Moment: opens the direct chat (same rules as any message) and quotes the Moment.
create function public.social_reply_story(p_story uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  author uuid;
  conv uuid;
begin
  select s.author_id into author from public.social_stories s where s.id = p_story;
  if author is null or author = me or not social_int.can_see_story(p_story, me) then raise exception 'social:forbidden'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and 1000 then raise exception 'social:empty'; end if;
  conv := public.social_start_direct(author);
  perform social_int.trusted_insert(true);
  insert into public.social_messages (conversation_id, kind, body, story_id) values (conv, 'story_reply', p_body, p_story);
  perform social_int.trusted_insert(false);
  perform social_int.notify(author, me, 'story_reply', jsonb_build_object('story_id', p_story::text, 'conversation_id', conv::text));
  return conv;
end $$;

-- Chats with unread messages (not muted, not pending requests): the Messenger badge.
create function public.social_unread_conversations() returns integer
language sql stable set search_path = '' as $$
  select count(*)::int
  from public.social_conversation_members m
  join public.social_conversations c on c.id = m.conversation_id
  where m.user_id = auth.uid() and m.state = 'active'
    and (m.muted_until is null or m.muted_until < now())
    and c.last_sender_id is not null and c.last_sender_id <> auth.uid()
    and c.last_message_at > m.last_read_at
    and (m.cleared_at is null or c.last_message_at > m.cleared_at)
$$;

-- Inbox page: chats or message requests, newest first.
create function public.social_inbox(p_requests boolean default false, p_before timestamptz default null, p_lim int default 30)
returns table (
  conversation_id uuid, kind text, title text, member_count integer,
  last_message_at timestamptz, last_message_preview text, last_sender_id uuid,
  my_state text, my_role text, last_read_at timestamptz, muted_until timestamptz,
  other_id uuid, other_last_read_at timestamptz, unread boolean
)
language sql stable set search_path = '' as $$
  select c.id, c.kind, c.title, c.member_count, c.last_message_at, c.last_message_preview, c.last_sender_id,
         m.state, m.role, m.last_read_at, m.muted_until, o.user_id, o.last_read_at,
         (c.last_sender_id is not null and c.last_sender_id <> auth.uid() and c.last_message_at > m.last_read_at)
  from public.social_conversation_members m
  join public.social_conversations c on c.id = m.conversation_id
  left join public.social_conversation_members o
    on c.kind = 'direct' and o.conversation_id = c.id and o.user_id <> m.user_id
  where m.user_id = auth.uid()
    and m.state = case when p_requests then 'request' else 'active' end
    and (c.kind = 'group' or c.last_sender_id is not null)
    and (m.cleared_at is null or c.last_message_at > m.cleared_at)
    and (o.user_id is null or not social_int.blocked(m.user_id, o.user_id))
    and (p_before is null or c.last_message_at < p_before)
  order by c.last_message_at desc
  limit least(greatest(p_lim, 1), 50)
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'social_start_direct(uuid)', 'social_create_group(text, uuid[])', 'social_group_add(uuid, uuid[])',
    'social_group_remove(uuid, uuid)', 'social_group_set_role(uuid, uuid, text)', 'social_group_rename(uuid, text)',
    'social_delete_message(uuid)', 'social_mark_read(uuid)', 'social_accept_request(uuid)',
    'social_reply_story(uuid, text)', 'social_unread_conversations()', 'social_inbox(boolean, timestamptz, int)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- storage: dm/<sender>/<file>
create policy social_files_dm_read on storage.objects for select to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'dm' and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (
        select 1 from public.social_messages m
        where (m.attachment ->> 'path') = name and m.deleted_at is null
          and social_int.in_conv(m.conversation_id, (select auth.uid()))
      )
    )
  );
create policy social_files_dm_write on storage.objects for insert to authenticated
  with check (bucket_id = 'social' and (storage.foldername(name))[1] = 'dm'
              and (storage.foldername(name))[2] = (select auth.uid())::text);
create policy social_files_dm_delete on storage.objects for delete to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = 'dm'
         and (storage.foldername(name))[2] = (select auth.uid())::text);

-- ---------------------------------------------------------------- realtime: conv:<id>
-- Members receive "message", "reaction", "read" and "message_update" events from the
-- server and exchange "typing" broadcasts and presence among themselves.
create policy social_realtime_conv_read on realtime.messages for select to authenticated
  using (social_int.in_conv_topic(realtime.topic(), (select auth.uid())));
create policy social_realtime_conv_write on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and social_int.in_conv_topic(realtime.topic(), (select auth.uid())));

-- ---------------------------------------------------------------- moderation
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  end if;
end $$;

revoke all on all functions in schema social_int from public;
grant execute on all functions in schema social_int to authenticated;
