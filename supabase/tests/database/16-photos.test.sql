-- photos (P1-04): one row per uploaded object. Members manage their own company's rows (soft
-- delete only), agency staff with aal2 manage every company's (including hard delete), the secret
-- key reads, anon nothing. A row's key must sit in its company's folder and end in an image
-- extension, and is fixed once written. Services use photos of their own company only.
begin;
\ir _helpers.psql

select plan(37);

-- A company B photo, written as postgres.
insert into public.photos (id, company_id, storage_path)
values ('00000000-0000-4000-8000-0000000000b1', tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/car.jpg');

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.photos $$, '42501', 'permission denied for table photos', 'anon cannot select photos');
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/x.jpg') $$,
  '42501', 'permission denied for table photos', 'anon cannot insert photos'
);
select throws_ok($$ update public.photos set focal_x = 0.1 $$, '42501', 'permission denied for table photos', 'anon cannot update photos');
select throws_ok($$ delete from public.photos $$, '42501', 'permission denied for table photos', 'anon cannot delete photos');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq(
  $$ insert into public.photos (company_id, storage_path, alt, width, height)
     values (tests.id('company_a'),
       'companies/00000000-0000-4000-a000-00000000000a/front.webp',
       '{"en": "Shop front", "ar": "واجهة المحل"}', 1600, 1200)
     returning focal_x, focal_y $$,
  $$ values (0.5::numeric, 0.5::numeric) $$,
  'owner A can record a photo in company A''s folder (focal point defaults to the centre)'
);
select results_eq(
  $$ select id from public.photos $$,
  $$ values (tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp')) $$,
  'owner A sees only company A photos'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '23514', null, 'a company A photo must be in company A''s folder'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "photos"',
  'owner A cannot record a photo for company B'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/x.svg') $$,
  '23514', null, 'a photo key must end in an image extension'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/front.webp') $$,
  '23505', null, 'one row per key'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path, alt) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/y.jpg', '{"en": " "}') $$,
  '23514', null, 'a blank alt text is refused'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path, width) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/y.jpg', 0) $$,
  '23514', null, 'width is positive'
);
select isnt_empty(
  $$ update public.photos set alt = '{"en": "Front", "ar": "الواجهة"}', focal_x = 0.25, focal_y = 0.75
     where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') returning id $$,
  'owner A can change the alt text and focal point'
);
select throws_ok(
  $$ update public.photos set focal_x = 1.5 where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') $$,
  '23514', null, 'the focal point is a fraction of the image'
);
select throws_ok(
  $$ update public.photos set storage_path = 'companies/00000000-0000-4000-a000-00000000000a/other.jpg' where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') $$,
  '42501', 'permission denied for table photos', 'the key is fixed once written'
);
select throws_ok(
  $$ update public.photos set width = 10 where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') $$,
  '42501', 'permission denied for table photos', 'the measured size is fixed once written'
);
select is_empty(
  $$ update public.photos set alt = '{"en": "Hacked"}' where id = '00000000-0000-4000-8000-0000000000b1' returning id $$,
  'owner A cannot change a company B photo'
);
select isnt_empty(
  $$ update public.services set photo_id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') where id = tests.id('service_a1') returning id $$,
  'owner A can use a company A photo on a company A service'
);
select throws_ok(
  $$ update public.services set photo_id = '00000000-0000-4000-8000-0000000000b1' where id = tests.id('service_a2') $$,
  '23503', null, 'owner A cannot use a company B photo on a company A service'
);
select isnt_empty(
  $$ update public.photos set deleted_at = now() where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') returning id $$,
  'owner A can remove a company A photo (soft delete)'
);
select is_empty($$ delete from public.photos where id = tests.photo_id('companies/00000000-0000-4000-a000-00000000000a/front.webp') returning id $$, 'owner A cannot hard-delete a photo');
select is_empty($$ delete from public.photos where id = '00000000-0000-4000-8000-0000000000b1' returning id $$, 'owner A cannot delete a company B photo');
reset role;

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/by-member.png') returning id $$,
  'member A (company staff) can record a company A photo'
);
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.photos $$, 'staff without aal2 see no photo');
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "photos"', 'staff without aal2 cannot record a photo'
);
select is_empty($$ update public.photos set focal_x = 0.1 where id = '00000000-0000-4000-8000-0000000000b1' returning id $$, 'staff without aal2 cannot update a photo');
select is_empty($$ delete from public.photos where id = '00000000-0000-4000-8000-0000000000b1' returning id $$, 'staff without aal2 cannot delete a photo');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.photos), 3::bigint, 'staff with aal2 see every photo');
select isnt_empty(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/wash.avif') returning id $$,
  'staff with aal2 can record a company B photo'
);
select isnt_empty(
  $$ update public.photos set alt = '{"en": "Car", "ar": "سيارة"}' where id = '00000000-0000-4000-8000-0000000000b1' returning id $$,
  'staff with aal2 can change a company B photo'
);
select isnt_empty(
  $$ update public.services set photo_id = '00000000-0000-4000-8000-0000000000b1' where id = tests.id('service_b1') returning id $$,
  'staff with aal2 can use a company B photo on a company B service'
);
select isnt_empty($$ delete from public.photos where id = '00000000-0000-4000-8000-0000000000b1' returning id $$, 'staff with aal2 can hard-delete a photo');
reset role;
select results_eq(
  $$ select photo_id, company_id from public.services where id = tests.id('service_b1') $$,
  $$ values (null::uuid, tests.id('company_b')) $$,
  'deleting a photo clears it from its services and keeps their company'
);

-- The secret key reads (builds download the referenced photos) and writes nothing directly ----
select tests.act_as_service();
select is((select count(*) from public.photos), 3::bigint, 'service_role reads every photo row');
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/z.jpg') $$,
  '42501', 'permission denied for table photos', 'service_role cannot insert photos'
);
select throws_ok($$ update public.photos set focal_x = 0.1 $$, '42501', 'permission denied for table photos', 'service_role cannot update photos');
select throws_ok($$ delete from public.photos $$, '42501', 'permission denied for table photos', 'service_role cannot delete photos (the purge is a function)');
reset role;

select * from finish();
rollback;
