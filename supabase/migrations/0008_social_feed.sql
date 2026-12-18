-- Social Hub, phase 2: posts, comments, likes, reposts, polls, saves, collections and Moments.
-- Requires 0007_social_core.sql. Rollback: supabase/rollbacks/0008_social_feed.down.sql

-- ---------------------------------------------------------------- safety labels
-- Automatic labels for risky content: promises of profit, paid "signals", moving the
-- conversation to private apps, crypto addresses. Labelled posts show a warning, are
-- left out of Discover and are not shown to protected (minor) accounts.
create function social_int.content_flags(t text) returns text[]
language sql immutable as $$
  select array_remove(array[
    case when t ~* '(ganancias?|beneficios?|rentabilidad|profits?|returns?)\s+(garantizad|asegurad|guaranteed)'
           or t ~* '(sin\s+riesgo|risk[\s-]?free|hazte\s+rico|get\s+rich|duplica(r)?\s+tu\s+(dinero|capital|cuenta)|double\s+your\s+(money|account))'
           or t ~* '\d+\s?%\s*(diario|semanal|al\s+d[ií]a|a\s+la\s+semana|daily|weekly)'
         then 'profit_promise' end,
    case when t ~* '(se[ñn]ales\s+(vip|premium|de\s+pago)|grupo\s+vip|signals?\s+(vip|premium|group)|cuenta\s+gestionada|managed\s+account|copy\s*trading\s+de\s+pago)'
         then 'paid_signals' end,
    case when t ~* '(whats\s?app|telegram|t\.me/|wa\.me/|escr[ií]beme\s+(al|por)\s+(privado|dm)|dm\s+me\s+for)'
         then 'external_contact' end,
    case when t ~* '(\m0x[a-f0-9]{40}\M|\m(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,39}\M|\mT[a-zA-Z0-9]{33}\M)'
         then 'crypto_address' end
  ], null)
$$;

-- the usernames mentioned as @name (at most 10)
create function social_int.mentions(t text) returns text[]
language sql immutable as $$
  select coalesce(array(
    select distinct lower(m[1]) from regexp_matches(coalesce(t, ''), '@([a-zA-Z0-9_]{3,20})', 'g') as m limit 10
  ), '{}')
$$;

-- ---------------------------------------------------------------- posts
create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.social_profiles on delete cascade,
  kind text not null default 'post' check (kind in ('post', 'question', 'poll', 'resource')),
  body text not null default '' check (char_length(body) <= 3000),
  topics text[] not null default '{}' check (cardinality(topics) <= 5),
  link_url text check (link_url is null or (link_url ~* '^https?://[^\s]+$' and char_length(link_url) <= 500)),
  media jsonb not null default '[]' check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 4),
  repost_of uuid references public.social_posts on delete cascade,
  audience text not null default 'public' check (audience in ('public', 'followers')),
  comments_policy text not null default 'everyone' check (comments_policy in ('everyone', 'followers', 'off')),
  community_id uuid,
  poll_ends_at timestamptz,
  flags text[] not null default '{}',
  hidden boolean not null default false,
  removed_at timestamptz,
  like_count integer not null default 0,
  comment_count integer not null default 0,
  repost_count integer not null default 0,
  save_count integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  search tsvector generated always as (to_tsvector('spanish', body)) stored,
  check (char_length(btrim(body)) > 0 or jsonb_array_length(media) > 0 or repost_of is not null)
);
create index social_posts_author_idx on public.social_posts (author_id, created_at desc);
create index social_posts_recent_idx on public.social_posts (created_at desc);
create index social_posts_topics_idx on public.social_posts using gin (topics);
create index social_posts_search_idx on public.social_posts using gin (search);
create index social_posts_media_idx on public.social_posts using gin (media jsonb_path_ops);
create index social_posts_repost_idx on public.social_posts (repost_of);
create index social_posts_community_idx on public.social_posts (community_id, created_at desc) where community_id is not null;
-- one plain repost per person and post
create unique index social_posts_one_repost on public.social_posts (author_id, repost_of)
  where repost_of is not null and body = '';
alter table public.social_posts enable row level security;
revoke all on public.social_posts from anon, authenticated;
grant select, delete on public.social_posts to authenticated;
grant insert (kind, body, topics, link_url, media, repost_of, audience, comments_policy, community_id)
  on public.social_posts to authenticated;
grant update (body, topics, audience, comments_policy) on public.social_posts to authenticated;

