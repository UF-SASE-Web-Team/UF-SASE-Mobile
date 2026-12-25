begin;
select plan(35);

select is(
  array[
    public.quiz_answer_points(0, 20000),
    public.quiz_answer_points(4000, 20000),
    public.quiz_answer_points(12000, 20000),
    public.quiz_answer_points(20000, 20000),
    public.quiz_answer_points(60000, 20000)
  ],
  array[1000, 1000, 850, 700, 700],
  'A correct answer scores 1,000 for the first fifth of the time, easing to 700 at the buzzer'
);

create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'alice@gmail.com') as alice,
  (select id from auth.users where email = 'bob@gmail.com') as bob,
  gen_random_uuid() as gbm,
  gen_random_uuid() as career,
  null::uuid as session_id;
grant select on ids to authenticated;

insert into public.events (id, title, type, starts_at, ends_at, location_name)
select gbm, 'Quiz GBM', 'gbm'::public.event_type, now() - interval '10 minutes', now() + interval '1 hour', 'Reitz' from ids
union all
select career, 'Career Night', 'career'::public.event_type, now() - interval '10 minutes', now() + interval '1 hour', 'Reitz' from ids;

insert into public.check_ins (event_id, user_id, method)
select gbm, alice, 'manual'::public.checkin_method from ids
union all
select gbm, officer, 'manual'::public.checkin_method from ids;

-- Alice has blocked Olivia, so Olivia is hidden from Alice's leaderboard.
insert into public.profile_blocks (blocker_id, blocked_id) select alice, officer from ids;

-- Officer: authoring and starting ------------------------------------------
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select throws_ok(
  $$select public.save_quiz((select career from ids), 'Trivia',
    '[{"prompt":"Q","options":["a","b"],"correct_option":0}]')$$,
  'P0001',
  'Live quizzes are only for GBMs',
  'Quizzes can only be attached to GBMs'
);

select throws_ok(
  $$select public.save_quiz((select gbm from ids), 'Trivia',
    '[{"prompt":"Q1","options":["a","b"],"correct_option":0},
      {"prompt":"Q2","options":["only one"],"correct_option":0}]')$$,
  'P0001',
  'Question 2 needs 2 to 4 answers',
  'A question with one answer is rejected with a clear message'
);

select lives_ok(
  $$select public.save_quiz((select gbm from ids), 'Trivia', '[
    {"prompt":"Q1","options":["a","b","c","d"],"correct_option":1,"time_limit_seconds":20},
    {"prompt":"Q2","options":["a","b"],"correct_option":0,"time_limit_seconds":10},
    {"prompt":"Q3","options":["a","b","c"],"correct_option":2}
  ]')$$,
  'Officers can save a quiz for a GBM'
);

select is(
  jsonb_array_length(public.get_event_quiz((select gbm from ids)) -> 'questions'),
  3,
  'The saved quiz comes back with its questions for editing'
);

select is(
  public.start_quiz_session((select gbm from ids)) ->> 'status',
  'lobby',
  'Starting a quiz opens the lobby'
);

reset role;
update ids set session_id = (select id from public.quiz_sessions where event_id = ids.gbm);
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select is(
  (public.start_quiz_session((select gbm from ids)) ->> 'session_id')::uuid,
  (select session_id from ids),
  'Starting again returns the game already in progress'
);

reset role;

-- Members: privacy and joining ------------------------------------------------
select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;

select is((select count(*)::int from public.quiz_questions), 0, 'Members cannot read quiz questions');
select is((select count(*)::int from public.quiz_sessions), 0, 'Members cannot read quiz sessions');

select throws_ok(
  $$select public.save_quiz((select gbm from ids), 'Mine', '[]')$$,
  '42501',
  'Officers only',
  'Members cannot write quizzes'
);

select throws_ok(
  $$select public.advance_quiz_session((select session_id from ids), 'lobby', null)$$,
  '42501',
  'Officers only',
  'Members cannot run the game'
);

reset role;
select set_config('request.jwt.claim.sub', (select bob::text from ids), true);
set local role authenticated;

select throws_ok(
  $$select public.join_quiz_session((select session_id from ids))$$,
  '42501',
  'Check in to this GBM to play',
  'Members who are not checked in cannot join'
);

select throws_ok(
  $$select public.get_quiz_tick((select session_id from ids))$$,
  '42501',
  'Join the quiz first',
  'Members who have not joined cannot follow the game'
);

reset role;
select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;

select is(
  (public.join_quiz_session((select session_id from ids)) ->> 'participant_count')::int,
  1,
  'Checked-in members can join'
);

select is(
  (public.join_quiz_session((select session_id from ids)) ->> 'participant_count')::int,
  1,
  'Joining twice does not count twice'
);

select throws_ok(
  $$select public.submit_quiz_answer((select session_id from ids), 0::smallint, 0::smallint)$$,
  'P0001',
  'This question is closed',
  'Nobody can answer from the lobby'
);

