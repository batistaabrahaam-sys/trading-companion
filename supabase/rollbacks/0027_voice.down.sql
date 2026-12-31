-- Undoes 0027_voice.sql. Only the daily counts are lost.
drop function if exists public.app_voice_use(int);
drop table if exists admin_int.voice_use;
notify pgrst, 'reload schema';
