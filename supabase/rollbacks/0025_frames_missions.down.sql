-- Undoes 0025_frames_missions.sql. Empty the bucket `missions` from the Storage page first; weeks already given stay.
drop policy if exists "missions_insert_own" on storage.objects;
drop policy if exists "missions_select" on storage.objects;
drop policy if exists "missions_delete" on storage.objects;
drop function if exists public.app_mission_decide(uuid, boolean, text);
drop function if exists public.app_mission_list();
drop function if exists public.app_mission_claim(text[]);
drop function if exists admin_int.mission_count(uuid);
drop table if exists public.app_mission_claims;
drop function if exists public.app_choose_frame(text, text);
drop function if exists public.app_draw_frame();
drop function if exists public.app_unlock_progress_frames();
drop table if exists public.app_frame_unlocks;
drop table if exists public.app_frames;
drop function if exists admin_int.frame_kind(text);
notify pgrst, 'reload schema';