reset role;

-- Officer: first question ----------------------------------------------------
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select public.join_quiz_session((select session_id from ids));

select is(
  public.advance_quiz_session((select session_id from ids), 'lobby', null) ->> 'position',
  '0',
  'Advancing from the lobby opens the first question'
);

select is(
  public.advance_quiz_session((select session_id from ids), 'lobby', null) ->> 'position',
  '0',
  'A stale advance (double click) does not skip a question'
);

reset role;
-- Skip the get-ready lead-in so answers are open now.
update public.quiz_sessions
set question_started_at = clock_timestamp() - interval '2 seconds',
  question_ends_at = clock_timestamp() + interval '18 seconds'
where id = (select session_id from ids);

select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;

select ok(
  public.get_quiz_tick((select session_id from ids)) -> 'correct_option' = 'null'::jsonb,
  'The correct answer is hidden while the question is open'
);

select is(
  public.submit_quiz_answer((select session_id from ids), 0::smallint, 1::smallint),
  '{"accepted": true, "selected_option": 1}'::jsonb,
  'Players can lock in an answer'
);

select is(
  public.submit_quiz_answer((select session_id from ids), 0::smallint, 0::smallint),
  '{"accepted": false, "selected_option": 1}'::jsonb,
  'Only the first answer counts'
);

select throws_ok(
  $$select public.submit_quiz_answer((select session_id from ids), 1::smallint, 0::smallint)$$,
  'P0001',
  'This question is closed',
  'Players cannot answer a question that is not open'
);

select ok(
  (public.get_my_quiz_result((select session_id from ids)) -> 'is_correct') = 'null'::jsonb
    and (public.get_my_quiz_result((select session_id from ids)) ->> 'score')::int = 0,
  'Results and score stay hidden until the reveal'
);

reset role;
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select public.submit_quiz_answer((select session_id from ids), 0::smallint, 0::smallint);

select is(
  (public.get_quiz_host_state((select session_id from ids)) ->> 'answered_count')::int,
  2,
  'The host sees how many have answered'
);

select is(
  public.advance_quiz_session((select session_id from ids), 'question', 0::smallint) -> 'option_counts',
  '[1, 1, 0, 0]'::jsonb,
  'The reveal shows how many picked each answer'
);

reset role;
select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;

select is(
  public.get_quiz_tick((select session_id from ids)) -> 'correct_option',
  '1'::jsonb,
  'Players see the correct answer after the reveal'
);

select ok(
  (public.get_my_quiz_result((select session_id from ids)) ->> 'is_correct')::boolean
    and (public.get_my_quiz_result((select session_id from ids)) ->> 'points')::int between 700 and 1000
    and (public.get_my_quiz_result((select session_id from ids)) ->> 'member_rank')::int = 1,
  'A fast correct answer scores 700-1000 points and leads'
);

select throws_ok(
  $$select public.submit_quiz_answer((select session_id from ids), 0::smallint, 1::smallint)$$,
  'P0001',
  'This question is closed',
  'Nobody can answer after the reveal'
);

select is(
  (select count(*)::int from public.get_quiz_leaderboard((select session_id from ids), 5)),
  1,
  'Members the player blocked are left off their leaderboard'
);

reset role;
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select ok(
  (public.get_my_quiz_result((select session_id from ids)) ->> 'points')::int = 0
    and not (public.get_my_quiz_result((select session_id from ids)) ->> 'is_correct')::boolean,
  'A wrong answer scores nothing'
);

select is(
  jsonb_array_length(public.get_quiz_host_state((select session_id from ids)) -> 'leaderboard'),
  2,
  'The projector leaderboard is not filtered by the host''s blocks'
);

-- Second question, answered too late.
select public.advance_quiz_session((select session_id from ids), 'reveal', 0::smallint);
select public.advance_quiz_session((select session_id from ids), 'leaderboard', 0::smallint);

reset role;
update public.quiz_sessions
set question_started_at = clock_timestamp() - interval '30 seconds',
  question_ends_at = clock_timestamp() - interval '5 seconds'
where id = (select session_id from ids);

select set_config('request.jwt.claim.sub', (select alice::text from ids), true);
set local role authenticated;

select throws_ok(
  $$select public.submit_quiz_answer((select session_id from ids), 1::smallint, 0::smallint)$$,
  'P0001',
  'Time''s up',
  'Late answers are rejected'
);

reset role;
select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;

select is(
  public.end_quiz_session((select session_id from ids)) ->> 'status',
  'ended',
  'Officers can end the game early'
);

select is(
  (select count(*)::int from public.get_live_quiz_sessions() where session_id = (select session_id from ids)),
  0,
  'Ended games are no longer listed as live'
);

reset role;

select ok(
  not has_function_privilege('authenticated', 'public.quiz_public_state(public.quiz_sessions)', 'execute'),
  'Internal quiz helpers are not callable over the API'
);

select * from finish();
rollback;
