begin;
select plan(17);

-- Sign-up hook ---------------------------------------------------------------
select is(
  public.hook_before_user_created('{"user":{"email":"sam@gmail.com"}}'::jsonb),
  '{}'::jsonb,
  'a registered email may sign up'
);
select is(
  public.hook_before_user_created('{"user":{"email":"  SAM@Gmail.com "}}'::jsonb),
  '{}'::jsonb,
  'registered emails match regardless of case and spacing'
);
select is(
  public.hook_before_user_created('{"user":{"email":"stranger@gmail.com"}}'::jsonb)->'error'->>'http_code',
  '403',
  'an unregistered email is refused'
);
select is(
  public.hook_before_user_created('{"user":{"email":"jordan@gmail.com"}}'::jsonb)->'error'->>'http_code',
  '403',
  'a registrant who has not paid is refused'
);
select isnt(
  public.hook_before_user_created('{"user":{"email":"jordan@gmail.com"}}'::jsonb)->'error'->>'message',
  public.hook_before_user_created('{"user":{"email":"stranger@gmail.com"}}'::jsonb)->'error'->>'message',
  'an unpaid registrant is told why, not that they are unregistered'
);
select is(
  public.hook_before_user_created('{"user":{}}'::jsonb)->'error'->>'http_code',
  '403',
  'a sign-up without an email is refused'
);
select ok(
  has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute'),
  'the auth server can run the hook'
);
select ok(
  not has_function_privilege('anon', 'public.hook_before_user_created(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.hook_before_user_created(jsonb)', 'execute'),
  'clients cannot call the hook to probe registered emails'
);

-- UF detection ---------------------------------------------------------------
select ok(public.is_uf_school('  University   of Florida '), 'University of Florida is UF');
select ok(public.is_uf_school('UF'), 'UF is UF');
select ok(
  not public.is_uf_school('University of North Florida')
  and not public.is_uf_school('USF')
  and not public.is_uf_school(null),
  'other Florida schools and a missing school are not UF'
);

-- New profiles take the school -----------------------------------------------
select is(
  (select school from public.profiles where username = 'priya'),
  'Florida International University',
  'an attendee from another school gets their school on the profile'
);

insert into public.serc_registrations (email, school) values ('gator@ufl.edu', 'University of Florida');
insert into auth.users (id, email, raw_user_meta_data)
values (gen_random_uuid(), 'gator@ufl.edu', '{"username":"gatorserc","full_name":"Gator Serc"}');
select is(
  (select school from public.profiles where username = 'gatorserc'),
  null,
  'a UF registrant has no school, so they still give a UFID'
);

-- Who can see the list -------------------------------------------------------
create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'bob@gmail.com') as member;
grant select on ids to authenticated;

select set_config('request.jwt.claim.sub', (select member::text from ids), true);
set local role authenticated;
select is((select count(*) from public.serc_registrations), 0::bigint, 'members cannot read the list');
select throws_ok(
  $$insert into public.serc_registrations (email) values ('sneaky@gmail.com')$$,
  '42501',
  null,
  'members cannot add themselves to the list'
);
reset role;

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
select ok((select count(*) from public.serc_registrations) > 0, 'officers can read the list');
select lives_ok(
  $$insert into public.serc_registrations (email, school) values ('personal@gmail.com', 'UCF')$$,
  'officers can add a registrant by hand'
);
reset role;

select * from finish();
rollback;