-- Who may see a post. Phase 4 replaces this to add community posts.
create function social_int.post_visible(
  p_author uuid, p_audience text, p_community uuid, p_hidden boolean, p_removed timestamptz, p_flags text[], viewer uuid
) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_author = viewer then true
    when social_int.is_staff(viewer) then true
    when p_removed is not null or p_hidden then false
    when social_int.blocked(p_author, viewer) then false
    when cardinality(p_flags) > 0 and social_int.is_minor(viewer) then false
    when p_community is not null then false
    when p_audience = 'followers' then social_int.follows(viewer, p_author)
    else social_int.can_see(p_author, viewer)
  end
$$;

create function social_int.can_see_post(post uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select social_int.post_visible(p.author_id, p.audience, p.community_id, p.hidden, p.removed_at, p.flags, viewer)
    from public.social_posts p where p.id = post
  ), false)
$$;

create policy social_posts_select on public.social_posts for select to authenticated
  using (social_int.post_visible(author_id, audience, community_id, hidden, removed_at, flags, (select auth.uid())));
create policy social_posts_insert on public.social_posts for insert to authenticated
  with check (author_id = (select auth.uid()) and social_int.can_act((select auth.uid())));
create policy social_posts_update_own on public.social_posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy social_posts_delete on public.social_posts for delete to authenticated
  using (author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));

create function social_int.posts_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb;
  orig public.social_posts;
  new_account boolean;
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    if (select count(*) from public.social_posts p where p.author_id = new.author_id and p.created_at > now() - interval '10 minutes') >= 8
       or (select count(*) from public.social_posts p where p.author_id = new.author_id and p.created_at > now() - interval '1 day') >= 60 then
      raise exception 'social:rate_limited';
    end if;
    if char_length(btrim(new.body)) > 0 and exists (
      select 1 from public.social_posts p
      where p.author_id = new.author_id and p.body = new.body and p.created_at > now() - interval '10 minutes'
    ) then
      raise exception 'social:duplicate';
    end if;
    select p.created_at > now() - interval '24 hours' into new_account from public.social_profiles p where p.id = new.author_id;
    if new_account and (new.link_url is not null or new.body ~* 'https?://|www\.') then
      raise exception 'social:new_account_links';
    end if;
    for m in select * from jsonb_array_elements(new.media) loop
      if jsonb_typeof(m) <> 'object'
         or coalesce(m ->> 'path', '') not like 'posts/' || new.author_id::text || '/%'
         or coalesce(m ->> 'kind', '') not in ('image', 'video') then
        raise exception 'social:bad_path';
      end if;
    end loop;
    if new.repost_of is not null then
      select * into orig from public.social_posts p where p.id = new.repost_of;
      if orig.id is null or not social_int.post_visible(orig.author_id, orig.audience, orig.community_id, orig.hidden, orig.removed_at, orig.flags, new.author_id)
         or orig.audience <> 'public' then
        raise exception 'social:forbidden';
      end if;
      -- a repost of a repost points to the original
      if orig.repost_of is not null and orig.body = '' then new.repost_of := orig.repost_of; end if;
      new.kind := 'post';
    end if;
    if new.kind = 'poll' and new.poll_ends_at is null then
      raise exception 'social:forbidden';
    end if;
    new.created_at := now();
    new.edited_at := null;
    new.hidden := false;
    new.removed_at := null;
  else
    if new.body is distinct from old.body or new.topics is distinct from old.topics then new.edited_at := now(); end if;
    if new.repost_of is not null and old.body = '' then new.body := ''; end if;
  end if;
  if exists (select 1 from unnest(new.topics) t where t !~ '^[a-z0-9-]{2,32}$') then raise exception 'social:forbidden'; end if;
  new.flags := social_int.content_flags(new.body || ' ' || coalesce(new.link_url, ''));
  return new;
end $$;
create trigger social_posts_guard before insert or update on public.social_posts
  for each row execute function social_int.posts_guard();

create function social_int.posts_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  u text;
  target uuid;
begin
  if tg_op = 'INSERT' then
    if new.repost_of is null or new.body <> '' then
      update public.social_profiles set posts_count = posts_count + 1 where id = new.author_id;
    end if;
    if new.repost_of is not null then
      update public.social_posts set repost_count = repost_count + 1 where id = new.repost_of returning author_id into target;
      perform social_int.notify(target, new.author_id, 'repost', jsonb_build_object('post_id', new.repost_of::text));
    end if;
    foreach u in array social_int.mentions(new.body) loop
      select p.id into target from public.social_profiles p where p.username = u;
      if target is not null and social_int.can_see_post(new.id, target) then
        perform social_int.notify(target, new.author_id, 'mention', jsonb_build_object('post_id', new.id::text));
      end if;
    end loop;
  elsif tg_op = 'DELETE' then
    if old.repost_of is null or old.body <> '' then
      update public.social_profiles set posts_count = greatest(0, posts_count - 1) where id = old.author_id;
    end if;
    if old.repost_of is not null then
      update public.social_posts set repost_count = greatest(0, repost_count - 1) where id = old.repost_of;
    end if;
    delete from public.social_notifications n where n.entity ->> 'post_id' = old.id::text;
  end if;
  return null;
