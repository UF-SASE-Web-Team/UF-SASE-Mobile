-- Close the check-in code leak (see 20261126193102_hide_event_checkin_codes.sql).
--
-- NOT APPLIED YET, on purpose. App v1.1.0 loads events with `select *`, and
-- this makes the database refuse `*` on events for members, which would break
-- v1.1.0's event screens. Apply it once members are on v1.2.0 or later (which
-- name their columns). Until then every member's phone can read every event's
-- 6-digit check-in code.
--
-- To apply:
--   npx supabase migration new close_event_checkin_code_leak
--   copy everything below the line into the new file, then
--   npm run db:reset && npx supabase test db   (locally first)
--   npx supabase db push --project-ref <prod>
--
-- Keep the column list in sync with public.events: every column except
-- checkin_code. src/__tests__/security/eventColumns.test.ts fails when a column
-- is added to events without being added here.
-- ---------------------------------------------------------------------------

revoke select on table public.events from anon, authenticated;

grant select (
  id,
  title,
  type,
  description,
  starts_at,
  ends_at,
  location_name,
  address,
  lat,
  lng,
  flyer_url,
  rsvp,
  program_id,
  points_value,
  checkin_opens_at,
  checkin_closes_at,
  signup_closes_at,
  created_at
) on table public.events to anon, authenticated;
