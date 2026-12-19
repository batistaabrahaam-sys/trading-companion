-- Rollback of 0013_social_moderation.sql: drops the moderation queue, actions and log, and restores
-- the challenge leaderboard of 0011. Suspensions already applied stay on the profiles.
drop function if exists public.social_moderate(text, uuid, text, text, integer);
drop function if exists public.social_moderation_queue(integer, integer);
drop function if exists social_int.mod_kind_label(text);
drop function if exists social_int.mod_set_hidden(text, uuid, boolean);
drop function if exists social_int.mod_target(text, uuid);
drop table if exists public.social_moderation_log;

drop function if exists public.social_challenge_leaderboard(uuid, integer);
create function public.social_challenge_leaderboard(p_challenge uuid default null, p_lim integer default 20)
returns table (
  user_id uuid, username text, display_name text, avatar_path text,
  points bigint, checkins bigint, completed boolean, is_me boolean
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
  )
  select b.user_id, pr.username, pr.display_name, pr.avatar_path, b.pts, b.n, b.done, b.user_id = auth.uid()
  from base b
  join public.social_profiles pr on pr.id = b.user_id
  where social_int.is_member(auth.uid()) and b.n > 0
    and (b.user_id = auth.uid() or (social_int.can_see(b.user_id, auth.uid()) and not social_int.is_minor(b.user_id)))
  order by b.pts desc, b.n desc, pr.username
  limit least(greatest(coalesce(p_lim, 20), 1), 50)
$$;
revoke all on function public.social_challenge_leaderboard(uuid, integer) from public, anon;
grant execute on function public.social_challenge_leaderboard(uuid, integer) to authenticated;