end $$;
create trigger social_posts_after after insert or delete on public.social_posts
  for each row execute function social_int.posts_after();

-- ---------------------------------------------------------------- polls
create table public.social_poll_options (
  post_id uuid not null references public.social_posts on delete cascade,
  idx smallint not null check (idx between 0 and 3),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  votes integer not null default 0,
  primary key (post_id, idx)
);
alter table public.social_poll_options enable row level security;
revoke all on public.social_poll_options from anon, authenticated;
grant select on public.social_poll_options to authenticated;
create policy social_poll_options_select on public.social_poll_options for select to authenticated
  using (social_int.can_see_post(post_id, (select auth.uid())));

create table public.social_poll_votes (
  post_id uuid not null,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  idx smallint not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  foreign key (post_id, idx) references public.social_poll_options on delete cascade
);
alter table public.social_poll_votes enable row level security;
revoke all on public.social_poll_votes from anon, authenticated;
grant select, insert, delete on public.social_poll_votes to authenticated;
create policy social_poll_votes_own on public.social_poll_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_poll_votes_insert on public.social_poll_votes for insert to authenticated
  with check (
    user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
    and social_int.can_see_post(post_id, (select auth.uid()))
    and exists (select 1 from public.social_posts p where p.id = post_id and p.poll_ends_at > now())
  );
create policy social_poll_votes_delete on public.social_poll_votes for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.social_posts p where p.id = post_id and p.poll_ends_at > now()));

create function social_int.poll_votes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.social_poll_options set votes = votes + 1 where post_id = new.post_id and idx = new.idx;
  else
    update public.social_poll_options set votes = greatest(0, votes - 1) where post_id = old.post_id and idx = old.idx;
  end if;
  return null;
end $$;
create trigger social_poll_votes_after after insert or delete on public.social_poll_votes
  for each row execute function social_int.poll_votes_after();

-- A poll is a post with 2-4 options, created in one step.
create function public.social_create_poll(
  p_body text, p_options text[], p_hours int default 24, p_topics text[] default '{}', p_audience text default 'public'
) returns public.social_posts
language plpgsql security definer set search_path = '' as $$
declare
  row public.social_posts;
  i int;
begin
  if not social_int.can_act(auth.uid()) then raise exception 'social:auth_required'; end if;
  if cardinality(p_options) not between 2 and 4 then raise exception 'social:forbidden'; end if;
  insert into public.social_posts (author_id, kind, body, topics, audience, poll_ends_at)
  values (auth.uid(), 'poll', coalesce(p_body, ''), coalesce(p_topics, '{}'), coalesce(p_audience, 'public'),
          now() + make_interval(hours => least(greatest(coalesce(p_hours, 24), 1), 168)))
  returning * into row;
  for i in 1 .. cardinality(p_options) loop
    insert into public.social_poll_options (post_id, idx, label) values (row.id, i - 1, btrim(p_options[i]));
  end loop;
  return row;
end $$;
revoke all on function public.social_create_poll(text, text[], int, text[], text) from public, anon;
grant execute on function public.social_create_poll(text, text[], int, text[], text) to authenticated;

-- ---------------------------------------------------------------- likes
create table public.social_post_likes (
  post_id uuid not null references public.social_posts on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index social_post_likes_user_idx on public.social_post_likes (user_id, created_at desc);
alter table public.social_post_likes enable row level security;
revoke all on public.social_post_likes from anon, authenticated;
grant select, insert, delete on public.social_post_likes to authenticated;
create policy social_post_likes_select on public.social_post_likes for select to authenticated
  using (user_id = (select auth.uid()) or (social_int.can_see_post(post_id, (select auth.uid())) and not social_int.blocked(user_id, (select auth.uid()))));
create policy social_post_likes_insert on public.social_post_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and social_int.can_act((select auth.uid())) and social_int.can_see_post(post_id, (select auth.uid())));
create policy social_post_likes_delete on public.social_post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.likes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.social_post_likes l where l.user_id = new.user_id and l.created_at > now() - interval '1 hour') > 300 then
      raise exception 'social:rate_limited';
    end if;
    update public.social_posts set like_count = like_count + 1 where id = new.post_id returning author_id into target;
    perform social_int.notify(target, new.user_id, 'like', jsonb_build_object('post_id', new.post_id::text));
  else
    update public.social_posts set like_count = greatest(0, like_count - 1) where id = old.post_id;
  end if;
  return null;
