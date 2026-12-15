begin;
select plan(19);

select has_function('public', 'get_wrapped', array[]::text[], 'get_wrapped() exists');
select has_function('public', 'get_wrapped_season', array[]::text[], 'get_wrapped_season() exists');

set local role anon;
select throws_ok(
  'select * from public.get_wrapped()',
  'permission denied for function get_wrapped',
  'Anon cannot read a recap'
);
reset role;

set local role authenticated;
select throws_ok(
  'select * from public.term_attendance(now(), null)',
  'permission denied for function term_attendance',
  'Members cannot call the internal attendance helper'
);
select throws_ok(
  'select * from public.wrapped_term()',
  'permission denied for function wrapped_term',
  'Members cannot call the internal season helper'
);
select throws_ok(
  'select * from public.form_check_ins',
  '42501',
  null,
  'Members cannot read imported form check-ins'
);
reset role;

-- Fixture: a fresh term whose Wrapped is open. Seeded terms have fixed dates, so
-- they move ten years back: otherwise one starting soon after today would open
-- the next term's Wrapped and change the results depending on the day.
update public.academic_terms set is_current = false where is_current;
update public.academic_terms
set start_date = start_date - 3650, wrapped_opens_on = null, wrapped_closes_on = null;
insert into public.academic_terms (id, name, start_date, is_current, wrapped_opens_on)
values
  ('test-term', 'Test Term', current_date - 30, true, current_date - 1),
  ('test-next', 'Next Term', current_date + 60, false, null);

create temp table ids as
select
  (select id from auth.users where email = 'alice@gmail.com') as alice,
  (select id from auth.users where email = 'bob@gmail.com') as bob,
  gen_random_uuid() as social_a,
  gen_random_uuid() as social_b,
  gen_random_uuid() as gbm,
  gen_random_uuid() as upcoming,
  gen_random_uuid() as last_term;
grant select on ids to authenticated;

insert into public.events (id, title, type, starts_at, ends_at, location_name, points_value)
select social_a, 'Social A', 'social'::public.event_type, now() - interval '5 days', now() - interval '5 days' + interval '1 hour', 'Reitz', 1 from ids
union all
select social_b, 'Social B', 'social', now() - interval '3 days', now() - interval '3 days' + interval '1 hour', 'Reitz', 1 from ids
union all
select gbm, 'GBM', 'gbm', now() - interval '2 days', now() - interval '2 days' + interval '1 hour', 'Reitz', 2 from ids
union all
select upcoming, 'Upcoming', 'career', now() + interval '2 days', now() + interval '2 days' + interval '1 hour', 'Reitz', 1 from ids
union all
select last_term, 'Last Term', 'career', now() - interval '90 days', now() - interval '90 days' + interval '1 hour', 'Reitz', 5 from ids;

-- Start from empty attendance so local imports do not affect the numbers (rolled back).
delete from public.form_check_ins;
delete from public.event_photos;
delete from public.program_members where user_id = (select alice from ids);
insert into public.program_members (program_id, user_id, display_name, academic_term)
select p.id, alice, 'Alice', 'test-term' from ids, public.programs p where p.slug in ('interns', 'sweet');
delete from public.check_ins where user_id in (select alice from ids union select bob from ids);
delete from public.profile_private where user_id = (select bob from ids);

-- Alice (UFID 12345678) checked in to Social A in the app, and to Social A
-- again plus Social B and the GBM through the form. Bob has one app check-in.
-- A form-only member (UFID 55554444) has two.
insert into public.check_ins (event_id, user_id)
select social_a, alice from ids
union all select last_term, alice from ids
union all select gbm, bob from ids;

insert into public.form_check_ins (ufid, event_id, event_label, submitted_at)
select '12345678', social_a, 'Social A', now() - interval '5 days' from ids
union all select '12345678', social_b, 'Social B', now() - interval '3 days' from ids
union all select '12345678', gbm, 'GBM', now() - interval '2 days' from ids
union all select '12345678', null, 'Unmatched event', now() - interval '1 day' from ids
union all select '55554444', social_a, 'Social A', now() - interval '5 days' from ids
union all select '55554444', gbm, 'GBM', now() - interval '2 days' from ids;

