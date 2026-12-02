-- Live GBM quiz (Kahoot-style).
--
-- An officer hosts from the website's /live page; checked-in members answer in
-- the app. Everything a phone needs comes from security definer RPCs: every
-- quiz table is officer-select-only, so members can never read a correct
-- answer, another member's answer, or a score before the host reveals it.
--
-- Built for 300+ phones on any Supabase plan, so it uses polling rather than
-- Realtime (whose connection and message caps are plan-dependent):
--   * get_quiz_tick, the call every phone repeats, is one primary-key read of
--     the session row plus one of the participant row. Everything it returns
--     is written onto the session row when the host advances.
--   * Each question starts a few seconds after the host advances (the
--     "get ready" lead-in), longer than two poll intervals, so every phone
--     learns of it in time and all start at the same server instant.
--   * Scores and ranks are computed once per question, when the host reveals
--     it, and stored on quiz_participants, so results and leaderboards are
--     cheap index reads rather than aggregates repeated for every phone.
--   * app_settings.quiz_poll_ms sets the poll interval without an app update.

-- 1. Settings --------------------------------------------------------------
insert into public.app_settings (key, value)
values ('quiz_poll_ms', '2000')
on conflict (key) do nothing;

-- 2. Tables ----------------------------------------------------------------
create type public.quiz_session_status as enum ('lobby', 'question', 'reveal', 'leaderboard', 'ended');

-- One quiz per GBM, written ahead of time by officers.
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique references public.events (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index quizzes_created_by_idx on public.quizzes (created_by);

create trigger quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.handle_updated_at();

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position smallint not null check (position >= 0),
  prompt text not null check (char_length(trim(prompt)) between 1 and 200),
  options text[] not null check (
    cardinality(options) between 2 and 4
    and array_position(options, null) is null
  ),
  correct_option smallint not null,
  time_limit_seconds smallint not null default 20 check (time_limit_seconds between 5 and 120),
  unique (quiz_id, position),
  check (correct_option >= 0 and correct_option < cardinality(options))
);

-- A game being played. The questions are copied in when it starts, so editing
-- the quiz mid-game can't change the game in progress.
create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  quiz_id uuid references public.quizzes (id) on delete set null,
  host_id uuid references public.profiles (id) on delete set null,
  status public.quiz_session_status not null default 'lobby',
  title text not null,
  -- [{prompt, options, correct_option, time_limit_seconds}, ...] in order.
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  question_count smallint not null check (question_count between 1 and 30),
  current_position smallint check (current_position >= 0 and current_position < question_count),
  question_started_at timestamptz,
  question_ends_at timestamptz,
  -- Answers per option for the current question, written when it's revealed.
  option_counts integer[],
  participant_count integer not null default 0,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

-- At most one game in progress per event.
create unique index quiz_sessions_one_live_per_event
  on public.quiz_sessions (event_id) where status <> 'ended';
create index quiz_sessions_event_id_idx on public.quiz_sessions (event_id);
create index quiz_sessions_quiz_id_idx on public.quiz_sessions (quiz_id);
create index quiz_sessions_host_id_idx on public.quiz_sessions (host_id);

-- Scores and ranks cover revealed questions only; they're updated on reveal.
create table public.quiz_participants (
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  score integer not null default 0,
  correct_count smallint not null default 0,
  -- Sum of response times on correct answers; breaks ties (faster wins).
  correct_ms bigint not null default 0,
  member_rank integer,
  primary key (session_id, user_id)
);

create index quiz_participants_user_id_idx on public.quiz_participants (user_id);
create index quiz_participants_rank_idx on public.quiz_participants (session_id, member_rank);

-- Correctness and points are worked out on submit but only shown after reveal.
create table public.quiz_answers (
  session_id uuid not null,
  question_position smallint not null,
  user_id uuid not null,
  selected_option smallint not null check (selected_option between 0 and 3),
  answered_at timestamptz not null default now(),
  response_ms integer not null check (response_ms >= 0),
  is_correct boolean not null,
  points integer not null check (points >= 0),
  primary key (session_id, question_position, user_id),
  foreign key (session_id, user_id)
    references public.quiz_participants (session_id, user_id) on delete cascade
);

create index quiz_answers_participant_idx on public.quiz_answers (session_id, user_id);

-- 3. RLS: officers can read everything; nobody writes directly. ------------
alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.quiz_participants enable row level security;
alter table public.quiz_answers enable row level security;

