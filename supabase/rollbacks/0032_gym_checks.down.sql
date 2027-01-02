drop function public.app_gym_check_take();
drop table admin_int.gym_checks;
notify pgrst, 'reload schema';
