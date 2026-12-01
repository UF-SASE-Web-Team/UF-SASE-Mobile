-- SASE Wrapped: the signed-in member's recap for the current term, from app and
-- Google Form check-ins, gallery photos and program memberships. Counted in the
-- database so the phone gets one compact row. Always returns one row; a member
-- with no check-ins gets zeros.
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
    select term_id, term_name, starts_at, ends_at from public.current_term_window()
  ),
  attendance as (
    select * from public.term_attendance()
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
    (select t.term_name from term t),
    (select count(*) from mine)::integer,
    (
      select count(*)
      from public.events e
      cross join term t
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
          join term t on t.term_id = m.academic_term
          where m.user_id = (select auth.uid())
        ) distinct_programs
      ),
      '[]'::jsonb
    )
$$;

comment on function public.get_wrapped() is
  'The signed-in member''s SASE Wrapped for the current term (app and Google Form check-ins).';

revoke execute on function public.get_wrapped() from public, anon;
grant execute on function public.get_wrapped() to authenticated;