select set_config('request.jwt.claims', json_build_object('sub', alice, 'role', 'authenticated')::text, true) from ids;
set local role authenticated;

select results_eq(
  'select term_name, events_attended, events_held, points, top_type, attendance_rank, attendees from public.get_wrapped()',
  $$ select 'Test Term'::text, 3,
       (select count(*)::int from public.events
         where starts_at >= (current_date - 30)::timestamp at time zone 'America/New_York'
           and starts_at <= now()),
       4, 'social'::public.event_type, 1, 3 $$,
  'Recap merges app and form check-ins for the member''s UFID, this term only, counting each event once'
);

select is(
  (select type_counts from public.get_wrapped()),
  '[{"type": "social", "count": 2}, {"type": "gbm", "count": 1}]'::jsonb,
  'Event types are listed most attended first'
);

select is(
  (select first_event_title from public.get_wrapped()),
  'Social A',
  'The first event is the earliest one attended'
);

reset role;
insert into public.event_photos (event_id, source_path, storage_path, display_order)
select social_a, 'a/2.jpg', 'event-photos/second.webp', 1 from ids
union all select social_a, 'a/1.jpg', 'event-photos/first.webp', 0 from ids;
set local role authenticated;

select is(
  (select first_event_photo from public.get_wrapped()),
  'event-photos/first.webp',
  'The first event comes with its first gallery photo'
);

select is(
  (select jsonb_array_length(highlights) from public.get_wrapped()),
  3,
  'Highlights list the attended events'
);

select is(
  (select jsonb_array_length(programs) from public.get_wrapped()),
  2,
  'Programs the member belongs to this term are listed'
);

-- Bob has no UFID: only his own app check-in counts, never another member's form rows.
reset role;
select set_config('request.jwt.claims', json_build_object('sub', bob, 'role', 'authenticated')::text, true) from ids;
set local role authenticated;

select results_eq(
  'select events_attended, points, attendance_rank, attendees from public.get_wrapped()',
  $$ values (1, 2, 3, 3) $$,
  'A member without a UFID sees only their own app check-ins'
);

-- The season: one row while open, none otherwise.
select results_eq(
  'select term_name from public.get_wrapped_season()',
  $$ values ('Test Term'::text) $$,
  'The season names the term whose Wrapped is open'
);

reset role;
update public.academic_terms set wrapped_opens_on = current_date + 1 where id = 'test-term';
set local role authenticated;

select is_empty(
  'select * from public.get_wrapped()',
  'Before the window opens there is no Wrapped'
);
select is_empty(
  'select * from public.get_wrapped_season()',
  'Before the window opens there is no season'
);

-- Without dates, the window is 4 weeks before to 3 weeks after the next term
-- starts: early in the next term, the finished term's Wrapped still shows.
reset role;
update public.academic_terms set wrapped_opens_on = null where id = 'test-term';
update public.academic_terms set start_date = current_date - 1 where id = 'test-next';
set local role authenticated;

select results_eq(
  'select term_name from public.get_wrapped()',
  $$ values ('Test Term'::text) $$,
  'Once the next term starts, the finished term''s Wrapped still shows'
);

reset role;
update public.academic_terms set start_date = current_date - 23 where id = 'test-next';
set local role authenticated;

select is_empty(
  'select * from public.get_wrapped_season()',
  'More than 3 weeks into the next term, the season is over'
);

reset role;
update public.academic_terms set wrapped_closes_on = current_date where id = 'test-term';
set local role authenticated;

select results_eq(
  'select term_name from public.get_wrapped_season()',
  $$ values ('Test Term'::text) $$,
  'A set closing date keeps it open through that whole day'
);

select * from finish();
rollback;
