-- Officers can set a sign-up deadline on events and open program applications.

-- 1. Event sign-up deadline. Optional: without one, members can RSVP until
--    check-in opens, as before. After it, nobody new can RSVP, but members can
--    still cancel so the headcount stays honest.
alter table public.events add column signup_closes_at timestamptz;

alter table public.events add constraint events_signup_before_end check (
  signup_closes_at is null or signup_closes_at <= ends_at
);

comment on column public.events.signup_closes_at is
  'When new RSVPs close. Null means RSVPs stay open until check-in opens.';

-- Members can already read every events column; this keeps the column readable
-- once events move to explicit column grants (see 20261126193102).
grant select (signup_closes_at) on table public.events to anon, authenticated;

drop policy "rsvp before check-in opens" on public.event_rsvps;
create policy "rsvp before sign-ups close" on public.event_rsvps
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.events e
      where e.id = event_rsvps.event_id
        and now() < coalesce(e.checkin_opens_at, e.starts_at)
        and (e.signup_closes_at is null or now() < e.signup_closes_at))
  );

create or replace function public.toggle_event_rsvp(p_event_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_event public.events;
  v_is_rsvped boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Profile not found';
  end if;

  select * into v_event from public.events where id = p_event_id;
  if not found then
    raise exception 'Event not found';
  end if;

  if now() >= coalesce(v_event.checkin_opens_at, v_event.starts_at) then
    raise exception 'RSVP window is closed';
  end if;

  select exists (
    select 1 from public.event_rsvps
    where event_id = p_event_id and user_id = v_uid
  ) into v_is_rsvped;

  if v_is_rsvped then
    -- Cancelling stays open after the sign-up deadline.
    delete from public.event_rsvps
    where event_id = p_event_id and user_id = v_uid;
    return false;
  end if;

  if v_event.signup_closes_at is not null and now() >= v_event.signup_closes_at then
    raise exception 'Sign-ups are closed';
  end if;

  insert into public.event_rsvps (event_id, user_id)
  values (p_event_id, v_uid);
  return true;
end;
$$;

grant execute on function public.toggle_event_rsvp(uuid) to authenticated;
revoke execute on function public.toggle_event_rsvp(uuid) from public, anon;

-- 2. Program applications. Programs stay read-only for members; officers change
--    only the application link and window, through this function.
create or replace function public.set_program_application(
  p_program_id uuid,
  p_application_url text,
  p_opens_at timestamptz,
  p_closes_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(btrim(p_application_url), '');
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  if v_url is not null and v_url !~* '^https://[^[:space:]]+$' then
    raise exception 'The application link must start with https://' using errcode = '22023';
  end if;

  if v_url is null and (p_opens_at is not null or p_closes_at is not null) then
    raise exception 'Add an application link before setting dates' using errcode = '22023';
  end if;

  if p_opens_at is not null and p_closes_at is not null and p_closes_at <= p_opens_at then
    raise exception 'Applications must close after they open' using errcode = '22023';
  end if;

  update public.programs
  set application_url = v_url,
      opens_at = p_opens_at,
      closes_at = p_closes_at,
      updated_at = now()
  where id = p_program_id;

  if not found then
    raise exception 'Program not found' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.set_program_application(uuid, text, timestamptz, timestamptz) is
  'Officers set or clear a program''s application link and its open/close window.';

revoke execute on function public.set_program_application(uuid, text, timestamptz, timestamptz)
  from public, anon;
grant execute on function public.set_program_application(uuid, text, timestamptz, timestamptz)
  to authenticated;
