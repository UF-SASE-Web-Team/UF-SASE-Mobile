-- 09_signup_deadlines.sql
-- Sample sign-up deadline (local development): sign-ups for the Winter Banquet
-- close two days before it starts. Events themselves come from 06_events.sql.

update public.events
set signup_closes_at = starts_at - interval '2 days'
where id = '4ca7c91a-2442-469c-a41f-064472a84dc2';
