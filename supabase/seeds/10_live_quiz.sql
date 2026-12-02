-- 10_live_quiz.sql
-- Local only: a GBM happening right now with a ready-to-host live quiz.
-- Nobody is checked in (so the points and Wrapped tests keep their numbers):
-- check in from the app with code 123456 to play.

insert into public.events (
  id, title, description, type, starts_at, ends_at, location_name, points_value, checkin_code
)
values (
  '7a11ce00-0000-4000-8000-000000000001',
  'SASE GBM (Live Quiz Demo)',
  'Local demo GBM for trying the live quiz.',
  'gbm',
  now() - interval '30 minutes',
  now() + interval '90 minutes',
  'Reitz Union Auditorium',
  1,
  '123456'
)
on conflict (id) do update set
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at,
  checkin_opens_at = null,
  checkin_closes_at = null;

insert into public.quizzes (id, event_id, title, created_by)
select
  '7a11ce00-0000-4000-8000-000000000002',
  '7a11ce00-0000-4000-8000-000000000001',
  'GBM Trivia Night',
  (select id from auth.users where email = 'olivia@gmail.com')
on conflict (event_id) do nothing;

insert into public.quiz_questions (quiz_id, position, prompt, options, correct_option, time_limit_seconds)
values
  ('7a11ce00-0000-4000-8000-000000000002', 0, 'What does SASE stand for?',
    array['Society of Asian Scientists and Engineers', 'Students for Applied Science Education',
      'Society of American Software Engineers', 'Science and Asian Student Exchange'], 0, 20),
  ('7a11ce00-0000-4000-8000-000000000002', 1, 'What city is UF in?',
    array['Tampa', 'Gainesville', 'Orlando', 'Tallahassee'], 1, 15),
  ('7a11ce00-0000-4000-8000-000000000002', 2, 'How many points is a GBM check-in worth?',
    array['1', '2', '5', '10'], 0, 15),
  ('7a11ce00-0000-4000-8000-000000000002', 3, 'True or false: you must be checked in to play.',
    array['True', 'False'], 0, 10),
  ('7a11ce00-0000-4000-8000-000000000002', 4, 'Which of these is a UF mascot?',
    array['Albert the Alligator', 'Sebastian the Ibis', 'Swoop', 'Cocky'], 0, 20)
on conflict (quiz_id, position) do nothing;

-- A reusable quiz in the library (no event), to try "Use a quiz from the library".
insert into public.quizzes (id, event_id, title, description, created_by)
select
  '7a11ce00-0000-4000-8000-000000000003',
  null,
  'SASE Basics',
  'Warm-up trivia about SASE and UF.',
  (select id from auth.users where email = 'olivia@gmail.com')
on conflict (id) do nothing;

insert into public.quiz_questions
  (quiz_id, position, prompt, options, correct_option, time_limit_seconds, explanation, points_multiplier)
values
  ('7a11ce00-0000-4000-8000-000000000003', 0, 'SASE was founded in which year?',
    array['2007', '1995', '2015', '2001'], 0, 20, 'SASE was founded in 2007.', 1),
  ('7a11ce00-0000-4000-8000-000000000003', 1, 'True or false: GBM stands for General Body Meeting.',
    array['True', 'False'], 0, 10, null, 1),
  ('7a11ce00-0000-4000-8000-000000000003', 2, 'Double points! What are UF''s colors?',
    array['Orange and blue', 'Garnet and gold', 'Green and gold', 'Red and black'], 0, 15,
    'Go Gators!', 2)
on conflict (quiz_id, position) do nothing;
