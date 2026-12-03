begin;
select plan(10);

create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'bob@gmail.com') as bob,
  null::uuid as quiz_id,
  null::uuid as session_id,
  null::text as code;
grant select on ids to authenticated;

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
create temp table q as
select public.save_library_quiz(null, 'Anytime', null,
  '[{"prompt":"Q1","options":["a","b"],"correct_option":0}]') as id;
reset role;
grant select on q to authenticated;
update ids set quiz_id = (select id from q);

-- Members can't host.
select set_config('request.jwt.claim.sub', (select bob::text from ids), true);
set local role authenticated;
select throws_ok($$select public.start_library_quiz_session((select quiz_id from ids))$$,
  '42501', 'Officers only', 'Members cannot host');
reset role;

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
create temp table started as select public.start_library_quiz_session((select quiz_id from ids)) as s;
reset role;
grant select on started to authenticated;
update ids set session_id = (select (s ->> 'session_id')::uuid from started),
  code = (select s ->> 'join_code' from started);

select ok((select code ~ '^[0-9]{6}$' from ids), 'Hosting from the library gives a 6-digit code');
select ok((select s ->> 'event_id' from started) is null, 'No GBM is needed');

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
select is(
  (public.start_library_quiz_session((select quiz_id from ids)) ->> 'session_id')::uuid,
  (select session_id from ids), 'Starting again returns the same game');
select is(public.get_quiz_host_state((select session_id from ids)) ->> 'join_code',
  (select code from ids), 'The host screen gets the code');
select is(public.get_library_quiz_live_session((select quiz_id from ids)),
  (select session_id from ids), 'A reloaded host finds the game');
reset role;

-- Bob isn't checked in to anything, but has the code.
select set_config('request.jwt.claim.sub', (select bob::text from ids), true);
set local role authenticated;
select throws_ok($$select public.join_quiz_session((select session_id from ids))$$,
  '42501', 'Enter the code on the screen to join', 'Joining by id needs the code first');
select throws_ok($$select public.join_quiz_by_code('99999' || '9')$$, 'P0001', null,
  'A wrong code is refused');
select is((public.join_quiz_by_code((select code from ids)) ->> 'participant_count')::int, 1,
  'Any member with the code can join');
select lives_ok($$select public.join_quiz_session((select session_id from ids))$$,
  'After joining by code, the game screen can rejoin by id');
reset role;

select * from finish();
rollback;
