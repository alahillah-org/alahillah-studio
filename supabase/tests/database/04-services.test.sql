-- services: members manage their own company's catalog (soft delete only); agency staff with
-- aal2 manage every catalog (including hard delete); anon nothing.
begin;
\ir _helpers.psql

select plan(26);

select count(*) as service_count from public.services \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.services $$, '42501', 'permission denied for table services', 'anon cannot select services');
select throws_ok($$ insert into public.services (company_id, name) values (tests.id('company_a'), '{"en": "X"}') $$, '42501', 'permission denied for table services', 'anon cannot insert services');
select throws_ok($$ update public.services set sort = 9 $$, '42501', 'permission denied for table services', 'anon cannot update services');
select throws_ok($$ delete from public.services $$, '42501', 'permission denied for table services', 'anon cannot delete services');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select set_eq(
  $$ select id from public.services $$,
  $$ values (tests.id('service_a1')), (tests.id('service_a2')) $$,
  'owner A sees only company A services'
);
select isnt_empty(
  $$ insert into public.services (company_id, name, sort) values (tests.id('company_a'), '{"en": "Shave", "ar": "حلاقة"}', 3) returning id $$,
  'owner A can add a service to company A'
);
select throws_ok(
  $$ insert into public.services (company_id, name) values (tests.id('company_b'), '{"en": "Injected"}') $$,
  '42501', 'new row violates row-level security policy for table "services"',
  'owner A cannot add a service to company B'
);
select is_empty($$ update public.services set name = '{"en": "Hacked"}' where id = tests.id('service_b1') returning id $$, 'owner A cannot update a company B service');
select isnt_empty($$ update public.services set name = '{"en": "Haircut", "ar": "قص"}' where id = tests.id('service_a1') returning id $$, 'owner A can update a company A service');
select throws_ok(
  $$ update public.services set company_id = tests.id('company_b') where id = tests.id('service_a1') $$,
  '42501', 'permission denied for table services',
  'owner A cannot move a service to another company (company_id is not updatable)'
);
select isnt_empty($$ update public.services set deleted_at = now() where id = tests.id('service_a2') returning id $$, 'owner A can soft-delete a company A service');
select is_empty($$ delete from public.services where id = tests.id('service_a2') returning id $$, 'owner A cannot hard-delete (agency staff only)');
select is_empty($$ delete from public.services where id = tests.id('service_b1') returning id $$, 'owner A cannot delete a company B service');
select throws_ok(
  $$ insert into public.services (company_id, name) values (tests.id('company_a'), '{"fr": "Coupe"}') $$,
  '23514', null,
  'names must be {en, ar} text'
);
reset role;
select results_eq(
  $$ select name, deleted_at is null from public.services where id = tests.id('service_b1') $$,
  $$ values ('{"en": "Car wash", "ar": "غسيل السيارات"}'::jsonb, true) $$,
  'the company B service is unchanged'
);

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ insert into public.services (company_id, name) values (tests.id('company_a'), '{"en": "Colour"}') returning id $$,
  'member A (company staff) can add a service to company A'
);
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.services $$, 'staff without aal2 see no service');
select throws_ok(
  $$ insert into public.services (company_id, name) values (tests.id('company_b'), '{"en": "X"}') $$,
  '42501', 'new row violates row-level security policy for table "services"',
  'staff without aal2 cannot add a service'
);
select is_empty($$ update public.services set sort = 9 where id = tests.id('service_b1') returning id $$, 'staff without aal2 cannot update a service');
select is_empty($$ delete from public.services where id = tests.id('service_b1') returning id $$, 'staff without aal2 cannot delete a service');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.services), :'service_count'::bigint + 2, 'staff with aal2 see every service');
select isnt_empty(
  $$ insert into public.services (company_id, name) values (tests.id('company_b'), '{"en": "Polish", "ar": "تلميع"}') returning id $$,
  'staff with aal2 can add a service to company B'
);
select isnt_empty($$ update public.services set sort = 9 where id = tests.id('service_b1') returning id $$, 'staff with aal2 can update a company B service');
select isnt_empty($$ delete from public.services where id = tests.id('service_b1') returning id $$, 'staff with aal2 can hard-delete a service');
reset role;

-- updated_at is maintained by the trigger even though owners can't write the column.
select ok(
  (select updated_at > created_at or updated_at = now() from public.services where id = tests.id('service_a1')),
  'updated_at is set on update'
);

-- The secret key reads everything (catalog builds in CI).
select tests.act_as_service();
select ok((select count(*) from public.services) >= 3, 'service_role reads services');
reset role;

select * from finish();
rollback;
