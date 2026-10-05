-- companies: members read their own company; agency staff with aal2 manage all; anon nothing.
begin;
\ir _helpers.psql

select plan(26);

-- Ground truth, read as postgres (bypasses RLS). Other local data may exist besides the seed.
select count(*) as company_count from public.companies \gset

-- anon: no grant at all -----------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.companies $$, '42501', 'permission denied for table companies', 'anon cannot select companies');
select throws_ok($$ insert into public.companies (slug, name) values ('anon-co', '{"en": "X"}') $$, '42501', 'permission denied for table companies', 'anon cannot insert companies');
select throws_ok($$ update public.companies set status = 'suspended' $$, '42501', 'permission denied for table companies', 'anon cannot update companies');
select throws_ok($$ delete from public.companies $$, '42501', 'permission denied for table companies', 'anon cannot delete companies');
reset role;

-- owner A: own company only, read-only -------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq($$ select id from public.companies $$, $$ values (tests.id('company_a')) $$, 'owner A sees only company A');
select throws_ok($$ insert into public.companies (slug, name) values ('owner-co', '{"en": "X"}') $$, '42501', 'new row violates row-level security policy for table "companies"', 'owner A cannot create a company');
select is_empty($$ update public.companies set status = 'suspended' where id = tests.id('company_b') returning id $$, 'owner A cannot update company B');
select is_empty($$ update public.companies set name = '{"en": "Mine"}' where id = tests.id('company_a') returning id $$, 'owner A cannot update company A either (agency-managed)');
select is_empty($$ delete from public.companies where id = tests.id('company_b') returning id $$, 'owner A cannot delete company B');
select throws_ok($$ update public.companies set id = gen_random_uuid() where id = tests.id('company_a') $$, '42501', 'permission denied for table companies', 'the id column is not updatable by anyone signed in');
reset role;
select results_eq(
  $$ select status, name from public.companies where id = tests.id('company_b') $$,
  $$ values ('active'::text, '{"en": "Company B", "ar": "شركة ب"}'::jsonb) $$,
  'company B is unchanged'
);

-- member A (company staff role): same read access as the owner -------------------------------
select tests.act_as(tests.id('member_a'));
select results_eq($$ select id from public.companies $$, $$ values (tests.id('company_a')) $$, 'member A (company staff) sees only company A');
reset role;

-- An aal2 session alone is not agency staff ---------------------------------------------------
select tests.act_as(tests.id('owner_a'), 'aal2');
select results_eq($$ select id from public.companies $$, $$ values (tests.id('company_a')) $$, 'owner A with aal2 still sees only company A');
reset role;

-- agency staff without aal2: nothing ---------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.companies $$, 'staff without aal2 see no company');
select throws_ok($$ insert into public.companies (slug, name) values ('aal1-co', '{"en": "X"}') $$, '42501', 'new row violates row-level security policy for table "companies"', 'staff without aal2 cannot create a company');
select is_empty($$ update public.companies set status = 'suspended' where id = tests.id('company_b') returning id $$, 'staff without aal2 cannot update company B');
select is_empty($$ delete from public.companies where id = tests.id('company_b') returning id $$, 'staff without aal2 cannot delete company B');
reset role;

-- agency staff with aal2: everything ---------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.companies), :'company_count'::bigint, 'staff with aal2 see every company');
select isnt_empty($$ insert into public.companies (slug, name) values ('company-c', '{"en": "Company C", "ar": "شركة ج"}') returning id $$, 'staff with aal2 can create a company');
select isnt_empty($$ update public.companies set status = 'suspended' where id = tests.id('company_b') returning id $$, 'staff with aal2 can update company B');
select isnt_empty($$ delete from public.companies where slug = 'company-c' returning id $$, 'staff with aal2 can delete a company');
-- Localized names: every present language non-blank, at most 200 characters (P1-04).
select throws_ok(
  $$ insert into public.companies (slug, name) values ('blank-ar', '{"en": "Company D", "ar": "  "}') $$,
  '23514', null, 'a blank Arabic company name is refused (it would render empty instead of hiding)'
);
select throws_ok(
  $$ insert into public.companies (slug, name) values ('long-name', jsonb_build_object('en', repeat('x', 201))) $$,
  '23514', null, 'a company name over 200 characters is refused'
);
reset role;
select is((select status from public.companies where id = tests.id('company_b')), 'suspended', 'the staff update reached company B');

-- The secret key (service_role) bypasses RLS but still needs its grants ------------------------
select tests.act_as_service();
select is((select count(*) from public.companies), :'company_count'::bigint, 'service_role reads every company');
select throws_ok($$ truncate public.companies cascade $$, '42501', 'permission denied for table companies', 'service_role cannot truncate');
reset role;

select * from finish();
rollback;
