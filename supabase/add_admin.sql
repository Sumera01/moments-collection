-- 1. Create the user first: Dashboard > Authentication > Users > Add user.
-- 2. Put that email below and run this.
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com'
on conflict do nothing;