end $$;
create trigger social_post_likes_after after insert or delete on public.social_post_likes
  for each row execute function social_int.likes_after();

-- ---------------------------------------------------------------- comments
create table public.social_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.social_posts on delete cascade,
  author_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  parent_id uuid references public.social_comments on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  flags text[] not null default '{}',
  like_count integer not null default 0,
  reply_count integer not null default 0,
  hidden boolean not null default false,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index social_comments_post_idx on public.social_comments (post_id, parent_id, created_at);
create index social_comments_author_idx on public.social_comments (author_id, created_at desc);
alter table public.social_comments enable row level security;
revoke all on public.social_comments from anon, authenticated;
grant select, delete on public.social_comments to authenticated;
grant insert (post_id, parent_id, body) on public.social_comments to authenticated;
grant update (body) on public.social_comments to authenticated;

create function social_int.can_comment(post uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social_int.can_act(viewer) and coalesce((
    select social_int.can_see_post(p.id, viewer) and (
      p.author_id = viewer
      or (p.comments_policy = 'everyone')
      or (p.comments_policy = 'followers' and social_int.follows(viewer, p.author_id))
    )
    from public.social_posts p where p.id = post
  ), false)
$$;

create policy social_comments_select on public.social_comments for select to authenticated
  using (
    author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())) or (
      removed_at is null and not hidden
      and social_int.can_see_post(post_id, (select auth.uid()))
      and not social_int.blocked(author_id, (select auth.uid()))
      and (cardinality(flags) = 0 or not social_int.is_minor((select auth.uid())))
    )
  );
create policy social_comments_insert on public.social_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and social_int.can_comment(post_id, (select auth.uid())));
create policy social_comments_update_own on public.social_comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
-- the comment's author, the post's author (moderating their own post) or staff
create policy social_comments_delete on public.social_comments for delete to authenticated
  using (
    author_id = (select auth.uid()) or social_int.is_staff((select auth.uid()))
    or exists (select 1 from public.social_posts p where p.id = post_id and p.author_id = (select auth.uid()))
  );

create function social_int.comments_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  root uuid;
begin
  if tg_op = 'INSERT' then
    new.author_id := auth.uid();
    if (select count(*) from public.social_comments c where c.author_id = new.author_id and c.created_at > now() - interval '5 minutes') >= 20 then
      raise exception 'social:rate_limited';
    end if;
    if exists (select 1 from public.social_comments c where c.author_id = new.author_id and c.post_id = new.post_id
               and c.body = new.body and c.created_at > now() - interval '10 minutes') then
      raise exception 'social:duplicate';
    end if;
    if new.parent_id is not null then
      select coalesce(c.parent_id, c.id) into root from public.social_comments c where c.id = new.parent_id and c.post_id = new.post_id;
      if root is null then raise exception 'social:forbidden'; end if;
      new.parent_id := root; -- replies are one level deep
    end if;
    new.created_at := now();
  else
    if new.body is distinct from old.body then new.edited_at := now(); end if;
  end if;
  new.flags := social_int.content_flags(new.body);
  return new;
end $$;
create trigger social_comments_guard before insert or update on public.social_comments
  for each row execute function social_int.comments_guard();

create function social_int.comments_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  post_author uuid;
  parent_author uuid;
  u text;
  target uuid;
begin
  if tg_op = 'INSERT' then
    update public.social_posts set comment_count = comment_count + 1 where id = new.post_id returning author_id into post_author;
    if new.parent_id is not null then
      update public.social_comments set reply_count = reply_count + 1 where id = new.parent_id returning author_id into parent_author;
      perform social_int.notify(parent_author, new.author_id, 'reply', jsonb_build_object('post_id', new.post_id::text, 'comment_id', new.id::text));
    end if;
    if parent_author is distinct from post_author then
      perform social_int.notify(post_author, new.author_id, 'comment', jsonb_build_object('post_id', new.post_id::text, 'comment_id', new.id::text));
    end if;
    foreach u in array social_int.mentions(new.body) loop
      select p.id into target from public.social_profiles p where p.username = u;
      if target is not null and target is distinct from post_author and target is distinct from parent_author
         and social_int.can_see_post(new.post_id, target) then
        perform social_int.notify(target, new.author_id, 'mention', jsonb_build_object('post_id', new.post_id::text, 'comment_id', new.id::text));
      end if;
    end loop;
  else
    update public.social_posts set comment_count = greatest(0, comment_count - 1) where id = old.post_id;
    if old.parent_id is not null then
      update public.social_comments set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
    end if;
    delete from public.social_notifications n where n.entity ->> 'comment_id' = old.id::text;
  end if;
  return null;
