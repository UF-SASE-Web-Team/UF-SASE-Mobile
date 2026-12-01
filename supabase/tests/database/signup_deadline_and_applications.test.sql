begin;
select plan(13);

create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'bob@gmail.com') as member,
  gen_random_uuid() as open_event,
  gen_random_uuid() as closed_event,
  (select id from public.programs where slug = 'interns') as program;
grant select on ids to authenticated;

-- One event whose sign-ups are still open, one whose deadline has passed.
-- Both are days away, so check-in hasn't opened for either.
insert into public.events (id, title, starts_at, ends_at, location_name, signup_closes_at)
select open_event, 'Open sign-ups', now() + interval '3 days', now() + interval '3 days 2 hours',
  'Reitz', now() + interval '1 day'
from ids;
insert into public.events (id, title, starts_at, ends_at, location_name, signup_closes_at)
select closed_event, 'Closed sign-ups', now() + interval '3 days', now() + interval '3 days 2 hours',
  'Reitz', now() - interval '1 hour'
from ids;
-- Bob signed up before the deadline passed.
insert into public.event_rsvps (event_id, user_id) select closed_event, member from ids;

select throws_ok(
  $$update public.events set signup_closes_at = ends_at + interval '1 minute'
    where id = (select open_event from ids)$$,
  '23514',
  null,
  'Sign-ups cannot close after the event ends'
);

-- Members ----------------------------------------------------------------
select set_config('request.jwt.claim.sub', (select member::text from ids), true);
set local role authenticated;

select is(
  (select signup_closes_at is not null from public.events where id = (select open_event from ids)),
  true,
  'Members can see the sign-up deadline'
);

select is(
  public.toggle_event_rsvp((select open_event from ids)),
  true,
  'Members can RSVP before the deadline'
);

select is(
  public.toggle_event_rsvp((select closed_event from ids)),
  false,
  'Members can still cancel after the deadline'
);

select throws_ok(
  $$select public.toggle_event_rsvp((select closed_event from ids))$$,
  'P0001',
  'Sign-ups are closed',
  'Members cannot RSVP after the deadline'
);

select throws_ok(
  $$insert into public.event_rsvps (event_id, user_id)
    values ((select closed_event from ids), auth.uid())$$,
  '42501',
  null,
  'Writing the RSVP directly is blocked after the deadline too'
);

select throws_ok(
  $$select public.set_program_application((select program from ids), 'https://forms.gle/x', null, null)$$,
  '42501',
  'Officers only',
  'Members cannot open applications'
);

reset role;

-- Officers ---------------------------------------------------------------
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select lives_ok(
  $$update public.events set signup_closes_at = starts_at - interval '1 day'
    where id = (select open_event from ids)$$,
  'Officers can set a sign-up deadline'
);

select lives_ok(
  $$select public.set_program_application(
      (select program from ids), ' https://forms.gle/apply ', now(), now() + interval '14 days')$$,
  'Officers can open applications with a window'
);

select is(
  (select application_url from public.programs where id = (select program from ids)),
  'https://forms.gle/apply',
  'The link is saved trimmed'
);

select throws_ok(
  $$select public.set_program_application(
      (select program from ids), 'https://forms.gle/apply', now(), now() - interval '1 day')$$,
  '22023',
  'Applications must close after they open',
  'Applications cannot close before they open'
);

select throws_ok(
  $$select public.set_program_application((select program from ids), 'http://insecure.example', null, null)$$,
  '22023',
  'The application link must start with https://',
  'Application links must be https'
);

select lives_ok(
  $$select public.set_program_application((select program from ids), '', null, null)$$,
  'Officers can close applications by clearing the link'
);

reset role;

select * from finish();
rollback;
