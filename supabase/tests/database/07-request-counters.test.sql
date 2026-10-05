-- private.request_counters: no API role reaches it, for any operation. Only its owner does,
-- through submit_request. (The schema is also not exposed by the Data API: config.toml.)
begin;
\ir _helpers.psql

select plan(21);

-- anon has no usage on schema private at all; service_role has usage (for the check helpers) but
-- no privilege on the table.
select tests.act_as_anon();
select throws_ok($$ select * from private.request_counters $$, '42501', 'permission denied for schema private', 'anon cannot select counters');
select throws_ok($$ insert into private.request_counters (company_id, type, next_value) values (tests.id('company_a'), 'quote', 1) $$, '42501', 'permission denied for schema private', 'anon cannot insert counters');
select throws_ok($$ update private.request_counters set next_value = 1 $$, '42501', 'permission denied for schema private', 'anon cannot update counters');
select throws_ok($$ delete from private.request_counters $$, '42501', 'permission denied for schema private', 'anon cannot delete counters');
reset role;

select tests.act_as_service();
select throws_ok($$ select * from private.request_counters $$, '42501', 'permission denied for table request_counters', 'service_role cannot select counters');
select throws_ok($$ insert into private.request_counters (company_id, type, next_value) values (tests.id('company_a'), 'quote', 1) $$, '42501', 'permission denied for table request_counters', 'service_role cannot insert counters');
select throws_ok($$ update private.request_counters set next_value = 1 $$, '42501', 'permission denied for table request_counters', 'service_role cannot reset a counter');
select throws_ok($$ delete from private.request_counters $$, '42501', 'permission denied for table request_counters', 'service_role cannot delete counters');
reset role;

-- authenticated has usage on private (for the policy helpers) but no privilege on the table.
select tests.act_as(tests.id('owner_a'));
select throws_ok($$ select * from private.request_counters $$, '42501', 'permission denied for table request_counters', 'owner A cannot select counters');
select throws_ok($$ insert into private.request_counters (company_id, type, next_value) values (tests.id('company_b'), 'quote', 1) $$, '42501', 'permission denied for table request_counters', 'owner A cannot insert counters');
select throws_ok($$ update private.request_counters set next_value = 1 where company_id = tests.id('company_b') $$, '42501', 'permission denied for table request_counters', 'owner A cannot reset company B''s counter');
select throws_ok($$ delete from private.request_counters where company_id = tests.id('company_b') $$, '42501', 'permission denied for table request_counters', 'owner A cannot delete company B''s counter');
reset role;

select tests.act_as(tests.id('staff'), 'aal1');
select throws_ok($$ select * from private.request_counters $$, '42501', 'permission denied for table request_counters', 'staff without aal2 cannot select counters');
select throws_ok($$ insert into private.request_counters (company_id, type, next_value) values (tests.id('company_b'), 'enquiry', 1) $$, '42501', 'permission denied for table request_counters', 'staff without aal2 cannot insert counters');
select throws_ok($$ update private.request_counters set next_value = 1 $$, '42501', 'permission denied for table request_counters', 'staff without aal2 cannot update counters');
select throws_ok($$ delete from private.request_counters $$, '42501', 'permission denied for table request_counters', 'staff without aal2 cannot delete counters');
reset role;

-- Deliberately closed to agency staff too: a counter only moves through submit_request.
select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok($$ select * from private.request_counters $$, '42501', 'permission denied for table request_counters', 'staff with aal2 cannot select counters');
select throws_ok($$ insert into private.request_counters (company_id, type, next_value) values (tests.id('company_b'), 'enquiry', 1) $$, '42501', 'permission denied for table request_counters', 'staff with aal2 cannot insert counters');
select throws_ok($$ update private.request_counters set next_value = 1 $$, '42501', 'permission denied for table request_counters', 'staff with aal2 cannot reset counters');
select throws_ok($$ delete from private.request_counters $$, '42501', 'permission denied for table request_counters', 'staff with aal2 cannot delete counters');
reset role;

-- The seed's requests are all test submissions: they are counted on the test sequences only.
select results_eq(
  $$ select company_id, type, is_test, next_value from private.request_counters
     where company_id in (tests.id('company_a'), tests.id('company_b')) order by company_id, type $$,
  $$ values (tests.id('company_a'), 'enquiry'::text, true, 3), (tests.id('company_b'), 'quote'::text, true, 2) $$,
  'the seeded counters are untouched, and only the test sequences exist'
);

select * from finish();
rollback;
