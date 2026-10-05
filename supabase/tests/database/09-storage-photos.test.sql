-- Storage bucket `photos`: members read and write only companies/<their company id>/<file>;
-- agency staff with aal2 read and write every company's folder (P1-04, for P1-08), with the same
-- key rules; anon nothing. Keys must end in an image extension (P1-04).
-- These rows have no file behind them: they test the policies the Storage API evaluates, not
-- the API itself (supabase/tests/e2e covers uploads over HTTP).
begin;
\ir _helpers.psql

select plan(36);

select ok(
  (select not b.public
     and b.file_size_limit = 10485760
     and b.allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
   from storage.buckets b where b.id = 'photos'),
  'photos is private, 10 MiB, jpeg/png/webp/avif only (no svg)'
);

-- Fixtures, written as postgres. The two odd keys must not break listing for anyone: a policy
-- that cast the folder to uuid would fail on them.
insert into storage.objects (bucket_id, name, owner_id)
values
  ('photos', 'companies/00000000-0000-4000-a000-00000000000a/front.jpg', '00000000-0000-4000-b000-00000000000a'),
  ('photos', 'companies/00000000-0000-4000-a000-00000000000b/logo.png', '00000000-0000-4000-b000-00000000000b'),
  ('photos', 'companies/not-a-uuid/stray.jpg', null),
  ('photos', 'other/00000000-0000-4000-a000-00000000000a/outside.jpg', null);

select count(*) as photo_count from storage.objects where bucket_id = 'photos' \gset

-- Storage blocks direct SQL deletes unless its own GUC is set (storage.protect_delete). The API
-- sets it; tests that exercise DELETE policies set it too.
select tests.act_as(tests.id('owner_a'));
select throws_ok(
  $$ delete from storage.objects where bucket_id = 'photos' $$,
  '42501', 'Direct deletion from storage tables is not allowed. Use the Storage API instead.',
  'direct SQL deletes on storage.objects are blocked by Storage itself'
);
reset role;
select set_config('storage.allow_delete_query', 'true', true);

-- anon: has table grants on storage.objects, but no policy, so RLS denies everything ---------
select tests.act_as_anon();
select is_empty($$ select name from storage.objects where bucket_id = 'photos' $$, 'anon cannot list or read photos');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/anon.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'anon cannot upload'
);
select is_empty($$ update storage.objects set name = name || '.x' where bucket_id = 'photos' returning name $$, 'anon cannot update photos');
select is_empty($$ delete from storage.objects where bucket_id = 'photos' returning name $$, 'anon cannot delete photos');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select set_eq(
  $$ select name from storage.objects where bucket_id = 'photos' $$,
  array['companies/00000000-0000-4000-a000-00000000000a/front.jpg'],
  'owner A lists only company A photos (and stray keys do not break the listing)'
);
select isnt_empty(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/new.jpg', '00000000-0000-4000-b000-00000000000a')
     returning name $$,
  'owner A can upload to companies/<A>/'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload to companies/<B>/'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/../00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload with a ../ path'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', '/companies/00000000-0000-4000-a000-00000000000a/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload with a leading slash'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-A000-00000000000A/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload to an uppercase alias of the folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/sub/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload into a nested folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/.htaccess') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload a dotfile'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/logo.svg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload an .svg key'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/page.html') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload an .html key'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/noextension') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot upload a key without an image extension'
);
select isnt_empty(
  $$ update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000a/front-renamed.jpg'
     where name = 'companies/00000000-0000-4000-a000-00000000000a/front.jpg' returning name $$,
  'owner A can rename a photo inside their own folder'
);
update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000a/front.jpg'
  where name = 'companies/00000000-0000-4000-a000-00000000000a/front-renamed.jpg';
select throws_ok(
  $$ update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000b/moved.jpg'
     where name = 'companies/00000000-0000-4000-a000-00000000000a/front.jpg' $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner A cannot move a photo into companies/<B>/'
);
select is_empty(
  $$ update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000a/stolen.png'
     where name = 'companies/00000000-0000-4000-a000-00000000000b/logo.png' returning name $$,
  'owner A cannot move (take) a company B photo'
);
select is_empty(
  $$ select name from storage.objects where name = 'companies/00000000-0000-4000-a000-00000000000b/logo.png' $$,
  'owner A cannot read a company B photo by its exact name'
);
select is_empty(
  $$ delete from storage.objects where name like 'companies/00000000-0000-4000-a000-00000000000b/%' returning name $$,
  'owner A cannot delete company B photos'
);
select isnt_empty(
  $$ delete from storage.objects where name = 'companies/00000000-0000-4000-a000-00000000000a/new.jpg' returning name $$,
  'owner A can delete a company A photo'
);
reset role;

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/by-member.jpg') returning name $$,
  'member A (company staff) can upload to companies/<A>/'
);
reset role;

-- owner B: the mirror image ------------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select set_eq(
  $$ select name from storage.objects where bucket_id = 'photos' $$,
  array['companies/00000000-0000-4000-a000-00000000000b/logo.png'],
  'owner B lists only company B photos'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'owner B cannot upload to companies/<A>/'
);
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select name from storage.objects where bucket_id = 'photos' $$, 'staff without aal2 see no photo');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'staff without aal2 cannot upload'
);
select is_empty(
  $$ update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000b/renamed.png'
     where name = 'companies/00000000-0000-4000-a000-00000000000b/logo.png' returning name $$,
  'staff without aal2 cannot move a photo'
);
select is_empty(
  $$ delete from storage.objects where name = 'companies/00000000-0000-4000-a000-00000000000b/logo.png' returning name $$,
  'staff without aal2 cannot delete a photo'
);
reset role;

-- agency staff with aal2: read and write every company's folder, same key rules (P1-04) -------
select tests.act_as(tests.id('staff'), 'aal2');
select is(
  (select count(*) from storage.objects where bucket_id = 'photos'),
  :'photo_count'::bigint + 1, 'staff with aal2 see every photo (the fixtures plus member A''s upload)'
);
select isnt_empty(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/by-staff.webp') returning name $$,
  'staff with aal2 can upload to companies/<B>/'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/../x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'staff with aal2 still cannot use a ../ key'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('photos', 'anywhere/x.jpg') $$,
  '42501', 'new row violates row-level security policy for table "objects"', 'staff with aal2 cannot upload outside companies/<uuid>/'
);
select isnt_empty(
  $$ update storage.objects set name = 'companies/00000000-0000-4000-a000-00000000000b/renamed.png'
     where name = 'companies/00000000-0000-4000-a000-00000000000b/logo.png' returning name $$,
  'staff with aal2 can rename a photo'
);
select isnt_empty(
  $$ delete from storage.objects where name = 'companies/00000000-0000-4000-a000-00000000000b/renamed.png' returning name $$,
  'staff with aal2 can delete a photo'
);
reset role;

select * from finish();
rollback;
