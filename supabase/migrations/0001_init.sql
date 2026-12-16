-- Trading Companion schema. Every row belongs to auth.users via user_id, protected by RLS.
create extension if not exists "pgcrypto";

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

create table public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  priority text not null check (priority in ('high','medium','low')),
  category text not null default 'General',
  scope text not null default 'daily' check (scope in ('daily','weekly')),
  due_date date,
  recurrence jsonb not null default '{"type":"none"}',
  completed_at timestamptz,
  completions jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.rules (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  text text not null,
  category text not null default 'General',
  favorite boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.notes (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  content text not null,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null,
  timezone text not null,
  start text not null,
  "end" text not null,
  days int[] not null default '{1,2,3,4,5}',
  color text not null default 'emerald',
  checklist jsonb not null default '[]',
  checklist_done jsonb not null default '{}',
  reminder_minutes int,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.reminders (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  title text not null,
  time text not null,
  repeat text not null check (repeat in ('once','daily','weekdays')),
  date date,
  enabled boolean not null default true,
  last_fired_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.goals (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  text text not null,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.recaps (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  reflection text not null default '',
  wins text not null default '',
  lessons text not null default '',
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  settings jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "profiles_own" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);

select public.tc_owner_policies(t) from unnest(array['tasks','rules','notes','sessions','reminders','goals','recaps']) as t;
drop function public.tc_owner_policies(text);
