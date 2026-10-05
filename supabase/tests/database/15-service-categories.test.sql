-- service_categories (P1-04): members manage their own company's categories (soft delete only);
-- agency staff with aal2 manage every company's (including hard delete); the secret key reads;
-- anon nothing. Services reference a category of their own company only.
begin;
\ir _helpers.psql

select plan(34);

select count(*) as category_count from public.service_categories \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.service_categories $$, '42501', 'permission denied for table service_categories', 'anon cannot select categories');
select throws_ok($$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "X"}') $$, '42501', 'permission denied for table service_categories', 'anon cannot insert categories');
select throws_ok($$ update public.service_categories set sort = 9 $$, '42501', 'permission denied for table service_categories', 'anon cannot update categories');
select throws_ok($$ delete from public.service_categories $$, '42501', 'permission denied for table service_categories', 'anon cannot delete categories');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select set_eq(
  $$ select id from public.service_categories $$,
  $$ values (tests.id('category_a1')), (tests.id('category_a2')) $$,
  'owner A sees only company A categories'
);
select isnt_empty(
  $$ insert into public.service_categories (company_id, name, sort) values (tests.id('company_a'), '{"en": "Colour", "ar": "صبغة"}', 3) returning id $$,
  'owner A can add a category to company A'
);
select throws_ok(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_b'), '{"en": "Injected"}') $$,
  '42501', 'new row violates row-level security policy for table "service_categories"',
  'owner A cannot add a category to company B'
);
select isnt_empty(
  $$ update public.service_categories set name = '{"en": "Hair care", "ar": "العناية بالشعر"}' where id = tests.id('category_a1') returning id $$,
  'owner A can rename a company A category'
);
select is_empty(
  $$ update public.service_categories set name = '{"en": "Hacked"}' where id = tests.id('category_b1') returning id $$,
  'owner A cannot rename a company B category'
);
select throws_ok(
  $$ update public.service_categories set company_id = tests.id('company_b') where id = tests.id('category_a1') $$,
  '42501', 'permission denied for table service_categories',
  'owner A cannot move a category to another company (company_id is not updatable)'
);
select results_eq(
  $$ update public.service_categories set deleted_at = '2000-01-01' where id = tests.id('category_a2') returning deleted_at = now() $$,
  $$ values (true) $$,
  'owner A can remove a company A category; the server stamps the time'
);
select is_empty($$ delete from public.service_categories where id = tests.id('category_a2') returning id $$, 'owner A cannot hard-delete (agency staff only)');
select is_empty($$ delete from public.service_categories where id = tests.id('category_b1') returning id $$, 'owner A cannot delete a company B category');
select throws_ok(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "Hair", "ar": ""}') $$,
  '23514', null, 'a blank Arabic category name is refused'
);
select throws_ok(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"fr": "Coiffure"}') $$,
  '23514', null, 'category names must be {en, ar} text'
);
-- Services reference a category of their own company only.
select isnt_empty(
  $$ update public.services set category_id = tests.id('category_a1') where id = tests.id('service_a2') returning id $$,
  'owner A can put a company A service in a company A category'
);
select throws_ok(
  $$ update public.services set category_id = tests.id('category_b1') where id = tests.id('service_a1') $$,
  '23503', null, 'owner A cannot put a company A service in a company B category'
);
reset role;
select results_eq(
  $$ select name, deleted_at is null from public.service_categories where id = tests.id('category_b1') $$,
  $$ values ('{"en": "Exterior", "ar": "الخارج"}'::jsonb, true) $$,
  'the company B category is unchanged'
);

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "Nails"}') returning id $$,
  'member A (company staff) can add a category to company A'
);
reset role;

-- owner B --------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select results_eq($$ select id from public.service_categories $$, $$ values (tests.id('category_b1')) $$, 'owner B sees only the company B category');
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.service_categories $$, 'staff without aal2 see no category');
select throws_ok(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_b'), '{"en": "X"}') $$,
  '42501', 'new row violates row-level security policy for table "service_categories"',
  'staff without aal2 cannot add a category'
);
select is_empty($$ update public.service_categories set sort = 9 where id = tests.id('category_b1') returning id $$, 'staff without aal2 cannot update a category');
select is_empty($$ delete from public.service_categories where id = tests.id('category_b1') returning id $$, 'staff without aal2 cannot delete a category');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.service_categories), :'category_count'::bigint + 2, 'staff with aal2 see every category');
select isnt_empty(
  $$ insert into public.service_categories (company_id, name) values (tests.id('company_b'), '{"en": "Interior", "ar": "الداخل"}') returning id $$,
  'staff with aal2 can add a category to company B'
);
select isnt_empty($$ update public.service_categories set sort = 9 where id = tests.id('category_b1') returning id $$, 'staff with aal2 can update a company B category');
select isnt_empty($$ delete from public.service_categories where id = tests.id('category_b1') returning id $$, 'staff with aal2 can hard-delete a category');
reset role;
select results_eq(
  $$ select category_id, company_id from public.services where id = tests.id('service_b1') $$,
  $$ values (null::uuid, tests.id('company_b')) $$,
  'deleting a category clears it from its services and keeps their company'
);

-- The secret key reads the catalog (builds) and writes nothing directly ------------------------
select tests.act_as_service();
select ok((select count(*) from public.service_categories) >= 3, 'service_role reads categories');
select throws_ok($$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "X"}') $$, '42501', 'permission denied for table service_categories', 'service_role cannot insert categories');
select throws_ok($$ update public.service_categories set sort = 1 $$, '42501', 'permission denied for table service_categories', 'service_role cannot update categories');
select throws_ok($$ delete from public.service_categories $$, '42501', 'permission denied for table service_categories', 'service_role cannot delete categories (the purge is a function)');
reset role;

select ok(
  (select updated_at = now() from public.service_categories where id = tests.id('category_a1')),
  'updated_at is set on update'
);

select * from finish();
rollback;
