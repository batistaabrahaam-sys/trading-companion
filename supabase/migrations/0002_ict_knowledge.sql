-- ICT Knowledge Engine: creators, per-video state, notes, AI conversations and
-- imported transcripts. Additive: does not touch the tables from 0001.
-- Every row belongs to auth.users via user_id and is protected by RLS.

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

create table public.creators (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  input text not null,
  channel_id text,
  handle text,
  title text,
  thumbnail_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.video_states (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  channel_id text not null,
  video_title text not null default '',
  progress_sec double precision not null default 0,
  duration_sec double precision not null default 0,
  watched boolean not null default false,
  last_watched_at timestamptz,
  favorite boolean not null default false,
  categories jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.video_notes (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  channel_id text not null,
  video_title text not null default '',
  kind text not null default 'note' check (kind in ('note','bookmark')),
  content text not null default '',
  time_sec double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.video_messages (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  channel_id text not null,
  role text not null check (role in ('user','assistant')),
  content text not null,
  answer jsonb,
  mode text not null default 'ask',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

select public.tc_owner_policies(t) from unnest(array['creators','video_states','video_notes','video_messages']) as t;
drop function public.tc_owner_policies(text);

create index video_notes_video_idx on public.video_notes (user_id, video_id);
create index video_messages_video_idx on public.video_messages (user_id, video_id);

-- Imported transcripts (large): fetched on demand per video, not through the
-- realtime sync queue. One per user and video.
create table public.video_transcripts (
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  source text not null,
  language text,
  segments jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
alter table public.video_transcripts enable row level security;
create policy "video_transcripts_own" on public.video_transcripts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
