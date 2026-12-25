-- Host a library quiz any time, without a GBM.
--
-- A GBM game is joined by members checked in to that GBM (unchanged). A game
-- hosted straight from the library has no event, so the projector shows a
-- 6-digit join code (and a QR code for it); any signed-in member who enters
-- it in the app can play.

-- 1. Schema ----------------------------------------------------------------
alter table public.quiz_sessions alter column event_id drop not null;
alter table public.quiz_sessions
  add column join_code text check (join_code ~ '^[0-9]{6}$');
alter table public.quiz_sessions
  add constraint quiz_sessions_event_or_join_code check (event_id is not null or join_code is not null);

-- A code points at one game at a time.
create unique index quiz_sessions_live_join_code
  on public.quiz_sessions (join_code) where status <> 'ended' and join_code is not null;
-- One game at a time per library quiz, so a host who reloads picks it back up.
create unique index quiz_sessions_one_live_per_library_quiz
  on public.quiz_sessions (quiz_id) where status <> 'ended' and event_id is null;

-- 2. Officers: host a library quiz now ------------------------------------------

-- Open the lobby for a library quiz, or return its game already in progress.
-- The result includes join_code for the projector.
create or replace function public.start_library_quiz_session(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quiz public.quizzes;
  v_questions jsonb;
  v_session public.quiz_sessions;
  v_code text;
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;
  select * into v_quiz from public.quizzes where id = p_quiz_id and event_id is null;
  if not found then
    raise exception 'Quiz not found';
  end if;

  -- An abandoned game shouldn't hold the quiz or its code forever.
  update public.quiz_sessions
  set status = 'ended', ended_at = now()
  where event_id is null and status <> 'ended' and created_at < now() - interval '6 hours';

  select * into v_session
  from public.quiz_sessions
  where quiz_id = p_quiz_id and event_id is null and status <> 'ended';
  if found then
    return public.quiz_public_state(v_session) || jsonb_build_object('join_code', v_session.join_code);
  end if;

  v_questions := public.quiz_as_json(p_quiz_id) -> 'questions';
  if v_questions is null or jsonb_array_length(v_questions) = 0 then
    raise exception 'Add at least one question before starting';
  end if;

  for i in 1..20 loop
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    begin
      insert into public.quiz_sessions (quiz_id, host_id, title, questions, question_count, join_code)
      values (p_quiz_id, (select auth.uid()), v_quiz.title, v_questions,
        jsonb_array_length(v_questions), v_code)
      returning * into v_session;
      exit;
    exception when unique_violation then
      -- Code in use, or another officer just started this quiz.
      select * into v_session
      from public.quiz_sessions
      where quiz_id = p_quiz_id and event_id is null and status <> 'ended';
      exit when found;
    end;
  end loop;

  if v_session.id is null then
    raise exception 'Could not open the lobby. Try again.';
  end if;
  return public.quiz_public_state(v_session) || jsonb_build_object('join_code', v_session.join_code);
end;
$$;

grant execute on function public.start_library_quiz_session(uuid) to authenticated;
revoke execute on function public.start_library_quiz_session(uuid) from public, anon;

-- The game in progress for a library quiz, if any (for a host who reloads).
create or replace function public.get_library_quiz_live_session(p_quiz_id uuid)
returns uuid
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
    select id from public.quiz_sessions
    where quiz_id = p_quiz_id and event_id is null and status <> 'ended'
      and created_at > now() - interval '6 hours'
  );
end;
$$;

grant execute on function public.get_library_quiz_live_session(uuid) to authenticated;
revoke execute on function public.get_library_quiz_live_session(uuid) from public, anon;

-- The host screen also gets the join code.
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
    'join_code', v_session.join_code,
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

-- 3. Members ---------------------------------------------------------------

-- Join a game by the code on the projector. Any signed-in member can.
create or replace function public.join_quiz_by_code(p_code text)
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

  select * into v_session
  from public.quiz_sessions
  where join_code = trim(p_code) and status <> 'ended' and created_at > now() - interval '6 hours';
  if not found then
    raise exception 'That code doesn''t match a live quiz. Check the screen and try again.';
  end if;

  insert into public.quiz_participants (session_id, user_id)
  values (v_session.id, v_uid)
  on conflict (session_id, user_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    update public.quiz_sessions
    set participant_count = participant_count + 1
    where id = v_session.id
    returning * into v_session;
  end if;

  return public.quiz_public_state(v_session) || jsonb_build_object(
    'server_now', clock_timestamp(),
    'poll_ms', public.quiz_poll_ms()
  );
end;
$$;

grant execute on function public.join_quiz_by_code(text) to authenticated;
revoke execute on function public.join_quiz_by_code(text) from public, anon;

-- Rejoining by id (e.g. reopening the game screen). GBM games still need a
-- check-in; code games need the member to have joined with the code first.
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

  if v_session.event_id is null then
    if not exists (
      select 1 from public.quiz_participants
      where session_id = p_session_id and user_id = v_uid
    ) then
      raise exception 'Enter the code on the screen to join' using errcode = '42501';
    end if;
  elsif not exists (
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

-- Only GBM games are listed for the Home card; code games are joined by code.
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
  where s.status <> 'ended' and s.event_id is not null
    and s.created_at > now() - interval '6 hours'
$$;
