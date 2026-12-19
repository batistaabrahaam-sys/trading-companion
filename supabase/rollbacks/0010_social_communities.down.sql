-- Rollback of 0010_social_communities.sql: communities, channels, roles, events.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold; files in Storage are not removed by SQL:
-- empty the communities/ folder of the 'social' bucket from the dashboard or the Storage API first.
begin;

drop trigger if exists social_posts_community_guard on public.social_posts;
drop trigger if exists social_reports_community on public.social_reports;
drop policy if exists social_reports_select_community on public.social_reports;
drop policy if exists social_reports_update_community on public.social_reports;
-- community posts go with their communities
delete from public.social_posts where community_id is not null;
alter table public.social_posts drop constraint if exists social_posts_community_id_fkey;

drop policy if exists social_files_communities_read on storage.objects;
drop policy if exists social_files_communities_write on storage.objects;
drop policy if exists social_files_communities_delete on storage.objects;
drop policy if exists social_realtime_channel_read on realtime.messages;
drop policy if exists social_realtime_channel_write on realtime.messages;

drop table if exists public.social_event_rsvps cascade;
drop table if exists public.social_community_events cascade;
drop table if exists public.social_channel_reads cascade;
drop table if exists public.social_channel_reactions cascade;
drop table if exists public.social_channel_messages cascade;
drop table if exists public.social_channels cascade;
drop table if exists public.social_community_members cascade;
drop table if exists public.social_community_roles cascade;
drop table if exists public.social_communities cascade;

drop function if exists public.social_channel_mark_read;
drop function if exists public.social_channel_unread;
drop function if exists public.social_community_answer;
drop function if exists public.social_community_ban;
drop function if exists public.social_community_kick;
drop function if exists public.social_community_remove_comment;
drop function if exists public.social_community_remove_post;
drop function if exists public.social_community_set_custom_role;
drop function if exists public.social_community_set_role;
drop function if exists public.social_community_timeout;
drop function if exists public.social_community_transfer;
drop function if exists public.social_create_community;
drop function if exists public.social_delete_channel_message;
drop function if exists public.social_join_community;
drop function if exists public.social_my_communities;
drop function if exists public.social_pin_channel_message;
drop function if exists social_int.can_view_community;
drop function if exists social_int.channel_community;
drop function if exists social_int.channel_event;
drop function if exists social_int.channel_messages_after;
drop function if exists social_int.channel_messages_guard;
drop function if exists social_int.channel_reactions_after;
drop function if exists social_int.channels_guard;
drop function if exists social_int.check_over;
drop function if exists social_int.cmembers_after;
drop function if exists social_int.communities_guard;
drop function if exists social_int.community_can;
drop function if exists social_int.community_entity;
drop function if exists social_int.community_member;
drop function if exists social_int.community_posts_guard;
drop function if exists social_int.events_after;
drop function if exists social_int.events_guard;
drop function if exists social_int.in_channel_topic;
drop function if exists social_int.in_community;
drop function if exists social_int.is_community_admin;
drop function if exists social_int.notify_members;
drop function if exists social_int.reports_community;
drop function if exists social_int.role_rank;
drop function if exists social_int.roles_guard;
drop function if exists social_int.rsvps_after;

-- previous versions of the functions this migration replaced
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
    when p_community is not null then false
    when p_audience = 'followers' then social_int.follows(viewer, p_author)
    else social_int.can_see(p_author, viewer)
  end
$$;

create or replace function public.social_feed_following(p_before timestamptz default null, p_lim int default 20)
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

create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kind = 'post' then update public.social_posts set hidden = true where id = target;
  elsif kind = 'comment' then update public.social_comments set hidden = true where id = target;
  elsif kind = 'story' then update public.social_stories set hidden = true where id = target;
  elsif kind = 'message' then update public.social_messages set hidden = true where id = target;
  end if;
end $$;

commit;
