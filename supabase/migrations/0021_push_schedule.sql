-- Calls the `push` Edge Function every minute, only while some device is listening. The key stays in the database.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('push', '* * * * *', $$
  select net.http_post(
    url := 'https://bfiwmisuavnoliumdzpt.supabase.co/functions/v1/push',
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-key', (select call_key from push_int.config)),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  )
  where exists (select 1 from public.push_subscriptions) or (select public_key is null from push_int.config)
$$);
