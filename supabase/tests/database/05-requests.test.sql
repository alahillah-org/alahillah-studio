-- requests: members and agency staff (aal2) read requests and change their status; only
-- agency staff delete; nobody inserts directly (submit_request only); anon nothing.
begin;
\ir _helpers.psql

select plan(26);

select count(*) as request_count from public.requests \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.requests $$, '42501', 'permission denied for table requests', 'anon cannot select requests');
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_a'), 'enquiry', 999, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '42501', 'permission denied for table requests', 'anon cannot insert requests'
);
select throws_ok($$ update public.requests set status = 'closed' $$, '42501', 'permission denied for table requests', 'anon cannot update requests');
select throws_ok($$ delete from public.requests $$, '42501', 'permission denied for table requests', 'anon cannot delete requests');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq(
  $$ select company_id, number from public.requests order by number $$,
  $$ values (tests.id('company_a'), 1), (tests.id('company_a'), 2) $$,
  'owner A sees only company A requests'
);
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_a'), 'enquiry', 999, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '42501', 'permission denied for table requests', 'owner A cannot insert a request directly'
);
select isnt_empty(
  $$ update public.requests set status = 'contacted' where id = tests.request_id(tests.id('company_a'), 'enquiry', 1) returning id $$,
  'owner A can change the status of a company A request'
);
select is_empty(
  $$ update public.requests set status = 'closed' where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$,
  'owner A cannot change the status of a company B request'
);
select throws_ok(
  $$ update public.requests set number = 99 where id = tests.request_id(tests.id('company_a'), 'enquiry', 1) $$,
  '42501', 'permission denied for table requests', 'owner A cannot renumber a request (only status is updatable)'
);
select throws_ok(
  $$ update public.requests set company_id = tests.id('company_b') where id = tests.request_id(tests.id('company_a'), 'enquiry', 1) $$,
  '42501', 'permission denied for table requests', 'owner A cannot move a request to company B'
);
select is_empty($$ delete from public.requests where id = tests.request_id(tests.id('company_a'), 'enquiry', 2) returning id $$, 'owner A cannot delete a company A request (agency staff only)');
select is_empty($$ delete from public.requests where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$, 'owner A cannot delete a company B request');
reset role;
select is(
  (select status from public.requests where id = tests.request_id(tests.id('company_b'), 'quote', 1)),
  'new', 'the company B request is unchanged'
);

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ update public.requests set status = 'closed' where id = tests.request_id(tests.id('company_a'), 'enquiry', 2) returning id $$,
  'member A (company staff) can change the status of a company A request'
);
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.requests $$, 'staff without aal2 see no request');
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_b'), 'quote', 999, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '42501', 'permission denied for table requests', 'staff without aal2 cannot insert a request'
);
select is_empty($$ update public.requests set status = 'closed' where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$, 'staff without aal2 cannot update a request');
select is_empty($$ delete from public.requests where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$, 'staff without aal2 cannot delete a request');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.requests), :'request_count'::bigint, 'staff with aal2 see every request');
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_b'), 'quote', 999, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '42501', 'permission denied for table requests', 'staff with aal2 cannot insert a request directly (submit_request only)'
);
select isnt_empty(
  $$ update public.requests set status = 'contacted' where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$,
  'staff with aal2 can change the status of a company B request'
);
select isnt_empty(
  $$ delete from public.requests where id = tests.request_id(tests.id('company_b'), 'quote', 1) returning id $$,
  'staff with aal2 can delete a request (erasure)'
);
reset role;
select is(
  (select count(*) from public.request_events where company_id = tests.id('company_b')),
  0::bigint, 'deleting a request also deletes its events'
);

-- The secret key cannot insert requests either: numbers only come from the counter.
select tests.act_as_service();
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_a'), 'enquiry', 999, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '42501', 'permission denied for table requests', 'service_role cannot insert a request directly'
);
reset role;

-- A duplicate number is impossible even for postgres (backstop behind the counter).
select throws_ok(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_a'), 'enquiry', 1, 'en', 'X', '+971500000000', now(), 'v1') $$,
  '23505', null, 'the same number twice for one company and type is rejected'
);
select isnt_empty(
  $$ insert into public.requests (company_id, type, number, locale, customer_name, phone, consent_at, consent_text_version)
     values (tests.id('company_a'), 'quote', 1, 'en', 'X', '+971500000000', now(), 'v1') returning id $$,
  'the same number is fine for another type'
);

select * from finish();
rollback;