create policy "officers can read quizzes"
  on public.quizzes for select to authenticated
  using ((select public.is_officer()));

create policy "officers can read quiz questions"
  on public.quiz_questions for select to authenticated
  using ((select public.is_officer()));

create policy "officers can read quiz sessions"
  on public.quiz_sessions for select to authenticated
  using ((select public.is_officer()));

create policy "officers can read quiz participants"
  on public.quiz_participants for select to authenticated
  using ((select public.is_officer()));

create policy "officers can read quiz answers"
  on public.quiz_answers for select to authenticated
  using ((select public.is_officer()));

-- 4. Internal helpers (not callable over the API) --------------------------

-- How often phones poll, in milliseconds (1000-10000).
create or replace function public.quiz_poll_ms()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select least(greatest(coalesce(
    (select nullif(trim(value), '')::integer from public.app_settings where key = 'quiz_poll_ms'),
    2000
  ), 1000), 10000)
$$;

revoke execute on function public.quiz_poll_ms() from public, anon, authenticated;

-- What everyone may see about a game. The correct answer and answer counts
-- appear only once the question is revealed.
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
          'time_limit_seconds', q -> 'time_limit_seconds'
        )
      end,
    'question_started_at', p_session.question_started_at,
    'question_ends_at', p_session.question_ends_at,
    'correct_option', case when p_session.status = 'reveal' then q -> 'correct_option' end,
    'option_counts', case when p_session.status = 'reveal' then to_jsonb(p_session.option_counts) end
  )
  from (select p_session.questions -> p_session.current_position::integer as q) cur
$$;

revoke execute on function public.quiz_public_state(public.quiz_sessions) from public, anon, authenticated;

-- 5. Officer authoring -----------------------------------------------------

-- The quiz for an event, with answers, for editing. Null when none exists.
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

  return (
    select jsonb_build_object(
      'quiz_id', z.id,
      'event_id', z.event_id,
      'title', z.title,
      'updated_at', z.updated_at,
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'prompt', q.prompt,
          'options', to_jsonb(q.options),
          'correct_option', q.correct_option,
          'time_limit_seconds', q.time_limit_seconds
        ) order by q.position)
        from public.quiz_questions q
        where q.quiz_id = z.id
      ), '[]'::jsonb)
    )
    from public.quizzes z
    where z.event_id = p_event_id
  );
end;
$$;

grant execute on function public.get_event_quiz(uuid) to authenticated;
revoke execute on function public.get_event_quiz(uuid) from public, anon;

