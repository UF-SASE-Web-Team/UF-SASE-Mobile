-- SASE Wrapped has a season: each term's recap opens near the end of the term
-- and stays up into the next one, so in January members still see the fall
-- they just finished rather than an empty spring.
--
-- A term's window, in America/New_York dates (both inclusive):
--   opens  wrapped_opens_on,  or 4 weeks before the next term starts
--   closes wrapped_closes_on, or 3 weeks after the next term starts
-- A term with no later term and no dates set has no window yet. Outside every
-- window there is no Wrapped and the Home card is hidden.

alter table public.academic_terms
  add column wrapped_opens_on date,
  add column wrapped_closes_on date,
  add constraint academic_terms_wrapped_window check (
    wrapped_opens_on is null or wrapped_closes_on is null or wrapped_opens_on <= wrapped_closes_on
  );

comment on column public.academic_terms.wrapped_opens_on is
  'First day this term''s SASE Wrapped is shown. Null: 4 weeks before the next term starts.';
comment on column public.academic_terms.wrapped_closes_on is
  'Last day this term''s SASE Wrapped is shown. Null: 3 weeks after the next term starts.';

-- Fall 2026 is the first Wrapped: open it from launch.
update public.academic_terms
set wrapped_opens_on = '2026-11-30'
where id = 'fall-2026' and wrapped_opens_on is null;

-- The term whose Wrapped is showing now, if any. When windows overlap, the
-- later term wins.
create or replace function public.wrapped_term()
returns table (
  term_id text,
  term_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  opens_at timestamptz,
  closes_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with terms as (
    select
      t.id,
      t.name,
      t.start_date,
      (
        select min(n.start_date)
        from public.academic_terms n
        where n.start_date > t.start_date
      ) as next_start,
      t.wrapped_opens_on,
      t.wrapped_closes_on
    from public.academic_terms t
  ),
  windows as (
    select
      id,
      name,
      start_date,
      start_date::timestamp at time zone 'America/New_York' as starts_at,
      next_start::timestamp at time zone 'America/New_York' as ends_at,
      coalesce(wrapped_opens_on, next_start - 28)::timestamp at time zone 'America/New_York'
        as opens_at,
      -- The day after the last day, so the whole last day counts.
      (coalesce(wrapped_closes_on, next_start + 21) + 1)::timestamp at time zone 'America/New_York'
        as closes_at
    from terms
  )
  select w.id, w.name, w.starts_at, w.ends_at, w.opens_at, w.closes_at
  from windows w
  where w.opens_at <= now() and now() < w.closes_at
  order by w.start_date desc
  limit 1
$$;

comment on function public.wrapped_term() is
  'The term whose SASE Wrapped is open now (see academic_terms.wrapped_opens_on), or no row.';

revoke execute on function public.wrapped_term() from public, anon, authenticated;

-- Whether Wrapped is open, for the Home card. One row while it is, none otherwise.
create or replace function public.get_wrapped_season()
returns table (term_name text, closes_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select w.term_name, w.closes_at from public.wrapped_term() w
$$;

comment on function public.get_wrapped_season() is
  'The term whose SASE Wrapped is open now and when it closes; no row outside the season.';

revoke execute on function public.get_wrapped_season() from public, anon;
grant execute on function public.get_wrapped_season() to authenticated;

-- Attendance for any term (the Wrapped term is often not the current one).
drop function public.term_attendance();

create function public.term_attendance(p_starts_at timestamptz, p_ends_at timestamptz)
returns table (attendee text, event_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with term_events as (
    select e.id
    from public.events e
    where e.starts_at >= p_starts_at
      and (p_ends_at is null or e.starts_at < p_ends_at)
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

comment on function public.term_attendance(timestamptz, timestamptz) is
  'Internal: who attended which events in a term, app and form check-ins merged by UFID.';

revoke execute on function public.term_attendance(timestamptz, timestamptz)
  from public, anon, authenticated;

-- The recap now covers the Wrapped term, and returns no row outside the season.
create or replace function public.get_wrapped()
returns table (
  term_name text,
  events_attended integer,
  events_held integer,
  points integer,
  top_type public.event_type,
  -- [{ "type": "social", "count": 3 }, ...] most attended first
  type_counts jsonb,
  first_event_title text,
  first_event_at timestamptz,
  -- A gallery photo from that first event (a public-assets path), if any.
  first_event_photo text,
  -- Up to five attended events, biggest first: [{ "title", "type", "starts_at" }]
  highlights jsonb,
  -- Rank by events attended among everyone who checked in this term.
  attendance_rank integer,
  attendees integer,
  -- Names of the programs the member belongs to this term, e.g. ["Interns", "SWEET"].
  programs jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select coalesce(
      (select pp.ufid from public.profile_private pp where pp.user_id = (select auth.uid())),
      (select auth.uid())::text
    ) as attendee
  ),
  term as (
    select term_id, term_name, starts_at, ends_at from public.wrapped_term()
  ),
  attendance as (
    select a.*
    from term t
    cross join lateral public.term_attendance(t.starts_at, t.ends_at) a
  ),
  mine as (
    select e.id, e.title, e.type, e.starts_at, e.points_value
    from attendance a
    join me on me.attendee = a.attendee
    join public.events e on e.id = a.event_id
  ),
  by_type as (
    select m.type, count(*)::integer as n, max(m.starts_at) as latest
    from mine m
    group by m.type
  ),
  ranked as (
    select a.attendee, (rank() over (order by count(*) desc))::integer as attendee_rank
    from attendance a
    group by a.attendee
  )
  select
    t.term_name,
    (select count(*) from mine)::integer,
    (
      select count(*)
      from public.events e
      where e.starts_at >= t.starts_at
        and (t.ends_at is null or e.starts_at < t.ends_at)
        and e.starts_at <= now()
    )::integer,
    coalesce((select sum(m.points_value) from mine m), 0)::integer,
    (select b.type from by_type b order by b.n desc, b.latest desc limit 1),
    coalesce(
      (
        select jsonb_agg(jsonb_build_object('type', b.type, 'count', b.n) order by b.n desc, b.latest desc)
        from by_type b
      ),
      '[]'::jsonb
    ),
    (select m.title from mine m order by m.starts_at limit 1),
    (select min(m.starts_at) from mine m),
    (
      select p.storage_path
      from public.event_photos p
      where p.event_id = (select m.id from mine m order by m.starts_at limit 1)
      order by p.display_order
      limit 1
    ),
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object('title', h.title, 'type', h.type, 'starts_at', h.starts_at)
          order by h.points_value desc, h.starts_at desc
        )
        from (
          select * from mine m order by m.points_value desc, m.starts_at desc limit 5
        ) h
      ),
      '[]'::jsonb
    ),
    (select r.attendee_rank from ranked r join me on me.attendee = r.attendee),
    (select count(*) from ranked)::integer,
    coalesce(
      (
        select jsonb_agg(distinct_programs.name order by distinct_programs.display_order, distinct_programs.name)
        from (
          select distinct p.name, p.display_order
          from public.program_members m
          join public.programs p on p.id = m.program_id
          where m.user_id = (select auth.uid())
            and m.academic_term = t.term_id
        ) distinct_programs
      ),
      '[]'::jsonb
    )
  from term t
$$;

comment on function public.get_wrapped() is
  'The signed-in member''s SASE Wrapped for the term in season (app and Google Form check-ins); no row outside the season.';

revoke execute on function public.get_wrapped() from public, anon;
grant execute on function public.get_wrapped() to authenticated;
