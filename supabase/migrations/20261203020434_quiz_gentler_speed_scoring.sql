-- Speed mattered too much: a correct answer at the buzzer scored half of an
-- instant one, so reading the question carefully was punished. Now a correct
-- answer scores the full 1,000 for the first fifth of the time, then eases
-- down to 700 at the buzzer. Wrong answers still score 0.

create or replace function public.quiz_answer_points(p_elapsed_ms numeric, p_limit_ms numeric)
returns integer
language sql
immutable
set search_path = ''
as $$
  select round(1000 - 300 * least(1, greatest(0,
    (p_elapsed_ms / greatest(p_limit_ms, 1) - 0.2) / 0.8
  )))::integer;
$$;

revoke execute on function public.quiz_answer_points(numeric, numeric) from public, anon, authenticated;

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
  v_existing smallint;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  -- Share lock: many answers can save at once, but the reveal (which takes
  -- an update lock) waits for them, and anything after it sees 'reveal'.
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

  insert into public.quiz_answers
    (session_id, question_position, user_id, selected_option, answered_at, response_ms, is_correct, points)
  values (
    p_session_id, p_position, v_uid, p_option, v_now, v_elapsed_ms, v_correct,
    case when v_correct
      then public.quiz_answer_points(v_elapsed_ms, v_limit_ms)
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
