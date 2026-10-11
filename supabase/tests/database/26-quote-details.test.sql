-- P1-10 · quote_details and submit_request version 4: a quote records the service the visitor
-- chose (its id while it exists, and its name as it was). Members and agency staff (aal2) read the
-- details of their own requests; nobody writes them directly, not even the secret key; the
-- service must be a visible, not removed service of the site's own company, on quotes only.
begin;
\ir _helpers.psql

select plan(47);

-- Two quotes that name a service, through submit_request as the api Worker calls it: company A
-- (production site, a real request) and company B (demo site, a test request).
select tests.act_as_service();
select set_config('tests.quote_a', (select request_id::text from public.submit_request(
  tests.id('site_a'), 'quote', 'en', 'Quote Customer A', 'privacy-2026-10-06',
  p_phone => '+971500000010', p_service_id => tests.id('service_a1')
)), true);
select set_config('tests.quote_b', (select request_id::text from public.submit_request(
  tests.id('site_b'), 'quote', 'ar', 'Quote Customer B', 'privacy-2026-10-06',
  p_phone => '+971500000011', p_service_id => tests.id('service_b1')
)), true);
reset role;

-- The function ---------------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute'),
  'anon has no EXECUTE on submit_request'
);
select ok(
  not has_function_privilege('authenticated', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute'),
  'authenticated has no EXECUTE on submit_request'
);
select ok(
  has_function_privilege('service_role', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute'),
  'service_role has EXECUTE on submit_request'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p
   where p.oid = 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)'::regprocedure),
  'submit_request is security definer with an empty search_path'
);
select hasnt_function(
  'public', 'submit_request',
  array['uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'boolean', 'boolean'],
  'version 3 (without p_service_id) is gone, so no caller can skip the new checks'
);

-- What it records ------------------------------------------------------------------------------
select results_eq(
  $$ select d.company_id, d.service_id, d.service_name from public.quote_details d where d.request_id = current_setting('tests.quote_a')::uuid $$,
  $$ values (tests.id('company_a'), tests.id('service_a1'), '{"en": "Haircut", "ar": "قص الشعر"}'::jsonb) $$,
  'a quote records the chosen service and a copy of its name'
);
select is(
  (select type from public.requests where id = current_setting('tests.quote_a')::uuid),
  'quote',
  'the request itself is the quote'
);
select is(
  (select count(*) from public.quote_details where company_id = tests.id('company_b')),
  1::bigint,
  'company B''s quote has its details too'
);

select tests.act_as_service();
select set_config('tests.no_service', (select request_id::text from public.submit_request(
  tests.id('site_a'), 'quote', 'en', 'Not Sure', 'privacy-2026-10-06', p_phone => '+971500000012'
)), true);
reset role;
select is_empty(
  $$ select 1 from public.quote_details where request_id = current_setting('tests.no_service')::uuid $$,
  'a quote without a service ("not sure") has no details row'
);

-- The name stays what the visitor saw.
update public.services set name = '{"en": "Haircut and wash", "ar": "قص وغسيل"}' where id = tests.id('service_a1');
select is(
  (select service_name ->> 'en' from public.quote_details where request_id = current_setting('tests.quote_a')::uuid),
  'Haircut',
  'renaming the service later doesn''t change a past request'
);

-- Which services it accepts --------------------------------------------------------------------
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1',
       p_phone => '+971500000013', p_service_id => tests.id('service_a1')) $$,
  '22023', 'submit_request: invalid service_id', 'an enquiry cannot name a service'
);
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'X', 'v1',
       p_phone => '+971500000013', p_service_id => tests.id('service_b1')) $$,
  '22023', 'submit_request: invalid service_id', 'a quote on site A cannot name a company B service'
);
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'X', 'v1',
       p_phone => '+971500000013', p_service_id => '00000000-0000-4000-d000-0000000000ff') $$,
  '22023', 'submit_request: invalid service_id', 'a quote cannot name a service that doesn''t exist'
);
reset role;
update public.services set visible = false where id = tests.id('service_a2');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'X', 'v1',
       p_phone => '+971500000013', p_service_id => tests.id('service_a2')) $$,
  '22023', 'submit_request: invalid service_id', 'a quote cannot name a hidden service'
);
reset role;
update public.services set visible = true, deleted_at = now() where id = tests.id('service_a2');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'X', 'v1',
       p_phone => '+971500000013', p_service_id => tests.id('service_a2')) $$,
  '22023', 'submit_request: invalid service_id', 'a quote cannot name a removed service'
);
reset role;
-- A refused request leaves no gap in the numbers.
select tests.act_as_service();
select set_config('tests.next_quote', (select request_number::text from public.submit_request(
  tests.id('site_a'), 'quote', 'en', 'Next', 'v1', p_phone => '+971500000014'
)), true);
reset role;
select is(
  current_setting('tests.next_quote')::integer,
  (select number + 1 from public.requests where id = current_setting('tests.no_service')::uuid),
  'refused requests take no number'
);

