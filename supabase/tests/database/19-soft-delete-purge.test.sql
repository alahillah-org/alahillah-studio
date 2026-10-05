-- Soft delete and the 30-day purge (P1-04, plan §16, §20.5). Members remove and restore catalog
-- items by writing deleted_at, but the server sets its value, so nobody can backdate a removal
-- into the purge window or push a purge back. purge_deleted_catalog_items() (secret key only)
-- deletes what was removed more than 30 days ago and returns the photo keys to delete from
-- Storage, until the api Worker confirms them (confirm_photo_files_deleted).
begin;
\ir _helpers.psql

select plan(33);

-- The server stamps the removal time -------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq(
  $$ update public.services set deleted_at = now() - interval '90 days' where id = tests.id('service_a2') returning deleted_at = now() $$,
  $$ values (true) $$,
  'a removal is stamped now(), whatever time the client sends'
);
reset role;
-- Age the stamp (as postgres, with the guard off) to see that a member can't refresh it either.
alter table public.services disable trigger services_stamp_deleted_at;
update public.services set deleted_at = now() - interval '5 days' where id = tests.id('service_a2');
alter table public.services enable trigger services_stamp_deleted_at;
select tests.act_as(tests.id('owner_a'));
select results_eq(
  $$ update public.services set deleted_at = now() where id = tests.id('service_a2') returning deleted_at = now() - interval '5 days' $$,
  $$ values (true) $$,
  'a removed item keeps its first stamp (a purge can''t be postponed)'
);
select results_eq(
  $$ update public.services set deleted_at = null where id = tests.id('service_a2') returning deleted_at is null $$,
  $$ values (true) $$,
  'a member can restore a removed item'
);
select results_eq(
  $$ update public.service_categories set deleted_at = '2000-01-01' where id = tests.id('category_a2') returning deleted_at = now() $$,
  $$ values (true) $$,
  'categories are stamped by the server too'
);
select lives_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/stamp.jpg') $$,
  'owner A records a photo'
);
select results_eq(
  $$ update public.photos set deleted_at = '2000-01-01' where storage_path = 'companies/00000000-0000-4000-a000-00000000000a/stamp.jpg' returning deleted_at = now() $$,
  $$ values (true) $$,
  'photos are stamped by the server too'
);
select throws_ok(
  $$ insert into public.services (company_id, name, deleted_at) values (tests.id('company_a'), '{"en": "Born removed"}', now() - interval '60 days') $$,
  '42501', 'permission denied for table services', 'a member cannot insert an item that is already removed'
);
reset role;
select tests.act_as_service();
select results_eq(
  $$ update public.services set deleted_at = '2000-01-01' where id = tests.id('service_b1') returning deleted_at = now() $$,
  $$ values (true) $$,
  'the stamp applies to the secret key as well'
);
reset role;

-- Purge: who may call it ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.purge_deleted_catalog_items()', 'execute'), 'anon cannot purge');
select ok(not has_function_privilege('authenticated', 'public.purge_deleted_catalog_items()', 'execute'), 'signed-in users cannot purge');
select ok(has_function_privilege('service_role', 'public.purge_deleted_catalog_items()', 'execute'), 'the secret key can purge (api Worker cron)');
select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok(
  $$ select public.purge_deleted_catalog_items() $$,
  '42501', 'permission denied for function purge_deleted_catalog_items', 'not even agency staff with aal2 call it'
);
reset role;

