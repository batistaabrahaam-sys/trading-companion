-- Social Hub, phase 7: moderation queue and actions for the staff, an audit log of every
-- decision, and challenge leaderboards that always show the viewer's own position.
-- Staff are the rows of public.social_staff (added by the project owner with SQL).
-- Rollback: supabase/rollbacks/0013_social_moderation.down.sql

-- ---------------------------------------------------------------- audit log
create table public.social_moderation_log (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references public.social_profiles on delete set null,
  target_type text not null,
  target_id uuid not null,
  author_id uuid references public.social_profiles on delete set null,
  action text not null check (action in ('dismiss', 'hide', 'restore', 'suspend', 'unsuspend')),
  suspend_days integer check (suspend_days is null or suspend_days in (1, 7, 30, 365)),
  note text not null default '' check (char_length(note) <= 500),
  reports integer not null default 0,
  created_at timestamptz not null default now()
);
create index social_moderation_log_created_idx on public.social_moderation_log (created_at desc);
create index social_moderation_log_target_idx on public.social_moderation_log (target_type, target_id);
alter table public.social_moderation_log enable row level security;
revoke all on public.social_moderation_log from anon, authenticated;
grant select on public.social_moderation_log to authenticated;
-- written only by social_moderate(); read only by the staff
create policy social_moderation_log_staff on public.social_moderation_log for select to authenticated
  using (social_int.is_staff((select auth.uid())));

