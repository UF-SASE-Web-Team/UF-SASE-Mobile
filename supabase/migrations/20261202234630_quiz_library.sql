-- Quiz library: officers build reusable quizzes on the website (/live/quizzes)
-- whenever they like, then load one into a GBM to host it.
--
-- - A library quiz is a row in quizzes with no event. A GBM's own quiz keeps
--   its event_id; "Use this quiz" copies a library quiz into the GBM, so later
--   edits to either don't affect the other.
-- - Questions gain an optional explanation (shown after the reveal) and a
--   points setting: 0 (no points), 1 (standard) or 2 (double points).

-- 1. Schema ----------------------------------------------------------------
alter table public.quizzes alter column event_id drop not null;
alter table public.quizzes
  add column description text check (description is null or char_length(description) <= 300);

create index quizzes_library_idx on public.quizzes (updated_at desc) where event_id is null;

alter table public.quiz_questions
  add column explanation text check (explanation is null or char_length(explanation) between 1 and 300),
  add column points_multiplier smallint not null default 1 check (points_multiplier in (0, 1, 2));

-- 2. Shared helpers (internal) ------------------------------------------------

-- Validate p_questions and replace the quiz's questions with them.
-- [{prompt, options, correct_option, time_limit_seconds?, explanation?, points_multiplier?}]
create or replace function public.quiz_replace_questions(p_quiz_id uuid, p_questions jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_question jsonb;
  v_number integer;
  v_options jsonb;
  v_correct integer;
  v_limit integer;
  v_points integer;
  v_explanation text;
begin
  if jsonb_typeof(p_questions) is distinct from 'array'
    or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'A quiz needs 1 to 30 questions';
  end if;

  for v_question, v_number in
    select value, ordinality from jsonb_array_elements(p_questions) with ordinality
  loop
    if char_length(trim(coalesce(v_question ->> 'prompt', ''))) not between 1 and 200 then
      raise exception 'Question % needs a question (up to 200 characters)', v_number;
    end if;

    v_options := v_question -> 'options';
    if jsonb_typeof(v_options) is distinct from 'array'
      or jsonb_array_length(v_options) not between 2 and 4 then
      raise exception 'Question % needs 2 to 4 answers', v_number;
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_options) o
      where jsonb_typeof(o) <> 'string' or char_length(trim(o #>> '{}')) not between 1 and 75
    ) then
      raise exception 'Question % has an empty or too long answer (up to 75 characters)', v_number;
    end if;

    if jsonb_typeof(v_question -> 'correct_option') is distinct from 'number' then
      raise exception 'Question % needs a correct answer', v_number;
    end if;
    v_correct := (v_question ->> 'correct_option')::integer;
    if v_correct < 0 or v_correct >= jsonb_array_length(v_options) then
      raise exception 'Question % needs a correct answer', v_number;
    end if;

    v_limit := coalesce((v_question ->> 'time_limit_seconds')::integer, 20);
    if v_limit not between 5 and 120 then
      raise exception 'Question % needs a time limit between 5 and 120 seconds', v_number;
    end if;

    v_points := coalesce((v_question ->> 'points_multiplier')::integer, 1);
    if v_points not in (0, 1, 2) then
      raise exception 'Question % has an unknown points setting', v_number;
    end if;

    v_explanation := nullif(trim(coalesce(v_question ->> 'explanation', '')), '');
    if char_length(v_explanation) > 300 then
      raise exception 'Question % has a too long explanation (up to 300 characters)', v_number;
    end if;
  end loop;

  delete from public.quiz_questions where quiz_id = p_quiz_id;

  insert into public.quiz_questions
    (quiz_id, position, prompt, options, correct_option, time_limit_seconds, explanation, points_multiplier)
  select
    p_quiz_id,
    (q.ordinality - 1)::smallint,
    trim(q.value ->> 'prompt'),
    array(select trim(o #>> '{}') from jsonb_array_elements(q.value -> 'options') o),
    (q.value ->> 'correct_option')::smallint,
    coalesce((q.value ->> 'time_limit_seconds')::smallint, 20),
    nullif(trim(coalesce(q.value ->> 'explanation', '')), ''),
    coalesce((q.value ->> 'points_multiplier')::smallint, 1)
  from jsonb_array_elements(p_questions) with ordinality q;

  update public.quizzes set updated_at = now() where id = p_quiz_id;
end;
$$;

revoke execute on function public.quiz_replace_questions(uuid, jsonb) from public, anon, authenticated;

-- A quiz as the editors see it, with answers.
create or replace function public.quiz_as_json(p_quiz_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'quiz_id', z.id,
    'event_id', z.event_id,
    'title', z.title,
    'description', z.description,
    'updated_at', z.updated_at,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'prompt', q.prompt,
        'options', to_jsonb(q.options),
        'correct_option', q.correct_option,
        'time_limit_seconds', q.time_limit_seconds,
        'explanation', q.explanation,
        'points_multiplier', q.points_multiplier
      ) order by q.position)
      from public.quiz_questions q
      where q.quiz_id = z.id
    ), '[]'::jsonb)
  )
  from public.quizzes z
  where z.id = p_quiz_id
