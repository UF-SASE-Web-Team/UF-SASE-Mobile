-- Only people registered for SERC can create an account.
--
-- Registration is a Google Form feeding a Google Sheet. The serc-registration-sync
-- Edge Function copies each row into serc_registrations, and a before-user-created
-- auth hook refuses any sign-up (email or OAuth) whose email is not on that list
-- or whose registration is not marked Paid on the sheet yet.
-- Existing accounts are unaffected: the hook only runs when an account is created.
--
-- SERC brings students from other schools, who have no UFID. A registrant whose
-- school is not UF gets profiles.school set, and the app then skips the UFID.

-- 1. Registered emails.
create table public.serc_registrations (
  email text primary key,
  full_name text,
  school text,
  registered_at timestamptz,
  paid boolean not null default false,
  synced_at timestamptz not null default now(),
  constraint serc_registrations_email_normalized check (email = lower(btrim(email)) and email <> '')
);

comment on table public.serc_registrations is
  'SERC registrants: the registration sheet, plus any officers add by hand. Only paid rows may create an account.';

comment on column public.serc_registrations.paid is
  'Payment Status on the sheet is Paid. Officers adding someone by hand must set this too.';

alter table public.serc_registrations enable row level security;

revoke all on table public.serc_registrations from anon;

-- Officers can see and fix the list, for example to add a registrant who signed
-- up for SERC with a different email than the one they use for the app.
create policy "officers read serc registrations" on public.serc_registrations
  for select to authenticated using ((select public.is_officer()));
create policy "officers add serc registrations" on public.serc_registrations
  for insert to authenticated with check ((select public.is_officer()));
create policy "officers edit serc registrations" on public.serc_registrations
  for update to authenticated
  using ((select public.is_officer())) with check ((select public.is_officer()));
create policy "officers remove serc registrations" on public.serc_registrations
  for delete to authenticated using ((select public.is_officer()));

-- 2. Which schools count as UF. Matched exactly after normalizing case and
--    spacing, so "University of North Florida" or "USF" never count.
create or replace function public.is_uf_school(p_school text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    lower(regexp_replace(btrim(p_school), '\s+', ' ', 'g'))
      in ('uf', 'ufl', 'university of florida', 'university of florida (uf)'),
    false
  );
$$;

-- 3. Members from outside UF. Null for UF members, who give a UFID instead.
alter table public.profiles add column school text;

alter table public.profiles add constraint profiles_school_not_blank check (
  school is null or btrim(school) <> ''
);

comment on column public.profiles.school is
  'School of a member from outside UF (SERC attendees). Null for UF members, who must give a UFID.';

-- 4. Refuse sign-ups from emails that are not registered and paid.
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(event->'user'->>'email'));
  v_paid boolean;
begin
  select r.paid into v_paid from public.serc_registrations r where r.email = v_email;

  if v_paid then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', case
        when v_paid is null
          then 'This email is not registered for SERC. Sign up with the email you registered with.'
        else 'Your SERC registration is not marked paid yet. Try again once your payment is confirmed.'
      end
    )
  );
end $$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;

-- 5. New profiles take the registrant's school when it is not UF.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data->>'username'));
  v_name text := trim(new.raw_user_meta_data->>'full_name');
  v_avatars constant text[] := array[
    'sase-shark',
    'sase-cat',
    'saseski',
    'sase-gator',
    'sase-mantis',
    'sase-sweeter'
  ];
  v_avatar text := v_avatars[1 + floor(random() * cardinality(v_avatars))::int];
  v_school text;
begin
  if v_username is null or v_username = '' then
    raise exception 'username is required in user_metadata';
  end if;
  if v_name is null or v_name = '' then
    raise exception 'full_name is required in user_metadata';
  end if;

  delete from auth.users u
  using public.profiles p
  where p.id = u.id
    and u.id <> new.id
    and lower(p.username) = v_username
    and u.email_confirmed_at is null;

  select nullif(btrim(r.school), '') into v_school
  from public.serc_registrations r
  where r.email = lower(btrim(new.email));

  if public.is_uf_school(v_school) then
    v_school := null;
  end if;

  insert into public.profiles (id, full_name, username, avatar_url, school)
  values (new.id, v_name, v_username, v_avatar, v_school);
  return new;
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
