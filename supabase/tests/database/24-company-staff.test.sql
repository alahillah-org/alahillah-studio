-- Company staff (P1-04 review, P0-02 follow-up): a member with role 'staff' (member A) has the
-- owner's rights on every Phase 1 operation for their own company, and nothing on company B's.
-- The per-table files test owners, agency staff and anon; this file runs the same operations as
-- company staff, so a later policy that treats the two roles differently fails here first.
begin;
\ir _helpers.psql

select plan(36);

-- Fixtures: a company B photo and a company A photo, as postgres.
insert into public.photos (id, company_id, storage_path)
values
  ('00000000-0000-4000-8000-0000000000c1', tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/staff.jpg'),
  ('00000000-0000-4000-8000-0000000000c2', tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/staff.jpg');

select tests.act_as(tests.id('member_a'));

-- Services --------------------------------------------------------------------------------------
select set_eq(
  $$ select id from public.services $$,
  $$ values (tests.id('service_a1')), (tests.id('service_a2')) $$,
  'company staff see only their own company''s services'
);
select isnt_empty(
  $$ insert into public.services (company_id, name, category_id) values (tests.id('company_a'), '{"en": "Beard trim", "ar": "تهذيب اللحية"}', tests.id('category_a1')) returning id $$,
  'company staff add a service'
);
select throws_ok(
  $$ insert into public.services (company_id, name) values (tests.id('company_b'), '{"en": "Injected"}') $$,
  '42501', 'new row violates row-level security policy for table "services"',
  'company staff cannot add a service to company B'
);
select isnt_empty(
  $$ update public.services set price_label = '{"en": "From AED 50", "ar": "من ٥٠ درهم"}', visible = false where id = tests.id('service_a1') returning id $$,
  'company staff edit a service'
);
select is_empty(
  $$ update public.services set name = '{"en": "Hacked"}' where id = tests.id('service_b1') returning id $$,
  'company staff cannot edit a company B service'
);
select isnt_empty(
  $$ update public.services set deleted_at = now() where id = tests.id('service_a2') returning id $$,
  'company staff remove a service (soft delete)'
);
select isnt_empty(
  $$ update public.services set deleted_at = null where id = tests.id('service_a2') returning id $$,
  'company staff restore a removed service'
);
select is_empty(
  $$ delete from public.services where id = tests.id('service_a2') returning id $$,
  'company staff cannot hard-delete a service'
);
select is(
  public.reorder_services(tests.id('company_a'), array[tests.id('service_a2'), tests.id('service_a1')]),
  2, 'company staff reorder their services'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_b'), array[tests.id('service_b1')]) $$,
  '22023', 'reorder_services: unknown id', 'company staff cannot reorder company B''s services'
);

-- Categories ------------------------------------------------------------------------------------
select set_eq(
  $$ select id from public.service_categories $$,
  $$ values (tests.id('category_a1')), (tests.id('category_a2')) $$,
  'company staff see only their own company''s categories'
);
select isnt_empty(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "Colour"}') returning id $$,
  'company staff add a category'
);
select isnt_empty(
  $$ update public.service_categories set name = '{"en": "Hair care", "ar": "العناية بالشعر"}' where id = tests.id('category_a1') returning id $$,
  'company staff rename a category'
);
select isnt_empty(
  $$ update public.service_categories set deleted_at = now() where id = tests.id('category_a2') returning id $$,
  'company staff remove a category'
);
select is_empty(
  $$ update public.service_categories set sort = 9 where id = tests.id('category_b1') returning id $$,
  'company staff cannot edit a company B category'
);
select is_empty(
  $$ delete from public.service_categories where id = tests.id('category_a1') returning id $$,
  'company staff cannot hard-delete a category'
);
select is(
  public.reorder_service_categories(tests.id('company_a'), array[tests.id('category_a2'), tests.id('category_a1')]),
  2, 'company staff reorder their categories'
);

-- Photos ----------------------------------------------------------------------------------------
select set_eq(
  $$ select id from public.photos $$,
  $$ values ('00000000-0000-4000-8000-0000000000c1'::uuid) $$,
  'company staff see only their own company''s photos'
);
select isnt_empty(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/staff-new.webp') returning id $$,
  'company staff record a photo in their company folder'
);
select throws_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_b'), 'companies/00000000-0000-4000-a000-00000000000b/injected.jpg') $$,
  '42501', 'new row violates row-level security policy for table "photos"',
  'company staff cannot record a photo for company B'
);
select isnt_empty(
  $$ update public.photos set alt = '{"en": "Front desk", "ar": "مكتب الاستقبال"}', deleted_at = now() where id = '00000000-0000-4000-8000-0000000000c1' returning id $$,
  'company staff edit and remove a photo'
);
select is_empty(
  $$ update public.photos set alt = '{"en": "Hacked"}' where id = '00000000-0000-4000-8000-0000000000c2' returning id $$,
  'company staff cannot edit a company B photo'
);
select is_empty(
  $$ delete from public.photos where id = '00000000-0000-4000-8000-0000000000c1' returning id $$,
  'company staff cannot hard-delete a photo'
);
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('photos', 'companies/00000000-0000-4000-a000-00000000000a/staff-new.webp', tests.id('member_a')) $$,
  'company staff upload into their company folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id) values ('photos', 'companies/00000000-0000-4000-a000-00000000000b/injected.jpg', tests.id('member_a')) $$,
  '42501', 'new row violates row-level security policy for table "objects"',
  'company staff cannot upload into company B''s folder'
);

-- Requests --------------------------------------------------------------------------------------
select set_eq(
  $$ select distinct company_id from public.requests $$,
  $$ values (tests.id('company_a')) $$,
  'company staff see only their own company''s requests'
);
select isnt_empty(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'contacted', 'Called back') $$,
  'company staff move a request along its transitions'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1), 'contacted') $$,
  'P0002', 'set_request_status: request not found',
  'company staff cannot change a company B request'
);
select throws_ok(
  $$ update public.requests set status = 'completed' where company_id = tests.id('company_a') $$,
  '42501', 'permission denied for table requests',
  'company staff cannot update a request directly'
);
select isnt_empty(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 2), tests.id('company_a'), 'Left a voicemail') returning id $$,
  'company staff add a note'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_b'), 'Injected') $$,
  '42501', 'new row violates row-level security policy for table "request_events"',
  'company staff cannot add a note to a company B request'
);

-- Activity log and sites ----------------------------------------------------------------------
select ok(
  (select count(*) > 0 and bool_and(company_id = tests.id('company_a')) from public.activity_log),
  'company staff read their own company''s activity log (their edits above), and only it'
);
select results_eq(
  $$ select id from public.sites $$,
  $$ values (tests.id('site_a')) $$,
  'company staff read their own company''s site'
);
select throws_ok(
  $$ select live_commit_sha from public.sites $$,
  '42501', 'permission denied for table sites',
  'company staff cannot read the design commit'
);
select throws_ok(
  $$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'staff-site') $$,
  '42501', 'new row violates row-level security policy for table "sites"',
  'company staff cannot create a site'
);
select is_empty(
  $$ delete from public.sites where id = tests.id('site_a') returning id $$,
  'company staff cannot delete their site'
);
reset role;

select * from finish();
rollback;