end $$;
create trigger social_comments_after after insert or delete on public.social_comments
  for each row execute function social_int.comments_after();

create table public.social_comment_likes (
  comment_id uuid not null references public.social_comments on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.social_comment_likes enable row level security;
revoke all on public.social_comment_likes from anon, authenticated;
grant select, insert, delete on public.social_comment_likes to authenticated;
create policy social_comment_likes_select on public.social_comment_likes for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_comment_likes_insert on public.social_comment_likes for insert to authenticated
  with check (
    user_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
    and exists (select 1 from public.social_comments c where c.id = comment_id and social_int.can_see_post(c.post_id, (select auth.uid())))
  );
create policy social_comment_likes_delete on public.social_comment_likes for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.comment_likes_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.social_comments set like_count = like_count + 1 where id = new.comment_id;
  else
    update public.social_comments set like_count = greatest(0, like_count - 1) where id = old.comment_id;
  end if;
  return null;
end $$;
create trigger social_comment_likes_after after insert or delete on public.social_comment_likes
  for each row execute function social_int.comment_likes_after();

-- ---------------------------------------------------------------- saves and collections
create table public.social_saves (
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  post_id uuid not null references public.social_posts on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index social_saves_user_idx on public.social_saves (user_id, created_at desc);
alter table public.social_saves enable row level security;
revoke all on public.social_saves from anon, authenticated;
grant select, insert, delete on public.social_saves to authenticated;
create policy social_saves_own on public.social_saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy social_saves_insert on public.social_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and social_int.can_see_post(post_id, (select auth.uid())));
create policy social_saves_delete on public.social_saves for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.saves_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.social_posts set save_count = save_count + 1 where id = new.post_id;
  else
    update public.social_posts set save_count = greatest(0, save_count - 1) where id = old.post_id;
  end if;
  return null;
end $$;
create trigger social_saves_after after insert or delete on public.social_saves
  for each row execute function social_int.saves_after();

create table public.social_collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 280),
  is_public boolean not null default false,
  item_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index social_collections_owner_idx on public.social_collections (owner_id, updated_at desc);
alter table public.social_collections enable row level security;
revoke all on public.social_collections from anon, authenticated;
grant select, delete on public.social_collections to authenticated;
grant insert (title, description, is_public) on public.social_collections to authenticated;
grant update (title, description, is_public) on public.social_collections to authenticated;
create policy social_collections_select on public.social_collections for select to authenticated
  using (owner_id = (select auth.uid()) or (is_public and social_int.can_see(owner_id, (select auth.uid()))));
create function social_int.collection_count(uid uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.social_collections c where c.owner_id = uid
$$;
create policy social_collections_insert on public.social_collections for insert to authenticated
  with check (owner_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
              and social_int.collection_count((select auth.uid())) < 100);
create policy social_collections_update on public.social_collections for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy social_collections_delete on public.social_collections for delete to authenticated
  using (owner_id = (select auth.uid()));

-- items are posts or (phase 5) knowledge entries
create table public.social_collection_items (
  collection_id uuid not null references public.social_collections on delete cascade,
  item_type text not null check (item_type in ('post', 'knowledge')),
  item_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (collection_id, item_type, item_id)
);
alter table public.social_collection_items enable row level security;
revoke all on public.social_collection_items from anon, authenticated;
grant select, insert, delete on public.social_collection_items to authenticated;

create function social_int.owns_collection(c uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_collections x where x.id = c and x.owner_id = viewer)
$$;
create function social_int.can_see_collection(c uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.social_collections x where x.id = c
                 and (x.owner_id = viewer or (x.is_public and social_int.can_see(x.owner_id, viewer))))
$$;

create policy social_collection_items_select on public.social_collection_items for select to authenticated
  using (social_int.can_see_collection(collection_id, (select auth.uid())));
create policy social_collection_items_insert on public.social_collection_items for insert to authenticated
  with check (
    social_int.owns_collection(collection_id, (select auth.uid()))
    and (item_type <> 'post' or social_int.can_see_post(item_id, (select auth.uid())))
  );
create policy social_collection_items_delete on public.social_collection_items for delete to authenticated
  using (social_int.owns_collection(collection_id, (select auth.uid())));

create function social_int.collection_items_after() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c uuid := case when tg_op = 'DELETE' then old.collection_id else new.collection_id end;
begin
  update public.social_collections
  set item_count = greatest(0, item_count + case when tg_op = 'DELETE' then -1 else 1 end), updated_at = now()
  where id = c;
  return null;
end $$;
create trigger social_collection_items_after after insert or delete on public.social_collection_items
  for each row execute function social_int.collection_items_after();

-- ---------------------------------------------------------------- computed fields for the feed
-- the reposted post (a computed relationship: select=*,original_post(*))
create function public.original_post(p public.social_posts) returns setof public.social_posts rows 1
language sql stable set search_path = '' as $$
  select o.* from public.social_posts o where o.id = p.repost_of
$$;
create function public.liked_by_me(p public.social_posts) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.social_post_likes l where l.post_id = p.id and l.user_id = auth.uid())
$$;
create function public.saved_by_me(p public.social_posts) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.social_saves s where s.post_id = p.id and s.user_id = auth.uid())
$$;
create function public.reposted_by_me(p public.social_posts) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.social_posts r where r.repost_of = p.id and r.author_id = auth.uid() and r.body = '')
$$;
create function public.my_vote(p public.social_posts) returns smallint
language sql stable set search_path = '' as $$
  select v.idx from public.social_poll_votes v where v.post_id = p.id and v.user_id = auth.uid()