-- Purge: fixtures removed 31 and 29 days ago (inserted directly; inserts aren't stamped) -----------
insert into public.service_categories (id, company_id, name, deleted_at)
values ('00000000-0000-4000-9000-0000000000a9', tests.id('company_a'), '{"en": "Old category"}', now() - interval '31 days');
insert into public.photos (id, company_id, storage_path, deleted_at)
values
  ('00000000-0000-4000-8000-0000000000a1', tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/old.jpg', now() - interval '31 days'),
  ('00000000-0000-4000-8000-0000000000a2', tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/recent.jpg', now() - interval '29 days'),
  ('00000000-0000-4000-8000-0000000000b1', tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/old.png', now() - interval '45 days');
insert into public.services (id, company_id, name, deleted_at)
values
  ('00000000-0000-4000-d000-0000000000a8', tests.id('company_a'), '{"en": "Old service"}', now() - interval '31 days'),
  ('00000000-0000-4000-d000-0000000000a9', tests.id('company_a'), '{"en": "Recent removal"}', now() - interval '29 days');
-- A live service still uses the old category and the old photo.
update public.services
set category_id = '00000000-0000-4000-9000-0000000000a9', photo_id = '00000000-0000-4000-8000-0000000000a1'
where id = tests.id('service_a1');
update public.sites set catalog_version = 0, changes_pending_since = null, last_change_at = null;
delete from public.activity_log;

select tests.act_as_service();
select results_eq(
  $$ select public.purge_deleted_catalog_items() $$,
  $$ values (jsonb_build_object(
       'services', 1, 'serviceCategories', 1, 'photos', 2,
       'photoPaths', jsonb_build_array(
         'companies/00000000-0000-4000-a000-00000000000a/old.jpg',
         'companies/00000000-0000-4000-a000-00000000000b/old.png'))) $$,
  'the purge deletes what was removed more than 30 days ago and returns the photo keys'
);
reset role;
select is_empty(
  $$ select id from public.services where id = '00000000-0000-4000-d000-0000000000a8'
     union all select id from public.service_categories where id = '00000000-0000-4000-9000-0000000000a9'
     union all select id from public.photos where id in ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1') $$,
  'the old rows are gone'
);
select set_eq(
  $$ select id from public.services where id = '00000000-0000-4000-d000-0000000000a9'
     union all select id from public.photos where id = '00000000-0000-4000-8000-0000000000a2' $$,
  $$ values ('00000000-0000-4000-d000-0000000000a9'::uuid), ('00000000-0000-4000-8000-0000000000a2'::uuid) $$,
  'items removed 29 days ago stay (they can still be restored)'
);
select results_eq(
  $$ select category_id, photo_id, deleted_at is null from public.services where id = tests.id('service_a1') $$,
  $$ values (null::uuid, null::uuid, true) $$,
  'a live service that used a purged category and photo keeps going without them'
);
select results_eq(
  $$ select action, entity_type, actor_kind, count(*) from public.activity_log
     where company_id = tests.id('company_a') group by 1, 2, 3 order by 2, 1 $$,
  $$ values ('delete'::text, 'photo'::text, 'system'::text, 1::bigint),
            ('delete', 'service', 'system', 1),
            ('update', 'service', 'system', 2),
            ('delete', 'service_category', 'system', 1) $$,
  'the purge is logged as system: the deletes, and the live service losing its category and photo'
);
select results_eq(
  $$ select slug, catalog_version > 0, changes_pending_since is not null from public.sites
     where id in (tests.id('site_a'), tests.id('site_b')) order by slug $$,
  $$ values ('company-a'::text, true, true), ('company-b'::text, true, true) $$,
  'both companies'' sites are marked pending by their own purged rows'
);

-- The photo files wait in a queue until the api Worker confirms them -----------------------------
-- (P1-04 review: a Worker that fails after the purge commits must get the keys again.)
select tests.act_as_service();
select results_eq(
  $$ select public.purge_deleted_catalog_items() $$,
  $$ values (jsonb_build_object(
       'services', 0, 'serviceCategories', 0, 'photos', 0,
       'photoPaths', jsonb_build_array(
         'companies/00000000-0000-4000-a000-00000000000a/old.jpg',
         'companies/00000000-0000-4000-a000-00000000000b/old.png'))) $$,
  'a second run deletes nothing new but returns the files not yet confirmed'
);
reset role;

select ok(not has_function_privilege('anon', 'public.confirm_photo_files_deleted(text[])', 'execute'), 'anon cannot confirm deleted files');
select ok(not has_function_privilege('authenticated', 'public.confirm_photo_files_deleted(text[])', 'execute'), 'signed-in users cannot confirm deleted files');
select ok(has_function_privilege('service_role', 'public.confirm_photo_files_deleted(text[])', 'execute'), 'the secret key confirms deleted files (api Worker)');

-- Company B's file is still in the bucket (the Worker's delete failed).
insert into storage.objects (bucket_id, name, owner_id)
values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/old.png', tests.id('owner_b'));
select tests.act_as_service();
select is(
  public.confirm_photo_files_deleted(array[
    'companies/00000000-0000-4000-a000-00000000000a/old.jpg',
    'companies/00000000-0000-4000-a000-00000000000b/old.png']),
  1, 'only a file that is really gone from the bucket leaves the queue'
);
select throws_ok(
  $$ select public.confirm_photo_files_deleted(array[['a', 'b']]) $$,
  '22023', 'confirm_photo_files_deleted: invalid paths', 'a two-dimensional list is refused'
);
select results_eq(
  $$ select public.purge_deleted_catalog_items() -> 'photoPaths' $$,
  $$ values (jsonb_build_array('companies/00000000-0000-4000-a000-00000000000b/old.png')) $$,
  'the next run returns the file that is still there'
);
reset role;

-- Agency staff hard-deleting a photo row queues its file too.
select tests.act_as(tests.id('staff'), 'aal2');
select isnt_empty(
  $$ delete from public.photos where id = '00000000-0000-4000-8000-0000000000a2' returning id $$,
  'staff with aal2 hard-delete a photo row'
);
reset role;
select set_eq(
  $$ select storage_path from private.photo_file_deletions $$,
  $$ values ('companies/00000000-0000-4000-a000-00000000000a/recent.jpg'), ('companies/00000000-0000-4000-a000-00000000000b/old.png') $$,
  'the deleted row''s key is queued'
);

-- A key that a new photos row uses again is never handed out for deletion.
insert into public.photos (company_id, storage_path)
values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/recent.jpg');
select tests.act_as_service();
select results_eq(
  $$ select public.purge_deleted_catalog_items() -> 'photoPaths' $$,
  $$ values (jsonb_build_array('companies/00000000-0000-4000-a000-00000000000b/old.png')) $$,
  'a re-used key leaves the queue instead of being deleted'
);
reset role;

-- Hard delete remains agency staff only ------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select is_empty($$ delete from public.services where id = '00000000-0000-4000-d000-0000000000a9' returning id $$, 'owners never hard-delete, even removed items');
select is_empty($$ delete from public.photos where storage_path = 'companies/00000000-0000-4000-a000-00000000000a/stamp.jpg' returning id $$, 'owners never hard-delete photos');
reset role;
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ delete from public.services where id = '00000000-0000-4000-d000-0000000000a9' returning id $$, 'staff without aal2 cannot hard-delete');
reset role;
select tests.act_as(tests.id('staff'), 'aal2');
select isnt_empty($$ delete from public.services where id = '00000000-0000-4000-d000-0000000000a9' returning id $$, 'staff with aal2 can hard-delete before the 30 days are up');
reset role;
select tests.act_as(tests.id('owner_b'));
select is_empty($$ update public.services set deleted_at = null where id = tests.id('service_a2') returning id $$, 'owner B cannot restore a company A item');
reset role;

select * from finish();
rollback;
