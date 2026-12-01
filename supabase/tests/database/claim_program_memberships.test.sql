begin;
select plan(7);

create temp table ids as
select
  (select id from auth.users where email = 'alice@gmail.com') as alice,
  (select id from auth.users where email = 'bob@gmail.com') as bob,
  (select id from public.academic_terms where is_current) as term;
grant select on ids to authenticated;

delete from public.program_members where user_id in (select alice from ids union select bob from ids);
delete from public.profile_private where user_id = (select bob from ids);

-- Alice already has UFID 12345678: she is added straight away.
select is(
  (select public.add_program_member_by_ufid('12345678', 'interns', term, 'Alice From Sheet') from ids),
  'added',
  'A UFID with an account is added to the program immediately'
);
select is(
  (select count(*)::int from public.program_members m join public.programs p on p.id = m.program_id
    where m.user_id = (select alice from ids) and p.slug = 'interns'),
  1,
  'The member now belongs to the program'
);

-- Nobody has 55554444 yet: the membership waits.
select is(
  (select public.add_program_member_by_ufid('55554444', 'interns', term, 'Bob From Sheet') from ids),
  'pending',
  'A UFID without an account waits'
);
select is(
  (select count(*)::int from public.program_members where user_id = (select bob from ids)),
  0,
  'Nothing is added before the UFID is claimed'
);

-- Bob claims the UFID in the app.
select set_config('request.jwt.claims', json_build_object('sub', bob, 'role', 'authenticated')::text, true) from ids;
set local role authenticated;
insert into public.profile_private (ufid) values ('55554444');
select throws_ok(
  'select * from public.pending_program_members',
  '42501', null, 'Members cannot read waiting memberships'
);
reset role;

select is(
  (select count(*)::int from public.program_members m join public.programs p on p.id = m.program_id
    where m.user_id = (select bob from ids) and p.slug = 'interns'),
  1,
  'Claiming the UFID adds the member to the program'
);
select is(
  (select count(*)::int from public.pending_program_members where ufid = '55554444'),
  0,
  'The waiting membership is cleared once claimed'
);

select * from finish();
rollback;
