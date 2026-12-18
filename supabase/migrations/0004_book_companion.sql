-- Book Companion. Additive: does not touch the tables from 0001-0003.
-- Rows belong to auth.users via user_id and are protected by RLS.
-- Book files (PDF / EPUB) go to the PRIVATE Storage bucket `books`, one folder
-- per user (`<user id>/<book id>.<ext>`); only the owner can read or write it.
-- Reader preferences live in profiles.settings (no table needed).

create or replace function public.tc_owner_policies(tbl text) returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format('create policy "%1$s_select_own" on public.%1$I for select using (auth.uid() = user_id)', tbl);
  execute format('create policy "%1$s_insert_own" on public.%1$I for insert with check (auth.uid() = user_id)', tbl);
  execute format('create policy "%1$s_update_own" on public.%1$I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', tbl);
  execute format('create policy "%1$s_delete_own" on public.%1$I for delete using (auth.uid() = user_id)', tbl);
  execute format('create index if not exists %1$s_user_updated_idx on public.%1$I (user_id, updated_at)', tbl);
  execute format('alter publication supabase_realtime add table public.%I', tbl);
end $$;

create table public.books (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  author text not null default '',
  category text not null default 'otros',
  description text not null default '',
  format text not null check (format in ('pdf', 'epub')),
  file_name text not null default '',
  file_size bigint not null default 0,
  file_hash text not null default '',
  page_count integer not null default 0,
  cover_data_url text,
  status text not null default 'pending' check (status in ('pending', 'reading', 'finished')),
  favorite boolean not null default false,
  progress double precision not null default 0,
  last_page integer not null default 1,
  last_location text,
  last_chapter text,
  furthest_page integer not null default 0,
  last_opened_at timestamptz,
  reading_seconds integer not null default 0,
  finished_at timestamptz,
  storage_path text,
  has_text boolean not null default false,
  toc jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.book_marks (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  book_id uuid not null,
  kind text not null check (kind in ('bookmark', 'highlight')),
  page integer not null default 1,
  cfi text,
  text text not null default '',
  color text not null default 'yellow',
  rects jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.book_notes (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  book_id uuid not null,
  page integer,
  chapter text,
  cfi text,
  kind text not null default 'note' check (kind in ('note', 'idea', 'concept', 'quote', 'reflection')),
  content text not null default '',
  quote text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

select public.tc_owner_policies(t) from unnest(array['books', 'book_marks', 'book_notes']) as t;
drop function public.tc_owner_policies(text);

create index book_marks_book_idx on public.book_marks (user_id, book_id);
create index book_notes_book_idx on public.book_notes (user_id, book_id);

-- ------------------------- Storage: private bucket -------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/pdf', 'application/epub+zip'])
on conflict (id) do nothing;

create policy "books_files_select_own" on storage.objects for select to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "books_files_insert_own" on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "books_files_update_own" on storage.objects for update to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "books_files_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);
