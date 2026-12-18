-- 11_serc_registrations.sql
-- SERC registrants allowed to sign up locally, plus one attendee account from
-- another school (priya@gmail.com / password123), who has no UFID.
--
-- To try sign-up locally: sam@gmail.com (UF) and taylor@gmail.com (USF) are
-- registered and paid but have no account yet. jordan@gmail.com registered but
-- hasn't paid, so is refused like any unregistered email.

insert into public.serc_registrations (email, full_name, school, registered_at, paid)
values
  ('sam@gmail.com', 'Sam Gator', 'University of Florida', now() - interval '3 days', true),
  ('taylor@gmail.com', 'Taylor Bull', 'University of South Florida', now() - interval '2 days', true),
  ('priya@gmail.com', 'Priya Panther', 'Florida International University', now() - interval '1 day', true),
  ('jordan@gmail.com', 'Jordan Knight', 'University of Central Florida', now() - interval '1 day', false)
on conflict (email) do nothing;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  recovery_sent_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, email_change, email_change_token_new,
  recovery_token
)
select
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-0000-0000-000000000011'::uuid,
  'authenticated',
  'authenticated',
  'priya@gmail.com',
  crypt('password123', gen_salt('bf')),
  current_timestamp, current_timestamp, current_timestamp,
  '{"provider":"email","providers":["email"]}',
  json_build_object('username', 'priya', 'full_name', 'Priya Panther'),
  current_timestamp, current_timestamp, '', '', '', ''
where not exists (select 1 from auth.users where email = 'priya@gmail.com');

insert into auth.identities (
  id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
)
select
  uuid_generate_v4(), id,
  format('{"sub":"%s","email":"%s"}', id::text, email)::jsonb,
  'email', id::text, current_timestamp, current_timestamp, current_timestamp
from auth.users
where email = 'priya@gmail.com'
on conflict (provider_id, provider) do nothing;