$$;

-- ---------------------------------------------------------------- feeds
-- Following: my posts and posts of the people I follow, newest first (keyset pagination).
create function public.social_feed_following(p_before timestamptz default null, p_lim int default 20)
returns setof public.social_posts
language sql stable set search_path = '' as $$
  select p.* from public.social_posts p
  where (p.author_id = auth.uid()
         or p.author_id in (select f.followee_id from public.social_follows f where f.follower_id = auth.uid() and f.status = 'accepted'))
    and (p_before is null or p.created_at < p_before)
    and not exists (select 1 from public.social_mutes m where m.muter_id = auth.uid() and m.muted_id = p.author_id)
  order by p.created_at desc
  limit least(greatest(p_lim, 1), 50)
$$;

-- Discover: recent public posts ranked by engagement and shared interests.
create function public.social_feed_discover(p_offset int default 0, p_lim int default 20)
returns setof public.social_posts
language sql stable set search_path = '' as $$
  with me as (select coalesce((select interests from public.social_profiles where id = auth.uid()), '{}') as interests)
  select p.* from public.social_posts p, me
  where p.created_at > now() - interval '14 days'
    and p.audience = 'public' and p.community_id is null
    and cardinality(p.flags) = 0
    and p.author_id <> auth.uid()
    and not (p.repost_of is not null and p.body = '')
    and not exists (select 1 from public.social_mutes m where m.muter_id = auth.uid() and m.muted_id = p.author_id)
  order by
    (p.like_count + 2 * p.comment_count + 3 * p.repost_count + 2 * p.save_count + 1)
      * (case when p.topics && me.interests then 1.6 else 1 end)
      / power(extract(epoch from (now() - p.created_at)) / 3600 + 2, 1.3) desc,
    p.created_at desc
  limit least(greatest(p_lim, 1), 50) offset least(greatest(p_offset, 0), 500)
$$;

-- Most used topics in public posts of the last days (aggregate counts only).
create function public.social_trending_topics(p_hours int default 72, p_lim int default 8)
returns table (topic text, posts bigint)
language sql stable security definer set search_path = '' as $$
  select t, count(*) from public.social_posts p, unnest(p.topics) t
  where social_int.is_member(auth.uid())
    and p.created_at > now() - make_interval(hours => least(greatest(p_hours, 1), 720))
    and p.audience = 'public' and p.community_id is null and not p.hidden and p.removed_at is null
    and cardinality(p.flags) = 0
    and exists (select 1 from public.social_profiles a where a.id = p.author_id and a.visibility = 'public')
  group by t order by count(*) desc, t
  limit least(greatest(p_lim, 1), 20)
$$;
revoke all on function public.social_trending_topics(int, int) from public, anon;
grant execute on function public.social_trending_topics(int, int) to authenticated;

create function public.social_search_posts(q text, p_before timestamptz default null, p_lim int default 20)
returns setof public.social_posts
language sql stable set search_path = '' as $$
  select p.* from public.social_posts p
  where char_length(btrim(q)) >= 2
    and p.search @@ websearch_to_tsquery('spanish', q)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(p_lim, 1), 50)
$$;

