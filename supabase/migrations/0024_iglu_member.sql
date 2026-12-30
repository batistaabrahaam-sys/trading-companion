-- Iglu Member: who has the paid membership. The database is the one that decides; nobody can give it to themselves.
-- Until payments are open, a founder or a co-founder gives it by hand with app_set_member(). A payment provider will
-- write in this same table with the service role.
-- Rollback: supabase/rollbacks/0024_iglu_member.down.sql

create table public.app_members (
  user_id uuid primary key references auth.users on delete cascade,
  -- it is given at random, once, and kept
  card text not null check (card in ('silver', 'black')),
  frame text not null default 'chrome' check (frame in ('none', 'chrome', 'ice', 'aurora', 'gold')),
  since timestamptz not null default now(),
  -- null: until someone takes it away
  until timestamptz,
  source text not null default 'manual',
  updated_at timestamptz not null default now()
);
alter table public.app_members enable row level security;
revoke all on public.app_members from anon, authenticated;
-- the card and the frame are shown on the profile; how long it lasts and where it came from are not
grant select (user_id, card, frame, since) on public.app_members to authenticated;
create policy app_members_read on public.app_members for select to authenticated using (until is null or until > now());

create table admin_int.member_log (
  id bigint generated always as identity primary key,
  by_user uuid,
  user_id uuid not null,
  given boolean not null,
  created_at timestamptz not null default now()
);

-- The founding team always counts as a member.
create function admin_int.is_member(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select admin_int.role_of(uid) in ('founder', 'cofounder')
    or exists (select 1 from public.app_members m where m.user_id = uid and (m.until is null or m.until > now()))
$$;

create function public.app_set_member(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or admin_int.role_of(me) not in ('founder', 'cofounder') then raise exception 'admin:forbidden'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'admin:not_found'; end if;
  if p_on then
    insert into public.app_members as m (user_id, card) values (p_user, case when random() < 0.5 then 'silver' else 'black' end)
    on conflict (user_id) do update set
      since = case when m.until is not null and m.until <= now() then now() else m.since end,
      until = null, source = 'manual', updated_at = now();
  else
    update public.app_members m set until = now(), updated_at = now() where m.user_id = p_user and (m.until is null or m.until > now());
    if not found then return; end if;
  end if;
  insert into admin_int.member_log (by_user, user_id, given) values (me, p_user, coalesce(p_on, false));
end $$;

create function public.app_set_frame(p_frame text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.app_members m set frame = p_frame, updated_at = now()
  where m.user_id = auth.uid() and (m.until is null or m.until > now());
  if not found then raise exception 'iglu:not_member'; end if;
end $$;

-- What is shared with others is also limited here. The rest (tasks, books...) belongs to each person and is
-- limited in the app.
create function admin_int.iglu_community() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not admin_int.is_member(new.user_id) then raise exception 'social:iglu_communities'; end if;
  return new;
end $$;
create trigger iglu_member_only before insert on public.social_community_members
  for each row execute function admin_int.iglu_community();

create function admin_int.iglu_challenge() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not admin_int.is_member(new.user_id) and exists (
    select 1 from public.social_challenge_participants p
    join public.social_challenges c on c.id = p.challenge_id
    where p.user_id = new.user_id and p.challenge_id <> new.challenge_id and p.completed_at is null
      and p.joined_at + make_interval(days => c.days) > now()
  ) then raise exception 'social:iglu_challenges'; end if;
  return new;
end $$;
create trigger iglu_one_challenge before insert on public.social_challenge_participants
  for each row execute function admin_int.iglu_challenge();

revoke all on all functions in schema admin_int from public, anon, authenticated;
revoke all on function public.app_set_member(uuid, boolean), public.app_set_frame(text) from public, anon, authenticated;
grant execute on function public.app_set_member(uuid, boolean), public.app_set_frame(text) to authenticated;

-- the founding team gets its card now
insert into public.app_members (user_id, card)
select r.user_id, case when row_number() over (order by random()) % 2 = 0 then 'silver' else 'black' end
from public.app_roles r where r.role in ('founder', 'cofounder');

notify pgrst, 'reload schema';
