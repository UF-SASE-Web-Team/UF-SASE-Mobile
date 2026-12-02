begin;
select plan(13);

create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'alice@gmail.com') as alice,
  (select id from auth.users where email = 'bob@gmail.com') as bob,
  gen_random_uuid() as gbm,
  null::uuid as quiz_id,
  null::uuid as session_id;
grant select on ids to authenticated;

insert into public.events (id, title, type, starts_at, ends_at, location_name)
select gbm, 'Library GBM', 'gbm'::public.event_type, now() - interval '10 minutes', now() + interval '1 hour', 'Reitz' from ids;
insert into public.check_ins (event_id, user_id, method) select gbm, alice, 'manual'::public.checkin_method from ids;
insert into public.profile_blocks (blocker_id, blocked_id) select bob, alice from ids;

-- Members can't touch the library.
select set_config('request.jwt.claim.sub', (select bob::text from ids), true);
set local role authenticated;
select throws_ok($$select * from public.list_library_quizzes()$$, '42501', 'Officers only', 'Members cannot list the library');
select throws_ok(
  $$select public.save_library_quiz(null, 'Mine', null, '[{"prompt":"Q","options":["a","b"],"correct_option":0}]')$$,
  '42501', 'Officers only', 'Members cannot add to the library');
reset role;

-- Officers build a library quiz.
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select throws_ok(
  $$select public.save_library_quiz(null, 'Bad', null, '[{"prompt":"Q","options":["a","b"],"correct_option":0,"points_multiplier":3}]')$$,
  'P0001', 'Question 1 has an unknown points setting', 'Points must be none, standard or double');

create temp table saved as
select public.save_library_quiz(null, 'Trivia', 'For any GBM', '[
  {"prompt":"Q1","options":["a","b","c","d"],"correct_option":1,"time_limit_seconds":20,"explanation":"Because b.","points_multiplier":2},
  {"prompt":"Q2","options":["True","False"],"correct_option":0,"points_multiplier":0}
]') as id;
reset role;
grant select on saved to authenticated;
update ids set quiz_id = (select id from saved);
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select ok(
  exists (select 1 from public.list_library_quizzes() where quiz_id = (select quiz_id from ids) and question_count = 2),
  'The quiz is listed in the library with its question count');

select is(
  public.get_library_quiz((select quiz_id from ids)) #>> '{questions,0,explanation}',
  'Because b.', 'Explanations are saved');

select is(
  public.get_library_quiz((select quiz_id from ids)) #>> '{questions,1,points_multiplier}',
  '0', 'Points settings are saved');

select lives_ok(
  $$select public.save_library_quiz((select quiz_id from ids), 'Trivia v2', '', '[
    {"prompt":"Q1","options":["a","b","c","d"],"correct_option":1,"explanation":"Because b.","points_multiplier":2},
    {"prompt":"Q2","options":["True","False"],"correct_option":0,"points_multiplier":0}
  ]')$$,
  'Library quizzes can be edited');

select is(
  public.use_library_quiz((select quiz_id from ids), (select gbm from ids)) ->> 'title',
  'Trivia v2', 'A library quiz can be loaded into a GBM');

select ok(
  (public.get_event_quiz((select gbm from ids)) ->> 'quiz_id')::uuid <> (select quiz_id from ids),
  'The GBM gets its own copy');

-- Play question 1 (double points) to check scoring and the hidden explanation.
create temp table started as select public.start_quiz_session((select gbm from ids)) as s;
reset role;
grant select on started to authenticated;
update ids set session_id = (select (s ->> 'session_id')::uuid from started);

select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;
select public.join_quiz_session((select session_id from ids));
reset role;
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
select public.advance_quiz_session((select session_id from ids), 'lobby', null);
reset role;
update public.quiz_sessions
set question_started_at = clock_timestamp() - interval '1 second',
  question_ends_at = clock_timestamp() + interval '19 seconds'
where id = (select session_id from ids);

select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;
select is(
  public.get_quiz_tick((select session_id from ids)) -> 'explanation',
  'null'::jsonb, 'The explanation stays hidden while the question is open');
select is(
  public.get_quiz_tick((select session_id from ids)) #>> '{question,points_multiplier}',
  '2', 'Players see that the question is worth double points');
select public.submit_quiz_answer((select session_id from ids), 0::smallint, 1::smallint);
reset role;

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
select is(
  public.advance_quiz_session((select session_id from ids), 'question', 0::smallint) ->> 'explanation',
  'Because b.', 'The explanation is shown with the reveal');
reset role;

select ok(
  (select points from public.quiz_answers where session_id = (select session_id from ids)) between 1000 and 2000,
  'A correct answer on a double-points question scores 1,000-2,000');

select * from finish();
rollback;