-- ---------------------------------------------------------------- Moments (24 h stories)
create table public.social_close_friends (
  owner_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  friend_id uuid not null references public.social_profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  check (owner_id <> friend_id)
);
alter table public.social_close_friends enable row level security;
revoke all on public.social_close_friends from anon, authenticated;
grant select, insert, delete on public.social_close_friends to authenticated;
create policy social_close_friends_own on public.social_close_friends for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.social_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  media_path text not null,
  media_kind text not null check (media_kind in ('image', 'video')),
  width integer,
  height integer,
  duration real check (duration is null or duration <= 60),
  caption text not null default '' check (char_length(caption) <= 200),
  audience text not null default 'followers' check (audience in ('public', 'followers', 'close_friends')),
  view_count integer not null default 0,
  hidden boolean not null default false,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index social_stories_author_idx on public.social_stories (author_id, created_at desc);
create index social_stories_expiry_idx on public.social_stories (expires_at);
alter table public.social_stories enable row level security;
revoke all on public.social_stories from anon, authenticated;
grant select, delete on public.social_stories to authenticated;
grant insert (media_path, media_kind, width, height, duration, caption, audience) on public.social_stories to authenticated;

create table public.social_highlights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 30),
  cover_path text,
  created_at timestamptz not null default now()
);
create table public.social_highlight_items (
  highlight_id uuid not null references public.social_highlights on delete cascade,
  story_id uuid not null references public.social_stories on delete cascade,
  added_at timestamptz not null default now(),
  primary key (highlight_id, story_id)
);
create index social_highlight_items_story_idx on public.social_highlight_items (story_id);

create function social_int.story_visible(
  p_author uuid, p_audience text, p_expires timestamptz, p_story uuid, p_hidden boolean, p_removed timestamptz, viewer uuid
) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_author = viewer then true
    when social_int.is_staff(viewer) then true
    when p_hidden or p_removed is not null then false
    when social_int.blocked(p_author, viewer) then false
    when p_expires <= now() and not exists (select 1 from public.social_highlight_items h where h.story_id = p_story) then false
    when p_audience = 'close_friends' then exists (
      select 1 from public.social_close_friends c where c.owner_id = p_author and c.friend_id = viewer)
    when p_audience = 'followers' then social_int.follows(viewer, p_author)
    else social_int.can_see(p_author, viewer)
  end
$$;

create function social_int.can_see_story(story uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select social_int.story_visible(s.author_id, s.audience, s.expires_at, s.id, s.hidden, s.removed_at, viewer)
    from public.social_stories s where s.id = story
  ), false)
$$;

create policy social_stories_select on public.social_stories for select to authenticated
  using (social_int.story_visible(author_id, audience, expires_at, id, hidden, removed_at, (select auth.uid())));
create policy social_stories_insert on public.social_stories for insert to authenticated
  with check (author_id = (select auth.uid()) and social_int.can_act((select auth.uid())));
create policy social_stories_delete on public.social_stories for delete to authenticated
  using (author_id = (select auth.uid()) or social_int.is_staff((select auth.uid())));

create function social_int.stories_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := auth.uid();
  if (select count(*) from public.social_stories s where s.author_id = new.author_id and s.created_at > now() - interval '1 day') >= 30 then
    raise exception 'social:rate_limited';
  end if;
  if new.media_path not like 'stories/' || new.author_id::text || '/%' then raise exception 'social:bad_path'; end if;
  if social_int.is_minor(new.author_id) and new.audience = 'public' then new.audience := 'followers'; end if;
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  return new;
end $$;
create trigger social_stories_guard before insert on public.social_stories
  for each row execute function social_int.stories_guard();

alter table public.social_highlights enable row level security;
revoke all on public.social_highlights from anon, authenticated;
grant select, delete on public.social_highlights to authenticated;
grant insert (title, cover_path) on public.social_highlights to authenticated;
grant update (title, cover_path) on public.social_highlights to authenticated;
create policy social_highlights_select on public.social_highlights for select to authenticated
  using (social_int.can_see(owner_id, (select auth.uid())));
create policy social_highlights_insert on public.social_highlights for insert to authenticated
  with check (owner_id = (select auth.uid()) and social_int.can_act((select auth.uid()))
              and (cover_path is null or cover_path like 'stories/' || (select auth.uid())::text || '/%'));
create policy social_highlights_update on public.social_highlights for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and (cover_path is null or cover_path like 'stories/' || (select auth.uid())::text || '/%'));
create policy social_highlights_delete on public.social_highlights for delete to authenticated
  using (owner_id = (select auth.uid()));

alter table public.social_highlight_items enable row level security;
revoke all on public.social_highlight_items from anon, authenticated;
grant select, insert, delete on public.social_highlight_items to authenticated;
create policy social_highlight_items_select on public.social_highlight_items for select to authenticated
  using (exists (select 1 from public.social_highlights h where h.id = highlight_id and social_int.can_see(h.owner_id, (select auth.uid()))));
