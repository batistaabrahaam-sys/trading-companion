-- Undoes 0024_iglu_member.sql: nobody is a member and the server limits nothing.
drop trigger if exists iglu_member_only on public.social_community_members;
drop trigger if exists iglu_one_challenge on public.social_challenge_participants;
drop function if exists public.app_set_member(uuid, boolean);
drop function if exists public.app_set_frame(text);
drop function if exists admin_int.iglu_community();
drop function if exists admin_int.iglu_challenge();
drop function if exists admin_int.is_member(uuid);
drop table if exists admin_int.member_log;
drop table if exists public.app_members;
notify pgrst, 'reload schema';
