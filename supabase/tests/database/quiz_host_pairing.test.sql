begin;
select plan(9);

create temp table ids as
select
  (select id from auth.users where email = 'olivia@gmail.com') as officer,
  (select id from auth.users where email = 'bob@gmail.com') as member;
grant select on ids to anon, authenticated;

-- The signed-out website asks for a code.
set local role anon;
create temp table pairing as select public.create_quiz_host_pairing() as p;
reset role;
grant select on pairing to anon, authenticated;

select ok((select p ->> 'code' ~ '^[0-9]{6}$' from pairing), 'The website gets a 6-digit code');

set local role anon;
select throws_ok(
  $$select * from public.quiz_host_pairings$$,
  '42501', null, 'Nobody can read pairings directly'
);
select throws_ok(
  $$select public.claim_quiz_host_pairing((select (p ->> 'pairing_id')::uuid from pairing), (select p ->> 'secret' from pairing))$$,
  '42501', null, 'Only the Edge Function can claim a pairing'
);
reset role;

select is(
  public.claim_quiz_host_pairing((select (p ->> 'pairing_id')::uuid from pairing), (select p ->> 'secret' from pairing)) ->> 'status',
  'pending', 'Unapproved pairings stay pending'
);

select set_config('request.jwt.claim.sub', (select member::text from ids), true);
set local role authenticated;
select throws_ok(
  $$select public.approve_quiz_host_pairing((select p ->> 'code' from pairing))$$,
  '42501', 'Officers only', 'Members cannot approve a code'
);
reset role;

select set_config('request.jwt.claim.sub', (select officer::text from ids), true);
set local role authenticated;
select ok(public.approve_quiz_host_pairing((select p ->> 'code' from pairing)), 'Officers approve the code in the app');
reset role;

select is(
  public.claim_quiz_host_pairing((select (p ->> 'pairing_id')::uuid from pairing), repeat('a', 64)) ->> 'status',
  'invalid', 'The wrong secret cannot claim it'
);
select is(
  public.claim_quiz_host_pairing((select (p ->> 'pairing_id')::uuid from pairing), (select p ->> 'secret' from pairing)),
  jsonb_build_object('status', 'approved', 'user_id', (select officer from ids)),
  'The browser holding the secret is signed in as the approving officer'
);
select is(
  public.claim_quiz_host_pairing((select (p ->> 'pairing_id')::uuid from pairing), (select p ->> 'secret' from pairing)) ->> 'status',
  'invalid', 'A pairing can only be claimed once'
);

select * from finish();
rollback;
