-- 01_academic_terms.sql
-- Baseline academic terms and active semester designation

-- wrapped_opens_on: Fall 2026's Wrapped opens at launch; the others use the
-- default window (4 weeks before the next term to 3 weeks after it starts).
insert into public.academic_terms (id, name, start_date, is_current, wrapped_opens_on)
values
  ('fall-2026',   'Fall 2026',   '2026-08-18', true,  '2026-11-30'),
  ('spring-2027', 'Spring 2027', '2027-01-07', false, null),
  ('summer-2027', 'Summer 2027', '2027-05-06', false, null)
on conflict (id) do update set
  name             = excluded.name,
  start_date       = excluded.start_date,
  wrapped_opens_on = excluded.wrapped_opens_on;

-- Ensure exactly one current term is set, avoiding partial unique index conflicts
update public.academic_terms
set is_current = (id = 'fall-2026')
where is_current is distinct from (id = 'fall-2026');