-- Create or replace an event's quiz in one go. p_questions is
-- [{prompt, options: [text], correct_option, time_limit_seconds?}, ...].
create or replace function public.save_quiz(p_event_id uuid, p_title text, p_questions jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz_id uuid;
  v_question jsonb;
  v_number integer;
  v_options jsonb;
  v_option_count integer;
  v_correct integer;
  v_limit integer;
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
  if jsonb_typeof(p_questions) is distinct from 'array'
    or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'A quiz needs 1 to 30 questions';
  end if;

  -- Validate everything first so a bad question never half-saves the quiz.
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
    v_option_count := jsonb_array_length(v_options);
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
    if v_correct < 0 or v_correct >= v_option_count then
      raise exception 'Question % needs a correct answer', v_number;
    end if;

    v_limit := coalesce((v_question ->> 'time_limit_seconds')::integer, 20);
    if v_limit not between 5 and 120 then
      raise exception 'Question % needs a time limit between 5 and 120 seconds', v_number;
    end if;
  end loop;

  insert into public.quizzes (event_id, title, created_by)
  values (p_event_id, trim(p_title), (select auth.uid()))
  on conflict (event_id) do update set title = excluded.title
  returning id into v_quiz_id;

  delete from public.quiz_questions where quiz_id = v_quiz_id;

  insert into public.quiz_questions (quiz_id, position, prompt, options, correct_option, time_limit_seconds)
  select
    v_quiz_id,
    (q.ordinality - 1)::smallint,
    trim(q.value ->> 'prompt'),
    array(select trim(o #>> '{}') from jsonb_array_elements(q.value -> 'options') o),
    (q.value ->> 'correct_option')::smallint,
    coalesce((q.value ->> 'time_limit_seconds')::smallint, 20)
  from jsonb_array_elements(p_questions) with ordinality q;

  return v_quiz_id;
end;
$$;

grant execute on function public.save_quiz(uuid, text, jsonb) to authenticated;
revoke execute on function public.save_quiz(uuid, text, jsonb) from public, anon;

create or replace function public.delete_quiz(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  delete from public.quizzes where event_id = p_event_id;
end;
$$;

grant execute on function public.delete_quiz(uuid) to authenticated;
revoke execute on function public.delete_quiz(uuid) from public, anon;

-- 6. Officer hosting -------------------------------------------------------

-- Open the lobby for an event's quiz, or return the game already in progress
-- (so a host who reloads the page picks up where they left off).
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

  -- A game abandoned without being ended shouldn't block the event forever.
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
  select jsonb_agg(jsonb_build_object(
    'prompt', q.prompt,
    'options', to_jsonb(q.options),
    'correct_option', q.correct_option,
    'time_limit_seconds', q.time_limit_seconds
  ) order by q.position)
  into v_questions
  from public.quiz_questions q
  where q.quiz_id = v_quiz.id;

  if v_questions is null then
    raise exception 'Add at least one question before starting';
  end if;

  insert into public.quiz_sessions (event_id, quiz_id, host_id, title, questions, question_count)
  values (p_event_id, v_quiz.id, (select auth.uid()), v_quiz.title, v_questions,
    jsonb_array_length(v_questions))
  on conflict (event_id) where status <> 'ended' do nothing
  returning * into v_session;

  -- Another officer started it at the same moment; use theirs.
  if v_session.id is null then
    select * into v_session
    from public.quiz_sessions
    where event_id = p_event_id and status <> 'ended';
  end if;

  return public.quiz_public_state(v_session);
end;
$$;

grant execute on function public.start_quiz_session(uuid) to authenticated;
revoke execute on function public.start_quiz_session(uuid) from public, anon;

-- Move the game one step: lobby -> question 1 -> reveal -> leaderboard ->
-- question 2 -> ... -> reveal of the last question -> ended.
--
-- The caller passes the step it saw. If the game has already moved (a double
-- click, two host tabs, or auto-advance racing a click), nothing happens and
-- the current state is returned, so a question can never be skipped.
create or replace function public.advance_quiz_session(
  p_session_id uuid,
  p_expected_status public.quiz_session_status,
  p_expected_position smallint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
  v_next smallint;
  v_lead_in interval;
  v_option_count integer;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found then
    raise exception 'Quiz not found';
  end if;

  if v_session.status <> p_expected_status
    or v_session.current_position is distinct from p_expected_position
    or v_session.status = 'ended' then
    return public.quiz_public_state(v_session);
  end if;

  if v_session.status = 'question' then
    -- Reveal. Waits for answers still being saved (they hold a share lock on
    -- this row), then counts answers and banks this question's points.
    v_option_count := jsonb_array_length(
      v_session.questions -> v_session.current_position::integer -> 'options');

    update public.quiz_sessions s
    set status = 'reveal',
      option_counts = (
        select array_agg(
          (select count(*)::integer from public.quiz_answers a
           where a.session_id = s.id
             and a.question_position = s.current_position
             and a.selected_option = i)
          order by i)
        from generate_series(0, v_option_count - 1) i
      )
    where s.id = p_session_id
    returning * into v_session;

    update public.quiz_participants p
    set score = p.score + a.points,
      correct_count = p.correct_count + (case when a.is_correct then 1 else 0 end),
      correct_ms = p.correct_ms + (case when a.is_correct then a.response_ms else 0 end)
    from public.quiz_answers a
    where p.session_id = p_session_id
      and a.session_id = p.session_id
      and a.user_id = p.user_id
      and a.question_position = v_session.current_position;

    update public.quiz_participants p
    set member_rank = r.member_rank
    from (
      select user_id, (rank() over (order by score desc, correct_ms asc))::integer as member_rank
      from public.quiz_participants
      where session_id = p_session_id
    ) r
    where p.session_id = p_session_id and p.user_id = r.user_id;

    return public.quiz_public_state(v_session);
  end if;

  if v_session.status = 'reveal' then
    if v_session.current_position = v_session.question_count - 1 then
      update public.quiz_sessions
      set status = 'ended', ended_at = now()
      where id = p_session_id
      returning * into v_session;
    else
      update public.quiz_sessions
      set status = 'leaderboard'
      where id = p_session_id
      returning * into v_session;
    end if;
    return public.quiz_public_state(v_session);
  end if;

  -- lobby or leaderboard: start the next question after a lead-in longer than
  -- two poll intervals, so every phone has seen it before answers open.
  v_next := coalesce(v_session.current_position + 1, 0);
  v_lead_in := make_interval(secs => greatest(5000, 2 * public.quiz_poll_ms() + 1000) / 1000.0);

  update public.quiz_sessions
  set status = 'question',
    current_position = v_next,
    option_counts = null,
    question_started_at = now() + v_lead_in,
    question_ends_at = now() + v_lead_in + make_interval(
      secs => (questions -> v_next::integer ->> 'time_limit_seconds')::integer)
  where id = p_session_id
  returning * into v_session;

  return public.quiz_public_state(v_session);
end;
$$;

grant execute on function public.advance_quiz_session(uuid, public.quiz_session_status, smallint) to authenticated;
revoke execute on function public.advance_quiz_session(uuid, public.quiz_session_status, smallint) from public, anon;

create or replace function public.end_quiz_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  update public.quiz_sessions
  set status = 'ended', ended_at = coalesce(ended_at, now())
  where id = p_session_id
  returning * into v_session;

  if v_session.id is null then
    raise exception 'Quiz not found';
  end if;
  return public.quiz_public_state(v_session);
end;
$$;

grant execute on function public.end_quiz_session(uuid) to authenticated;
revoke execute on function public.end_quiz_session(uuid) from public, anon;

-- Everything the host screen shows, polled about once a second by one
-- officer: game state, how many have answered, and the top 10. The top 10 is
-- not filtered by the host's own blocks, so the projector always shows the
-- real winners. Profiles that are private still show by name, as on stage.
create or replace function public.get_quiz_host_state(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Quiz not found';
  end if;

  return public.quiz_public_state(v_session) || jsonb_build_object(
    'server_now', clock_timestamp(),
    'poll_ms', public.quiz_poll_ms(),
    'answered_count', (
      select count(*)::integer from public.quiz_answers a
      where a.session_id = p_session_id and a.question_position = v_session.current_position
    ),
    'leaderboard', coalesce((
      select jsonb_agg(row_to_json(l)::jsonb order by l.member_rank, l.full_name)
      from (
        select p.member_rank, p.user_id, pr.full_name, pr.username, p.score as points,
          p.correct_count
        from public.quiz_participants p
        join public.profiles pr on pr.id = p.user_id
        where p.session_id = p_session_id and p.member_rank is not null
        order by p.member_rank, pr.full_name
        limit 10
      ) l
    ), '[]'::jsonb)
  );
end;
$$;

grant execute on function public.get_quiz_host_state(uuid) to authenticated;
revoke execute on function public.get_quiz_host_state(uuid) from public, anon;

-- 7. Members ---------------------------------------------------------------

-- Games in progress, so the app can show "Join live quiz" on the GBM.
create or replace function public.get_live_quiz_sessions()
returns table (
  session_id uuid,
  event_id uuid,
  status public.quiz_session_status,
  title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.event_id, s.status, s.title
  from public.quiz_sessions s
  where s.status <> 'ended' and s.created_at > now() - interval '6 hours'
$$;

grant execute on function public.get_live_quiz_sessions() to authenticated;
revoke execute on function public.get_live_quiz_sessions() from public, anon;

-- Join a game. Only members checked in to the GBM can play.
create or replace function public.join_quiz_session(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.quiz_sessions;
  v_inserted integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Quiz not found';
  end if;
  if v_session.status = 'ended' then
    raise exception 'This quiz has ended';
  end if;
  if not exists (
    select 1 from public.check_ins
    where event_id = v_session.event_id and user_id = v_uid
  ) then
    raise exception 'Check in to this GBM to play' using errcode = '42501';
  end if;

  insert into public.quiz_participants (session_id, user_id)
  values (p_session_id, v_uid)
  on conflict (session_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    update public.quiz_sessions
    set participant_count = participant_count + 1
    where id = p_session_id
    returning * into v_session;
  end if;

  return public.quiz_public_state(v_session) || jsonb_build_object(
    'server_now', clock_timestamp(),
    'poll_ms', public.quiz_poll_ms()
  );
end;
$$;

grant execute on function public.join_quiz_session(uuid) to authenticated;
revoke execute on function public.join_quiz_session(uuid) from public, anon;

-- The call every phone repeats. Two primary-key reads, nothing else.
create or replace function public.get_quiz_tick(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_session public.quiz_sessions;
begin
  if not exists (
    select 1 from public.quiz_participants
    where session_id = p_session_id and user_id = (select auth.uid())
  ) and not public.is_officer() then
    raise exception 'Join the quiz first' using errcode = '42501';
  end if;

  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Quiz not found';
  end if;

  return public.quiz_public_state(v_session) || jsonb_build_object(
    'server_now', clock_timestamp(),
    'poll_ms', public.quiz_poll_ms()
  );
end;
$$;

grant execute on function public.get_quiz_tick(uuid) to authenticated;
revoke execute on function public.get_quiz_tick(uuid) from public, anon;

-- Lock in an answer. One per question; the first one counts. Never says
-- whether it was right: that waits for the reveal.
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
      then round(1000 * (1 - 0.5 * least(v_elapsed_ms / v_limit_ms, 1)))::integer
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

grant execute on function public.submit_quiz_answer(uuid, smallint, smallint) to authenticated;
revoke execute on function public.submit_quiz_answer(uuid, smallint, smallint) from public, anon;

-- The caller's own standing: what they picked for the current question, and
-- once it's revealed, whether it was right, the points, their score and rank.
create or replace function public.get_my_quiz_result(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_session public.quiz_sessions;
  v_participant public.quiz_participants;
  v_answer public.quiz_answers;
  v_revealed boolean;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id;
  if not found then
    raise exception 'Quiz not found';
  end if;

  select * into v_participant
  from public.quiz_participants
  where session_id = p_session_id and user_id = v_uid;
  if not found then
    return jsonb_build_object('joined', false);
  end if;

  select * into v_answer
  from public.quiz_answers
  where session_id = p_session_id
    and question_position = v_session.current_position
    and user_id = v_uid;

  v_revealed := v_session.status in ('reveal', 'leaderboard', 'ended');

  return jsonb_build_object(
    'joined', true,
    'position', v_session.current_position,
    'selected_option', v_answer.selected_option,
    'is_correct', case when v_revealed and v_session.current_position is not null
      then coalesce(v_answer.is_correct, false) end,
    'points', case when v_revealed and v_session.current_position is not null
      then coalesce(v_answer.points, 0) end,
    'score', v_participant.score,
    'correct_count', v_participant.correct_count,
    'member_rank', v_participant.member_rank,
    'participant_count', v_session.participant_count
  );
end;
$$;

grant execute on function public.get_my_quiz_result(uuid) to authenticated;
revoke execute on function public.get_my_quiz_result(uuid) from public, anon;

-- Top players, plus the caller's own row when they fall outside the top.
-- Same shape as get_points_leaderboard; members the caller blocked are left
-- out and ranks are not renumbered.
create or replace function public.get_quiz_leaderboard(p_session_id uuid, p_limit integer default 5)
returns table (
  member_rank integer,
  user_id uuid,
  full_name text,
  username text,
  avatar_url text,
  points integer,
  is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.quiz_participants qp
    where qp.session_id = p_session_id and qp.user_id = (select auth.uid())
  ) and not public.is_officer() then
    raise exception 'Join the quiz first' using errcode = '42501';
  end if;

  return query
  with ranked as (
    select
      p.member_rank,
      p.user_id,
      pr.full_name,
      pr.username,
      pr.avatar_url,
      p.score as points,
      p.user_id = (select auth.uid()) as is_me
    from public.quiz_participants p
    join public.profiles pr on pr.id = p.user_id
    where p.session_id = p_session_id
      and p.member_rank is not null
      and not exists (
        select 1 from public.profile_blocks b
        where b.blocker_id = (select auth.uid()) and b.blocked_id = p.user_id
      )
  ),
  leaders as (
    select * from ranked r
    order by r.member_rank, r.full_name, r.user_id
    limit least(greatest(coalesce(p_limit, 5), 1), 50)
  )
  select * from leaders
  union
  select * from ranked r where r.is_me
  order by 1, 3;
end;
$$;

grant execute on function public.get_quiz_leaderboard(uuid, integer) to authenticated;
revoke execute on function public.get_quiz_leaderboard(uuid, integer) from public, anon;
