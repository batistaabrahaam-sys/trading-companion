-- Penguin Companion — Liquid Glass / Wallpaper Studio
--
-- Appearance preferences (theme, wallpaper choice and adjustments, glass, motion,
-- accent, performance profile) live in profiles.settings (JSONB) and need no new column.
--
-- A user's OWN wallpaper photo normally stays on their device (IndexedDB). Only when
-- they turn on "Guardar mi foto en mi cuenta" in Apariencia is it uploaded to this
-- PRIVATE bucket, one object per user: wallpapers/<user id>/wallpaper.
-- Nobody else can read it (policies below); there is no public URL.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wallpapers', 'wallpapers', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "wallpapers_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "wallpapers_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'wallpapers' and (storage.foldername(name))[1] = auth.uid()::text);