-- ---------------------------------------------------------------- what a report points at
-- Author, a short text preview and a link for the staff. Private messages show only the reported message.
create function social_int.mod_target(kind text, target uuid)
returns table (author_id uuid, preview text, href text, is_hidden boolean, can_hide boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if kind = 'user' then
    return query select p.id, p.display_name || ' (@' || p.username || ') ' || left(p.bio, 200),
      '/app/social/u/' || p.username, false, false
    from public.social_profiles p where p.id = target;
  elsif kind = 'post' then
    return query select x.author_id, left(x.body, 400), '/app/social/post/' || x.id, x.hidden, true
    from public.social_posts x where x.id = target;
  elsif kind = 'comment' then
    return query select x.author_id, left(x.body, 400), '/app/social/post/' || x.post_id, x.hidden, true
    from public.social_comments x where x.id = target;
  elsif kind = 'story' then
    return query select x.author_id, coalesce(nullif(x.caption, ''), 'Moment sin texto'), null::text, x.hidden, true
    from public.social_stories x where x.id = target;
  elsif kind = 'message' then
    return query select x.sender_id, left(x.body, 400), null::text, x.hidden, true
    from public.social_messages x where x.id = target;
  elsif kind = 'channel_message' then
    return query select x.sender_id, left(x.body, 400), null::text, x.hidden, true
    from public.social_channel_messages x where x.id = target;
  elsif kind = 'community' then
    return query select x.owner_id, x.name || ': ' || left(x.description, 300),
      '/app/social/communities/' || x.slug, false, false
    from public.social_communities x where x.id = target;
  elsif kind = 'knowledge' then
    return query select x.author_id, x.title || ': ' || left(x.body, 300), '/app/social/knowledge/' || x.id, x.hidden, true
    from public.social_knowledge x where x.id = target;
  elsif kind = 'answer' then
    return query select x.author_id, left(x.body, 400), '/app/social/knowledge/' || x.entry_id, x.hidden, true
    from public.social_knowledge_answers x where x.id = target;
  elsif kind = 'challenge' then
    return query select x.created_by, x.title || ': ' || left(x.description, 300), '/app/social/challenges/' || x.id, x.hidden, true
    from public.social_challenges x where x.id = target;
  elsif kind = 'live_room' then
    return query select x.host_id, x.title || ': ' || left(x.description, 300), '/app/social/live/' || x.id, x.hidden, true
    from public.social_live_rooms x where x.id = target;
  end if;
end $$;

create function social_int.mod_set_hidden(kind text, target uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = value where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = value where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = value where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = value where id = target;
  elsif kind = 'channel_message' then update public.social_channel_messages set hidden = value where id = target;
  elsif kind = 'knowledge' then update public.social_knowledge set hidden = value where id = target;
  elsif kind = 'answer' then update public.social_knowledge_answers set hidden = value where id = target;
  elsif kind = 'challenge' then update public.social_challenges set hidden = value where id = target;
  elsif kind = 'live_room' then
    update public.social_live_rooms set hidden = value where id = target;
    -- a hidden room cannot stay on air
    if value and exists (select 1 from public.social_live_rooms r where r.id = target and r.status = 'live') then
      perform social_int.live_close(target);
    end if;
  end if;
end $$;

create function social_int.mod_kind_label(kind text) returns text
language sql immutable set search_path = '' as $$
  select case kind
    when 'post' then 'publicación' when 'comment' then 'comentario' when 'story' then 'Moment'
    when 'message' then 'mensaje' when 'channel_message' then 'mensaje' when 'knowledge' then 'entrada de Knowledge'
    when 'answer' then 'respuesta' when 'challenge' then 'reto' when 'live_room' then 'sala en directo'
    else 'contenido' end
$$;

-- ---------------------------------------------------------------- queue
-- Open reports grouped by what they point at. Safety of minors and scams first, then by how many
-- different people reported it.
create function public.social_moderation_queue(p_offset integer default 0, p_lim integer default 30)
returns table (
  target_type text, target_id uuid, reporters bigint, reasons text[], details text[],
  last_at timestamptz, community_id uuid, author_id uuid, author_username text, author_name text,
  author_suspended_until timestamptz, preview text, href text, is_hidden boolean, can_hide boolean, gone boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not social_int.is_staff(auth.uid()) then raise exception 'social:forbidden'; end if;
  return query
  with g as (
    select r.target_type as tt, r.target_id as tid,
      count(distinct r.reporter_id) as n,
      array_agg(distinct r.reason) as rs,
      (array_agg(r.details order by r.created_at desc) filter (where r.details <> ''))[1:3] as ds,
      max(r.created_at) as last,
      (array_agg(r.community_id) filter (where r.community_id is not null))[1] as cid
    from public.social_reports r
    where r.status = 'open'
    group by r.target_type, r.target_id
  )
  select g.tt, g.tid, g.n, g.rs, g.ds, g.last, g.cid,
    t.author_id, p.username, p.display_name, p.suspended_until,
    t.preview, t.href, coalesce(t.is_hidden, false), coalesce(t.can_hide, false), t.author_id is null and t.preview is null
  from g
  left join lateral social_int.mod_target(g.tt, g.tid) t on true
  left join public.social_profiles p on p.id = t.author_id
  order by ('minor_safety' = any(g.rs)) desc, ('scam' = any(g.rs) or 'impersonation' = any(g.rs)) desc,
    g.n desc, g.last desc
  offset greatest(coalesce(p_offset, 0), 0)
  limit least(greatest(coalesce(p_lim, 30), 1), 100);
end $$;

-- ---------------------------------------------------------------- actions
-- dismiss: the reports were wrong (hidden content is shown again)
-- hide / restore: hide the content for everyone, or show it again
-- suspend / unsuspend: the author can read but not post, comment, message or open rooms
create function public.social_moderate(
  p_type text, p_target uuid, p_action text, p_note text default '', p_days integer default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t record;
  n integer;
begin
  if not social_int.is_staff(uid) then raise exception 'social:forbidden'; end if;
  if p_action not in ('dismiss', 'hide', 'restore', 'suspend', 'unsuspend')
     or char_length(coalesce(p_note, '')) > 500 then
    raise exception 'social:bad_request';
  end if;
  select * into t from social_int.mod_target(p_type, p_target);
  if p_action <> 'dismiss' and t.author_id is null then raise exception 'social:not_found'; end if;

  if p_action in ('hide', 'restore') then
    if not t.can_hide then raise exception 'social:bad_request'; end if;
    perform social_int.mod_set_hidden(p_type, p_target, p_action = 'hide');
  elsif p_action = 'dismiss' then
    if t.can_hide and t.is_hidden then perform social_int.mod_set_hidden(p_type, p_target, false); end if;
  else
    if social_int.is_staff(t.author_id) then raise exception 'social:forbidden'; end if;
    if p_action = 'suspend' and (p_days is null or p_days not in (1, 7, 30, 365)) then
      raise exception 'social:bad_request';
    end if;
    update public.social_profiles
    set suspended_until = case when p_action = 'suspend' then now() + make_interval(days => p_days) end
    where id = t.author_id;
  end if;

  update public.social_reports
  set status = case when p_action in ('dismiss', 'restore', 'unsuspend') then 'dismissed' else 'actioned' end,
      resolution = left(coalesce(p_note, ''), 500)
  where target_type = p_type and target_id = p_target and status = 'open';
  get diagnostics n = row_count;

  insert into public.social_moderation_log (staff_id, target_type, target_id, author_id, action, suspend_days, note, reports)
  values (uid, p_type, p_target, t.author_id, p_action,
          case when p_action = 'suspend' then p_days end, left(coalesce(p_note, ''), 500), n);

  -- the author is told what happened (no staff name)
  if p_action = 'hide' then
    perform social_int.notify(t.author_id, null, 'moderation', jsonb_build_object(
      'action', 'hide', 'target_type', p_type, 'target_id', p_target,
      'label', 'Hemos ocultado tu ' || social_int.mod_kind_label(p_type) || ' porque incumple las normas de la comunidad.'));
  elsif p_action = 'suspend' then
    perform social_int.notify(t.author_id, null, 'moderation', jsonb_build_object(
      'action', 'suspend', 'days', p_days,
      'label', 'Tu cuenta queda suspendida ' || case p_days when 1 then 'durante 1 día' when 365 then 'durante un año'
        else 'durante ' || p_days || ' días' end
        || ' por incumplir las normas: puedes leer, pero no publicar, comentar ni escribir mensajes.'));
  end if;
end $$;

-- ---------------------------------------------------------------- leaderboards
-- Same rules as before, plus a rank, and the viewer's own row even when outside the top.
drop function public.social_challenge_leaderboard(uuid, integer);
create function public.social_challenge_leaderboard(p_challenge uuid default null, p_lim integer default 20)
returns table (
  user_id uuid, username text, display_name text, avatar_path text,
  points bigint, checkins bigint, completed boolean, is_me boolean, rank bigint
)
language sql stable security definer set search_path = '' as $$
  with base as (
    select p.user_id, p.points::bigint as pts, p.checkins::bigint as n, p.completed_at is not null as done
    from public.social_challenge_participants p
    where p_challenge is not null and p.challenge_id = p_challenge
    union all
    select k.user_id,
      sum(10 + case when char_length(k.note) >= 40 then 5 else 0 end)
        + 50 * (select count(*) from public.social_challenge_participants q
                where q.user_id = k.user_id and q.completed_at > now() - interval '30 days'),
      count(*), false
    from public.social_challenge_checkins k
    where p_challenge is null and k.created_at > now() - interval '30 days'
    group by k.user_id
  ),
  visible as (
    select b.user_id, pr.username, pr.display_name, pr.avatar_path, b.pts, b.n, b.done,
      b.user_id = auth.uid() as me
    from base b
    join public.social_profiles pr on pr.id = b.user_id
    where social_int.is_member(auth.uid()) and b.n > 0
      and (b.user_id = auth.uid() or (social_int.can_see(b.user_id, auth.uid()) and not social_int.is_minor(b.user_id)))
  ),
  ranked as (
    select v.*,
      rank() over (order by v.pts desc, v.n desc) as rk,
      row_number() over (order by v.pts desc, v.n desc, v.username) as rn
    from visible v
  )
  select r.user_id, r.username, r.display_name, r.avatar_path, r.pts, r.n, r.done, r.me, r.rk
  from ranked r
  where r.rn <= least(greatest(coalesce(p_lim, 20), 1), 50) or r.me
  order by r.rn
$$;

-- ---------------------------------------------------------------- grants
revoke all on function social_int.mod_target(text, uuid) from public, anon, authenticated;
revoke all on function social_int.mod_set_hidden(text, uuid, boolean) from public, anon, authenticated;
revoke all on function social_int.mod_kind_label(text) from public, anon, authenticated;
revoke all on function public.social_moderation_queue(integer, integer) from public, anon;
grant execute on function public.social_moderation_queue(integer, integer) to authenticated;
revoke all on function public.social_moderate(text, uuid, text, text, integer) from public, anon;
grant execute on function public.social_moderate(text, uuid, text, text, integer) to authenticated;
revoke all on function public.social_challenge_leaderboard(uuid, integer) from public, anon;
grant execute on function public.social_challenge_leaderboard(uuid, integer) to authenticated;
