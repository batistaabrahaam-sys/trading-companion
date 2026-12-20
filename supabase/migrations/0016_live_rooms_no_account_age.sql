-- 0016: Live Rooms no longer require an account older than 24 h.
-- Same guard as 0012, without the new-account check.
create or replace function social_int.live_rooms_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    if new.title is distinct from old.title or new.description is distinct from old.description then
      new.title := btrim(new.title);
      new.flags := social_int.content_flags(new.title || ' ' || new.description);
    end if;
    return new;
  end if;
  new.host_id := uid;
  if social_int.is_minor(uid) then raise exception 'social:listener_only'; end if;
  if (select count(*) from public.social_live_rooms r where r.host_id = uid and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'social:rate_limited';
  end if;
  if new.community_id is not null then
    new.visibility := 'community';
    if not social_int.community_can(new.community_id, uid, 'manage_events') then raise exception 'social:forbidden'; end if;
  elsif new.visibility = 'community' then
    raise exception 'social:forbidden';
  end if;
  if new.scheduled_for is null then
    -- one live room per host at a time
    if exists (select 1 from public.social_live_rooms r where r.host_id = uid and r.status = 'live') then
      raise exception 'social:limit';
    end if;
    new.status := 'live';
    new.started_at := now();
  else
    if new.scheduled_for < now() then raise exception 'social:event_in_past'; end if;
    if new.scheduled_for > now() + interval '30 days' then raise exception 'social:limit'; end if;
    new.status := 'scheduled';
    new.started_at := null;
  end if;
  new.title := btrim(new.title);
  new.ended_at := null;
  new.participants_count := 0;
  new.hidden := false;
  new.created_at := now();
  new.flags := social_int.content_flags(new.title || ' ' || new.description);
  return new;
end $$;
