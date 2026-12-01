begin;
select plan(8);

create temp table ids as
select
  (select id from auth.users where email = 'alice@gmail.com') as alice,
  (select id from public.profiles where role = 'officer' limit 1) as officer,
  (select id from public.events order by starts_at limit 1) as event;
grant select on ids to authenticated;

-- Start from empty tables so local imports do not affect the counts (rolled back).
delete from public.event_photos;
delete from public.photo_sources;

insert into public.photo_sources (id, url)
values ('00000000-0000-0000-0000-00000000a001', 'https://files.example/s/abc?dir=/Fall');
insert into public.event_photos (event_id, source_id, source_path, storage_path)
select event, '00000000-0000-0000-0000-00000000a001', 'Fall/a.jpg', 'event-photos/a.webp' from ids;

-- Members see galleries but nothing about where they come from.
select set_config('request.jwt.claims', json_build_object('sub', alice, 'role', 'authenticated')::text, true) from ids;
set local role authenticated;

select is((select count(*)::int from public.event_photos), 1, 'Members can view event photos');
select is((select count(*)::int from public.photo_sources), 0, 'Members cannot see photo folder links');
select throws_ok(
  $$insert into public.photo_sources (url) values ('https://files.example/s/member')$$,
  '42501', null, 'Members cannot add photo folders'
);
select throws_ok(
  $$insert into public.event_photos (event_id, source_path, storage_path)
    select event, 'x.jpg', 'event-photos/x.webp' from ids$$,
  '42501', null, 'Members cannot add photos directly'
);
delete from public.event_photos;
reset role;
select is((select count(*)::int from public.event_photos), 1, 'Members cannot remove photos');

-- Officers manage folder links.
select set_config('request.jwt.claims', json_build_object('sub', officer, 'role', 'authenticated')::text, true) from ids;
set local role authenticated;

select lives_ok(
  $$insert into public.photo_sources (url) values ('https://files.example/s/abc?dir=/Spring')$$,
  'Officers can add a photo folder'
);
select throws_ok(
  $$insert into public.photo_sources (url) values ('ftp://files.example/photos')$$,
  '23514', null, 'Folder links must be https'
);
select throws_ok(
  $$insert into public.photo_sources (url) values ('https://files.example/s/abc?dir=/Fall')$$,
  '23505', null, 'The same folder cannot be added twice'
);

select * from finish();
rollback;