create policy social_highlight_items_insert on public.social_highlight_items for insert to authenticated
  with check (
    exists (select 1 from public.social_highlights h where h.id = highlight_id and h.owner_id = (select auth.uid()))
    and exists (select 1 from public.social_stories s where s.id = story_id and s.author_id = (select auth.uid()))
  );
create policy social_highlight_items_delete on public.social_highlight_items for delete to authenticated
  using (exists (select 1 from public.social_highlights h where h.id = highlight_id and h.owner_id = (select auth.uid())));

create table public.social_story_views (
  story_id uuid not null references public.social_stories on delete cascade,
  viewer_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.social_story_views enable row level security;
revoke all on public.social_story_views from anon, authenticated;
grant select, insert on public.social_story_views to authenticated;
-- the author sees who viewed; viewers see their own views
create policy social_story_views_select on public.social_story_views for select to authenticated
  using (viewer_id = (select auth.uid())
         or exists (select 1 from public.social_stories s where s.id = story_id and s.author_id = (select auth.uid())));
create policy social_story_views_insert on public.social_story_views for insert to authenticated
  with check (viewer_id = (select auth.uid()) and social_int.can_see_story(story_id, (select auth.uid())));

create function social_int.story_views_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.social_stories set view_count = view_count + 1 where id = new.story_id and author_id <> new.viewer_id;
  return null;
end $$;
create trigger social_story_views_after after insert on public.social_story_views
  for each row execute function social_int.story_views_after();

create table public.social_story_reactions (
  story_id uuid not null references public.social_stories on delete cascade,
  user_id uuid not null default auth.uid() references public.social_profiles on delete cascade,
  emoji text not null check (emoji in ('🔥', '👏', '💡', '😂', '😮', '❤️')),
  created_at timestamptz not null default now(),
  primary key (story_id, user_id)
);
alter table public.social_story_reactions enable row level security;
revoke all on public.social_story_reactions from anon, authenticated;
grant select, insert, delete on public.social_story_reactions to authenticated;
grant update (emoji) on public.social_story_reactions to authenticated;
create policy social_story_reactions_select on public.social_story_reactions for select to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.social_stories s where s.id = story_id and s.author_id = (select auth.uid())));
create policy social_story_reactions_insert on public.social_story_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and social_int.can_act((select auth.uid())) and social_int.can_see_story(story_id, (select auth.uid())));
create policy social_story_reactions_update on public.social_story_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy social_story_reactions_delete on public.social_story_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

create function social_int.story_reactions_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform social_int.notify((select s.author_id from public.social_stories s where s.id = new.story_id), new.user_id,
    'story_reaction', jsonb_build_object('story_id', new.story_id::text));
  return null;
end $$;
create trigger social_story_reactions_after after insert on public.social_story_reactions
  for each row execute function social_int.story_reactions_after();

-- Story tray: me first, then people I follow with active Moments, unseen first.
create function public.social_story_tray()
returns table (author_id uuid, latest timestamptz, stories bigint, unseen boolean)
language sql stable set search_path = '' as $$
  select s.author_id, max(s.created_at), count(*),
         bool_or(not exists (select 1 from public.social_story_views v where v.story_id = s.id and v.viewer_id = auth.uid()))
  from public.social_stories s
  where s.expires_at > now()
    and (s.author_id = auth.uid()
         or s.author_id in (select f.followee_id from public.social_follows f where f.follower_id = auth.uid() and f.status = 'accepted'))
    and not exists (select 1 from public.social_mutes m where m.muter_id = auth.uid() and m.muted_id = s.author_id)
  group by s.author_id
  order by (s.author_id = auth.uid()) desc, 4 desc, 2 desc
  limit 60
$$;

-- ---------------------------------------------------------------- storage folders
create policy social_files_posts_read on storage.objects for select to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'posts' and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (
        select 1 from public.social_posts p
        where p.author_id::text = (storage.foldername(name))[2]
          and p.media @> jsonb_build_array(jsonb_build_object('path', name))
      )
    )
  );
create policy social_files_stories_read on storage.objects for select to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] = 'stories' and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (select 1 from public.social_stories s where s.media_path = name)
      or exists (select 1 from public.social_highlights h where h.cover_path = name)
    )
  );
create policy social_files_feed_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'social' and (storage.foldername(name))[1] in ('posts', 'stories')
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
create policy social_files_feed_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'social' and (storage.foldername(name))[1] in ('posts', 'stories')
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------- reports threshold
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  end if;
end $$;

revoke all on all functions in schema social_int from public;
grant execute on all functions in schema social_int to authenticated;
