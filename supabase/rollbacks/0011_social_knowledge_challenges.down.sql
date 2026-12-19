-- Rollback of 0011_social_knowledge_challenges.sql: knowledge graph, entries, answers, challenges and badges.
-- Run it in the Supabase SQL editor (or psql) only to undo that migration, newest first.
-- It deletes the data those tables hold.
begin;

-- collections go back to the 0008 rule; knowledge items in collections are removed
delete from public.social_collection_items where item_type = 'knowledge';
drop policy if exists social_collection_items_insert on public.social_collection_items;
create policy social_collection_items_insert on public.social_collection_items for insert to authenticated
  with check (
    social_int.owns_collection(collection_id, (select auth.uid()))
    and (item_type <> 'post' or social_int.can_see_post(item_id, (select auth.uid())))
  );

-- the report threshold goes back to its 0010 version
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

drop function if exists public.social_challenge_leaderboard(uuid, integer);
drop function if exists public.social_challenge_checkin(uuid, text);
drop function if exists public.social_accept_answer(uuid, uuid);
drop function if exists public.social_knowledge_related(uuid, integer);
drop function if exists public.social_knowledge_search(text, text, uuid, text, text, boolean, integer, integer);

drop function if exists social_int.challenge_day(public.social_challenge_participants);
drop table if exists public.social_challenge_checkins cascade;
drop table if exists public.social_challenge_participants cascade;
drop table if exists public.social_challenges cascade;
drop table if exists public.social_answer_votes cascade;
alter table if exists public.social_knowledge drop constraint if exists social_knowledge_accepted_fkey;
drop table if exists public.social_knowledge_answers cascade;
drop table if exists public.social_knowledge_saves cascade;
drop table if exists public.social_knowledge_votes cascade;
drop table if exists public.social_knowledge_concepts cascade;
drop table if exists public.social_knowledge cascade;
drop table if exists public.social_concept_links cascade;
drop table if exists public.social_concepts cascade;
drop table if exists public.social_badges cascade;

-- notifications that point to removed entries
delete from public.social_notifications where type in ('answer', 'badge', 'challenge');
delete from public.social_reports where target_type in ('knowledge', 'answer', 'challenge');

drop function if exists social_int.challenge_has_others(uuid, uuid);
drop function if exists social_int.cparticipants_after();
drop function if exists social_int.cparticipants_guard();
drop function if exists social_int.challenges_guard();
drop function if exists social_int.avotes_after();
drop function if exists social_int.kanswers_after();
drop function if exists social_int.kanswers_guard();
drop function if exists social_int.kvotes_after();
drop function if exists social_int.kconcepts_after();
drop function if exists social_int.kconcepts_guard();
drop function if exists social_int.knowledge_after();
drop function if exists social_int.knowledge_guard();
drop function if exists social_int.can_see_knowledge(uuid, uuid);
drop function if exists social_int.knowledge_visible(uuid, boolean, uuid);
drop function if exists social_int.award(uuid, text, uuid, text);

commit;
