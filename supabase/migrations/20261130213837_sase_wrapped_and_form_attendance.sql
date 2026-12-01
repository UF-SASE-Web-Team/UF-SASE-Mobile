-- SASE Wrapped: a member's end-of-term recap, built from every check-in.
--
-- Members check in two ways: through the app (check_ins) or through the SASE
-- Google check-in form. Form responses are imported into form_check_ins keyed
-- by UFID, so a member's recap covers both once their account has that UFID.

-- 1. Imported Google Form check-ins. Holds UFIDs, so it has no client access
--    at all: only the service role (the import script) and the definer
--    functions below can read it.
create table public.form_check_ins (
  id uuid primary key default gen_random_uuid(),
  ufid text not null,
  -- Null until the form's event answer is matched to an app event.
  event_id uuid references public.events(id) on delete set null,
  -- The form's event answer, exactly as submitted.
  event_label text not null,
  submitted_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint form_check_ins_ufid_format check (ufid ~ '^[0-9]{8}$'),
  -- One row per response, so re-running an import never duplicates.
  constraint form_check_ins_response_key unique (ufid, event_label, submitted_at)
);

comment on table public.form_check_ins is
  'Check-ins imported from the SASE Google check-in form, keyed by UFID. Service role only.';

create index form_check_ins_event_id_idx on public.form_check_ins (event_id);

alter table public.form_check_ins enable row level security;
revoke all on table public.form_check_ins from anon, authenticated;

-- 2. Everyone's attendance this term, from both sources, one row per person
--    and event. A person is their UFID when known (so a form check-in and an
--    app check-in for the same event count once), otherwise their account.
--    Internal helper: reads every check-in, so it is not callable over the API.
create or replace function public.term_attendance()
returns table (attendee text, event_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with term as (
    select starts_at, ends_at from public.current_term_window()
  ),
  term_events as (
    select e.id
    from public.events e
    cross join term
    where e.starts_at >= term.starts_at
      and (term.ends_at is null or e.starts_at < term.ends_at)
  )
  select coalesce(pp.ufid, c.user_id::text), c.event_id
  from public.check_ins c
  join term_events te on te.id = c.event_id
  left join public.profile_private pp on pp.user_id = c.user_id
  where c.user_id is not null
  union
  select f.ufid, f.event_id
  from public.form_check_ins f
  join term_events te on te.id = f.event_id
$$;

revoke execute on function public.term_attendance() from public, anon, authenticated;