$$;

revoke execute on function public.quiz_as_json(uuid) from public, anon, authenticated;

-- 3. GBM quizzes, now carrying the new fields ---------------------------------
create or replace function public.get_event_quiz(p_event_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  return public.quiz_as_json((select id from public.quizzes where event_id = p_event_id));
end;
$$;

create or replace function public.save_quiz(p_event_id uuid, p_title text, p_questions jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz_id uuid;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.events where id = p_event_id) then
    raise exception 'Event not found';
  end if;
  if not exists (select 1 from public.events where id = p_event_id and type = 'gbm') then
    raise exception 'Live quizzes are only for GBMs';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 80 then
    raise exception 'Give the quiz a title (up to 80 characters)';
  end if;

  insert into public.quizzes (event_id, title, created_by)
  values (p_event_id, trim(p_title), (select auth.uid()))
  on conflict (event_id) do update set title = excluded.title
  returning id into v_quiz_id;

  perform public.quiz_replace_questions(v_quiz_id, p_questions);
  return v_quiz_id;
end;
$$;

-- 4. Library ------------------------------------------------------------------
create or replace function public.list_library_quizzes()
returns table (
  quiz_id uuid,
  title text,
  description text,
  question_count integer,
  updated_at timestamptz,
  created_by_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  return query
  select z.id, z.title, z.description,
    (select count(*)::integer from public.quiz_questions q where q.quiz_id = z.id),
    z.updated_at, p.full_name
  from public.quizzes z
  left join public.profiles p on p.id = z.created_by
  where z.event_id is null
  order by z.updated_at desc;
end;
$$;

grant execute on function public.list_library_quizzes() to authenticated;
revoke execute on function public.list_library_quizzes() from public, anon;

create or replace function public.get_library_quiz(p_quiz_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  return public.quiz_as_json(
    (select id from public.quizzes where id = p_quiz_id and event_id is null));
end;
$$;

grant execute on function public.get_library_quiz(uuid) to authenticated;
revoke execute on function public.get_library_quiz(uuid) from public, anon;

-- Create (p_quiz_id null) or update a library quiz. Returns its id.
create or replace function public.save_library_quiz(
  p_quiz_id uuid,
  p_title text,
  p_description text,
  p_questions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz_id uuid;
  v_description text := nullif(trim(coalesce(p_description, '')), '');
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 80 then
    raise exception 'Give the quiz a title (up to 80 characters)';
  end if;
  if char_length(v_description) > 300 then
    raise exception 'Keep the description under 300 characters';
  end if;

  if p_quiz_id is null then
    insert into public.quizzes (title, description, created_by)
    values (trim(p_title), v_description, (select auth.uid()))
    returning id into v_quiz_id;
  else
    update public.quizzes
    set title = trim(p_title), description = v_description
    where id = p_quiz_id and event_id is null
    returning id into v_quiz_id;
    if v_quiz_id is null then
      raise exception 'Quiz not found';
    end if;
  end if;

  perform public.quiz_replace_questions(v_quiz_id, p_questions);
  return v_quiz_id;
end;
$$;

grant execute on function public.save_library_quiz(uuid, text, text, jsonb) to authenticated;
revoke execute on function public.save_library_quiz(uuid, text, text, jsonb) from public, anon;

create or replace function public.delete_library_quiz(p_quiz_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  delete from public.quizzes where id = p_quiz_id and event_id is null;
end;
$$;

grant execute on function public.delete_library_quiz(uuid) to authenticated;
revoke execute on function public.delete_library_quiz(uuid) from public, anon;

-- Copy a library quiz into a GBM, replacing the GBM's quiz. Returns the GBM's quiz.
create or replace function public.use_library_quiz(p_quiz_id uuid, p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source jsonb;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  v_source := public.quiz_as_json(
    (select id from public.quizzes where id = p_quiz_id and event_id is null));
  if v_source is null then
    raise exception 'Quiz not found';
  end if;
  perform public.save_quiz(p_event_id, v_source ->> 'title', v_source -> 'questions');
  return public.quiz_as_json((select id from public.quizzes where event_id = p_event_id));
end;
$$;

grant execute on function public.use_library_quiz(uuid, uuid) to authenticated;
revoke execute on function public.use_library_quiz(uuid, uuid) from public, anon;

-- 5. Playing: carry points and explanations into the game ---------------------

-- Explanations appear only once revealed; the points setting shows up front
-- ("Double points!").
create or replace function public.quiz_public_state(p_session public.quiz_sessions)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'session_id', p_session.id,
    'event_id', p_session.event_id,
    'title', p_session.title,
    'status', p_session.status,
    'question_count', p_session.question_count,
    'participant_count', p_session.participant_count,
    'position', p_session.current_position,
    'question',
      case when p_session.status in ('question', 'reveal') then
        jsonb_build_object(
          'prompt', q -> 'prompt',
          'options', q -> 'options',
          'time_limit_seconds', q -> 'time_limit_seconds',
          'points_multiplier', coalesce(q -> 'points_multiplier', '1'::jsonb)
        )
      end,
    'question_started_at', p_session.question_started_at,
    'question_ends_at', p_session.question_ends_at,
    'correct_option', case when p_session.status = 'reveal' then q -> 'correct_option' end,
    'explanation', case when p_session.status = 'reveal' then q -> 'explanation' end,
    'option_counts', case when p_session.status = 'reveal' then to_jsonb(p_session.option_counts) end
  )
  from (select p_session.questions -> p_session.current_position::integer as q) cur
$$;

revoke execute on function public.quiz_public_state(public.quiz_sessions) from public, anon, authenticated;

create or replace function public.start_quiz_session(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes;
  v_questions jsonb;
  v_session public.quiz_sessions;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.events where id = p_event_id and type = 'gbm') then
    raise exception 'Live quizzes are only for GBMs';
  end if;

  update public.quiz_sessions
  set status = 'ended', ended_at = now()
  where event_id = p_event_id and status <> 'ended' and created_at < now() - interval '6 hours';

  select * into v_session
  from public.quiz_sessions
  where event_id = p_event_id and status <> 'ended';
  if found then
    return public.quiz_public_state(v_session);
  end if;

  select * into v_quiz from public.quizzes where event_id = p_event_id;
  v_questions := public.quiz_as_json(v_quiz.id) -> 'questions';
  if v_questions is null or jsonb_array_length(v_questions) = 0 then
    raise exception 'Add at least one question before starting';
  end if;

  insert into public.quiz_sessions (event_id, quiz_id, host_id, title, questions, question_count)
  values (p_event_id, v_quiz.id, (select auth.uid()), v_quiz.title, v_questions,
    jsonb_array_length(v_questions))
  on conflict (event_id) where status <> 'ended' do nothing
  returning * into v_session;

  if v_session.id is null then
    select * into v_session
    from public.quiz_sessions
    where event_id = p_event_id and status <> 'ended';
  end if;

  return public.quiz_public_state(v_session);
end;
$$;

create or replace function public.submit_quiz_answer(
  p_session_id uuid,
  p_position smallint,
  p_option smallint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := clock_timestamp();
  v_session public.quiz_sessions;
  v_question jsonb;
  v_limit_ms numeric;
  v_elapsed_ms integer;
  v_correct boolean;
  v_multiplier integer;
  v_existing smallint;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id for share;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if v_session.status <> 'question' or v_session.current_position is distinct from p_position then
    raise exception 'This question is closed';
  end if;
  if v_now < v_session.question_started_at - interval '250 milliseconds' then
    raise exception 'This question hasn''t started yet';
  end if;
  if v_now > v_session.question_ends_at + interval '1 second' then
    raise exception 'Time''s up';
  end if;
  if not exists (
    select 1 from public.quiz_participants
    where session_id = p_session_id and user_id = v_uid
  ) then
    raise exception 'Join the quiz first' using errcode = '42501';
  end if;

  v_question := v_session.questions -> p_position::integer;
  if p_option is null or p_option < 0 or p_option >= jsonb_array_length(v_question -> 'options') then
    raise exception 'Pick one of the answers';
  end if;

  v_limit_ms := (v_question ->> 'time_limit_seconds')::numeric * 1000;
  v_elapsed_ms := greatest(0, floor(extract(epoch from (v_now - v_session.question_started_at)) * 1000))::integer;
  v_correct := p_option = (v_question ->> 'correct_option')::smallint;
  v_multiplier := coalesce((v_question ->> 'points_multiplier')::integer, 1);

  insert into public.quiz_answers
    (session_id, question_position, user_id, selected_option, answered_at, response_ms, is_correct, points)
  values (
    p_session_id, p_position, v_uid, p_option, v_now, v_elapsed_ms, v_correct,
    case when v_correct
      then v_multiplier * round(1000 * (1 - 0.5 * least(v_elapsed_ms / v_limit_ms, 1)))::integer
      else 0
    end
  )
  on conflict (session_id, question_position, user_id) do nothing;

  if found then
    return jsonb_build_object('accepted', true, 'selected_option', p_option);
  end if;

  select selected_option into v_existing
  from public.quiz_answers
  where session_id = p_session_id and question_position = p_position and user_id = v_uid;
  return jsonb_build_object('accepted', false, 'selected_option', v_existing);
end;
$$;
