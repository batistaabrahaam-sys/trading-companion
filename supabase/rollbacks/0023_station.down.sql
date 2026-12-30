-- Undoes 0023_station.sql. Deletes every board and folder saved in the cloud (devices keep their copy).
-- The bucket has to be emptied from the dashboard before it can be deleted.
drop policy if exists "station_files_select_own" on storage.objects;
drop policy if exists "station_files_insert_own" on storage.objects;
drop policy if exists "station_files_update_own" on storage.objects;
drop policy if exists "station_files_delete_own" on storage.objects;
drop table if exists public.station_boards;
drop table if exists public.station_folders;
notify pgrst, 'reload schema';
