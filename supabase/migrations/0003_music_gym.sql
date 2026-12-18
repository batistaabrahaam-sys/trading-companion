-- Music Studio + Gym Zone. Additive: does not touch the tables from 0001/0002.
-- Every row belongs to auth.users via user_id and is protected by RLS.
-- Body measurements (height / weight) are NOT stored in the database: they stay
-- on the user's device.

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

-- ------------------------------ Music Studio ------------------------------
create table public.music_favorites (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  title text not null default '',
  channel_title text not null default '',
  thumbnail_url text,
  duration_sec double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.music_playlists (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  description text not null default '',
  tracks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.music_history (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  video_id text not null,
  title text not null default '',
  channel_title text not null default '',
  thumbnail_url text,
  duration_sec double precision not null default 0,
  played_at timestamptz not null default now(),
  play_count integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- -------------------------------- Gym Zone --------------------------------
create table public.gym_workouts (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  title text not null default '',
  notes text not null default '',
  duration_min integer,
  exercises jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.gym_goals (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  kind text not null check (kind in ('weekly-workouts','exercise-reps','exercise-weight','technique','custom')),
  exercise text,
  target double precision not null default 0,
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.gym_profiles (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  username text not null default '',
  goals text not null default '',
  experience text not null default 'new' check (experience in ('new','intermediate','advanced')),
  training_type text not null default 'mixed' check (training_type in ('gym','calisthenics','mixed')),
  preferences text not null default '',
  celebrated_level integer not null default 1,
  celebrated_achievements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

select public.tc_owner_policies(t)
from unnest(array['music_favorites','music_playlists','music_history','gym_workouts','gym_goals','gym_profiles']) as t;
drop function public.tc_owner_policies(text);

create index gym_workouts_date_idx on public.gym_workouts (user_id, date);
