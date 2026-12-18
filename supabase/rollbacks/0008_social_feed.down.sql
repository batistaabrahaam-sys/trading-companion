-- Rollback of 0008_social_feed.sql: feed, comments, polls, saves, collections, Moments and highlights. Storage folders: posts/, stories/. Run the 0009 rollback first.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold; files in Storage are not removed by SQL:
-- empty the listed folders of the 'social' bucket from the dashboard or the Storage API first.
begin;

drop policy if exists social_files_posts_read on storage.objects;
drop policy if exists social_files_stories_read on storage.objects;
drop policy if exists social_files_feed_write on storage.objects;
drop policy if exists social_files_feed_delete on storage.objects;

drop table if exists public.social_story_reactions cascade;
drop table if exists public.social_story_views cascade;
drop table if exists public.social_highlight_items cascade;
drop table if exists public.social_highlights cascade;
drop table if exists public.social_stories cascade;
drop table if exists public.social_close_friends cascade;
drop table if exists public.social_collection_items cascade;
drop table if exists public.social_collections cascade;
drop table if exists public.social_saves cascade;
drop table if exists public.social_comment_likes cascade;
drop table if exists public.social_comments cascade;
drop table if exists public.social_post_likes cascade;
drop table if exists public.social_poll_votes cascade;
drop table if exists public.social_poll_options cascade;
drop table if exists public.social_posts cascade;

drop function if exists public.liked_by_me;
drop function if exists public.my_vote;
drop function if exists public.original_post;
drop function if exists public.reposted_by_me;
drop function if exists public.saved_by_me;
drop function if exists public.social_create_poll;
drop function if exists public.social_feed_discover;
drop function if exists public.social_feed_following;
drop function if exists public.social_search_posts;
drop function if exists public.social_story_tray;
drop function if exists public.social_trending_topics;
drop function if exists social_int.can_comment;
drop function if exists social_int.can_see_collection;
drop function if exists social_int.can_see_post;
drop function if exists social_int.can_see_story;
drop function if exists social_int.collection_count;
drop function if exists social_int.collection_items_after;
drop function if exists social_int.comment_likes_after;
drop function if exists social_int.comments_after;
drop function if exists social_int.comments_guard;
drop function if exists social_int.content_flags;
drop function if exists social_int.likes_after;
drop function if exists social_int.mentions;
drop function if exists social_int.owns_collection;
drop function if exists social_int.poll_votes_after;
drop function if exists social_int.post_visible;
drop function if exists social_int.posts_after;
drop function if exists social_int.posts_guard;
drop function if exists social_int.saves_after;
drop function if exists social_int.stories_guard;
drop function if exists social_int.story_reactions_after;
drop function if exists social_int.story_views_after;
drop function if exists social_int.story_visible;

-- back to the previous version of the report threshold handler
create or replace function social_int.on_report_threshold(kind text, target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  null;
end $$;


commit;
