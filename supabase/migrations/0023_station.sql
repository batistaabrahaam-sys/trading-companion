-- Station: boards and the folders of the Studio desk, synced like the rest of the app.
-- Additive: touches no existing table. Until it runs, the app keeps this data on the device and
-- uploads it on its own afterwards.
-- Rollback: supabase/rollbacks/0023_station.down.sql

create table public.station_folders (
  id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  name text not null default '' check (char_length(name) <= 200),
  kind text not null default 'personal',
  color text not null default '#e8b04b',
  x double precision not null default 0,
  y double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create table public.station_boards (
  id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  kind text not null default 'personal',
  -- no foreign key: the two tables upload one after the other
  folder_id uuid,
  x double precision not null default 0,
  y double precision not null default 0,
  background jsonb not null default '{}'::jsonb,
  -- the app stops at 350 000 characters; accents take two bytes
  -- 'board' or 'pad'; pad: text, paper and typeface of a notepad
  format text not null default 'board',
  pad jsonb check (pad is null or octet_length(pad::text) <= 1500000),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 1500000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

do $$
declare
  t text;
begin
  foreach t in array array['station_folders', 'station_boards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create index %I on public.%I (user_id, server_updated_at)', t || '_server_updated_idx', t);
    execute format('create trigger tc_server_time before insert or update on public.%I for each row execute function public.tc_server_time()', t);
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Pictures of the boards: private, one folder per user (station/<user id>/<picture id>).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('station', 'station', false, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "station_files_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'station' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "station_files_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'station' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "station_files_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'station' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'station' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "station_files_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'station' and (storage.foldername(name))[1] = (select auth.uid())::text);

notify pgrst, 'reload schema';
