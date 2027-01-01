-- The medals that were given are lost. The weeks of Iglu Member stay.
select cron.unschedule('medals');
drop function public.app_progress_report(text, int);
drop function admin_int.medals_close(), admin_int.month_actions(uuid, text), admin_int.medal_period(text), admin_int.medal_min();
drop table public.app_medals, admin_int.medal_periods, admin_int.progress_months;
notify pgrst, 'reload schema';