-- anon -------------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select * from public.quote_details $$, '42501', 'permission denied for table quote_details', 'anon cannot select quote_details');
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), '{"en": "x"}') $$,
  '42501', 'permission denied for table quote_details', 'anon cannot insert quote_details'
);
select throws_ok($$ update public.quote_details set service_name = '{"en": "x"}' $$, '42501', 'permission denied for table quote_details', 'anon cannot update quote_details');
select throws_ok($$ delete from public.quote_details $$, '42501', 'permission denied for table quote_details', 'anon cannot delete quote_details');
reset role;

-- owner A ----------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq(
  $$ select request_id from public.quote_details $$,
  $$ values (current_setting('tests.quote_a')::uuid) $$,
  'owner A sees the details of company A quotes only'
);
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), '{"en": "Forged"}') $$,
  '42501', 'permission denied for table quote_details', 'owner A cannot add details to a company A request'
);
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.quote_b')::uuid, tests.id('company_b'), '{"en": "Forged"}') $$,
  '42501', 'permission denied for table quote_details', 'owner A cannot add details to a company B request'
);
select throws_ok(
  $$ update public.quote_details set service_name = '{"en": "Changed"}' $$,
  '42501', 'permission denied for table quote_details', 'owner A cannot change details (they are a record)'
);
select throws_ok($$ delete from public.quote_details $$, '42501', 'permission denied for table quote_details', 'owner A cannot delete details');
reset role;

-- company staff of A (member, not owner) ---------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select results_eq(
  $$ select request_id from public.quote_details $$,
  $$ values (current_setting('tests.quote_a')::uuid) $$,
  'company A staff see company A details only'
);
reset role;

-- owner B ----------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select results_eq(
  $$ select request_id from public.quote_details $$,
  $$ values (current_setting('tests.quote_b')::uuid) $$,
  'owner B sees the details of company B quotes only'
);
select is_empty(
  $$ select 1 from public.quote_details where company_id = tests.id('company_a') $$,
  'owner B sees nothing of company A'
);
reset role;

-- agency staff without aal2 ----------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select 1 from public.quote_details $$, 'staff without aal2 see no details');
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), '{"en": "x"}') $$,
  '42501', 'permission denied for table quote_details', 'staff without aal2 cannot insert details'
);
reset role;

-- agency staff with aal2 -------------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.quote_details), 2::bigint, 'staff with aal2 see every company''s details');
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), '{"en": "x"}') $$,
  '42501', 'permission denied for table quote_details', 'staff with aal2 cannot insert details either'
);
select throws_ok(
  $$ update public.quote_details set service_name = '{"en": "x"}' $$,
  '42501', 'permission denied for table quote_details', 'staff with aal2 cannot change details'
);
select throws_ok($$ delete from public.quote_details $$, '42501', 'permission denied for table quote_details', 'staff with aal2 cannot delete details directly');
-- Deleting the request (personal-data erasure) takes its details with it.
select lives_ok($$ delete from public.requests where id = current_setting('tests.quote_b')::uuid $$, 'staff with aal2 delete company B''s quote');
select is((select count(*) from public.quote_details), 1::bigint, 'its details went with it');
reset role;

-- The secret key -----------------------------------------------------------------------------------
select tests.act_as_service();
select is(
  (select count(*) from public.quote_details),
  1::bigint,
  'the secret key reads details (for notifications)'
);
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), '{"en": "x"}') $$,
  '42501', 'permission denied for table quote_details', 'the secret key cannot insert details (submit_request only)'
);
select throws_ok(
  $$ update public.quote_details set service_name = '{"en": "x"}' $$,
  '42501', 'permission denied for table quote_details', 'the secret key cannot change details'
);
select throws_ok($$ delete from public.quote_details $$, '42501', 'permission denied for table quote_details', 'the secret key cannot delete details');
reset role;

-- Integrity ----------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), tests.id('service_b1'), '{"en": "x"}') $$,
  '23503', null,
  'details cannot point at another company''s service, even written by the owner of the table'
);
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_b'), '{"en": "x"}') $$,
  '23503', null,
  'details cannot claim another company than their request''s'
);
select throws_ok(
  $$ insert into public.quote_details (request_id, company_id, service_name)
     values (current_setting('tests.no_service')::uuid, tests.id('company_a'), '{"fr": "x"}') $$,
  '23514', null,
  'the copied name is {en, ar} text'
);
-- The purge deletes a removed service for good: the details keep the name, lose the link.
delete from public.services where id = tests.id('service_a1');
select results_eq(
  $$ select service_id, service_name ->> 'en' from public.quote_details where request_id = current_setting('tests.quote_a')::uuid $$,
  $$ values (null::uuid, 'Haircut') $$,
  'a deleted service leaves its name on past quotes'
);
select col_is_pk('public', 'quote_details', 'request_id', 'one details row per request');
select has_index('public', 'quote_details', 'quote_details_company_id_idx', 'company_id is indexed');
select is(
  (select relrowsecurity from pg_class where oid = 'public.quote_details'::regclass),
  true,
  'RLS is on'
);

select * from finish();
rollback;
