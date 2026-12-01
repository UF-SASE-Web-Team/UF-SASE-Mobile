-- Officers read an event's check-in code through get_event_checkin_code().
--
-- Known leak, kept on purpose for now: the events select policy lets every
-- signed-in member read every event row, and app v1.1.0 selects `*`, so each
-- phone still receives every event's 6-digit checkin_code. Hiding the column
-- (revoking table SELECT and granting every column except checkin_code) would
-- make v1.1.0's events screens fail with "permission denied", so it waits
-- until members are on v1.2.0+, which selects named columns. To close it then,
-- in a new migration:
--
--   revoke select on table public.events from anon, authenticated;
--   grant select (id, title, type, description, starts_at, ends_at,
--     location_name, address, lat, lng, flyer_url, rsvp, program_id,
--     points_value, checkin_opens_at, checkin_closes_at, signup_closes_at,
--     created_at) on table public.events to anon, authenticated;
--
-- The check_in RPC is security definer, so it compares against the code either way.

-- The event's check-in code, for officers. Members get "Officers only".
create or replace function public.get_event_checkin_code(p_event_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  return (select e.checkin_code from public.events e where e.id = p_event_id);
end;
$$;

revoke execute on function public.get_event_checkin_code(uuid) from public, anon;
grant execute on function public.get_event_checkin_code(uuid) to authenticated;
