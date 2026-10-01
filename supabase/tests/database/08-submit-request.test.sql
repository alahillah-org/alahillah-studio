-- public.submit_request: only the secret key (service_role) may call it; it validates input,
-- numbers requests per company and type without gaps, and writes the request and its first
-- event in one transaction. Real concurrency is tested by scripts/db/submit-request-concurrency.mjs.
begin;
\ir _helpers.psql

select plan(36);

-- Who may call it -----------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean)', 'execute'),
  'anon has no EXECUTE on submit_request'
);
select ok(
  not has_function_privilege('authenticated', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean)', 'execute'),
  'authenticated has no EXECUTE on submit_request'
);
select ok(
  has_function_privilege('service_role', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean)', 'execute'),
  'service_role has EXECUTE on submit_request'
);
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p
   where p.oid = 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean)'::regprocedure),
  'submit_request is security definer with an empty search_path'
);

select tests.act_as_anon();
select throws_ok(
  $$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'Anon', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'anon cannot call submit_request'
);
reset role;

select tests.act_as(tests.id('owner_a'));
select throws_ok(
  $$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'Owner', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'an owner cannot call submit_request'
);
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok(
  $$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'Staff', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'agency staff with aal2 cannot call submit_request'
);
reset role;

-- Numbering (seed: company A enquiries 1 and 2, company B quote 1) ----------------------------
select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(
       tests.id('company_a'), 'enquiry', 'ar', '  Layla Hassan  ', 'v1',
       p_email => ' Layla@Example.TEST ', p_message => ' Hello ') $$,
  $$ values (3) $$,
  'the next company A enquiry is number 3'
);
select results_eq(
  $$ select request_number from public.submit_request(tests.id('company_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  $$ values (1) $$,
  'quotes are numbered separately from enquiries'
);
select results_eq(
  $$ select request_number from public.submit_request(tests.id('company_b'), 'enquiry', 'en', 'Sara', 'v1', p_phone => '+971500000002') $$,
  $$ values (1) $$,
  'company B has its own enquiry numbers'
);
reset role;

select results_eq(
  $$ select status, locale, customer_name, email, phone, message, consent_text_version, consent_at is not null, is_test
     from public.requests where company_id = tests.id('company_a') and type = 'enquiry' and number = 3 $$,
  $$ values ('new'::text, 'ar'::text, 'Layla Hassan'::text, 'layla@example.test'::text, null::text, 'Hello'::text, 'v1'::text, true, false) $$,
  'the request is stored trimmed and normalised, with consent time and status new'
);
select results_eq(
  $$ select e.from_status, e.to_status, e.actor_id, e.company_id
     from public.request_events e
     where e.request_id = tests.request_id(tests.id('company_a'), 'enquiry', 3) $$,
  $$ values (null::text, 'new'::text, null::uuid, tests.id('company_a')) $$,
  'exactly one first event: to new, by nobody (the visitor)'
);
select is(
  (select next_value from private.request_counters where company_id = tests.id('company_a') and type = 'enquiry'),
  4, 'the company A enquiry counter moved to 4'
);

-- Validation: every bad input raises 22023 before the counter moves --------------------------
select tests.act_as_service();
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'booking', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid type', 'rejects an unknown type');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), null, 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid type', 'rejects a missing type');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'fr', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid locale', 'rejects an unknown locale');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', '   ', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a blank name');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', repeat('x', 121), 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a name over 120 characters');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_phone => 'call me') $$,
  '22023', 'submit_request: invalid phone', 'rejects a malformed phone');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_email => 'not-an-email') $$,
  '22023', 'submit_request: invalid email', 'rejects a malformed email');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_phone => ' ', p_email => '') $$,
  '22023', 'submit_request: phone or email required', 'requires a phone or an email');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_message => repeat('x', 2001)) $$,
  '22023', 'submit_request: invalid message', 'rejects a message over 2000 characters');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', '', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid consent_text_version', 'requires a consent text version');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_is_test => null) $$,
  '22023', 'submit_request: invalid is_test', 'rejects a null is_test');
select throws_ok($$ select * from public.submit_request(gen_random_uuid(), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown or inactive company', 'rejects an unknown company');
select throws_ok($$ select * from public.submit_request(null, 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown or inactive company', 'rejects a missing company');
reset role;

update public.companies set status = 'suspended' where id = tests.id('company_b');
select tests.act_as_service();
select throws_ok($$ select * from public.submit_request(tests.id('company_b'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown or inactive company', 'rejects a suspended company');
reset role;
update public.companies set status = 'active' where id = tests.id('company_b');

select is(
  (select next_value from private.request_counters where company_id = tests.id('company_a') and type = 'enquiry'),
  4, 'rejected calls did not move the counter'
);

-- Atomicity: a failure after the counter moved rolls the number back ------------------------
-- Inject a fault into the last step (the first event). The trigger is created inside this
-- test's transaction, so it never outlives the test.
create function tests.fail_first_event() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('tests.fail_first_event', true) = 'on' then
    raise exception using errcode = 'P0001', message = 'injected failure after the number was taken';
  end if;
  return new;
end;
$$;
create trigger fail_first_event before insert on public.request_events
  for each row execute function tests.fail_first_event();

select set_config('tests.fail_first_event', 'on', true);
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'Fault Injected', 'v1', p_phone => '+971500000000') $$,
  'P0001', 'injected failure after the number was taken', 'a failure after numbering raises'
);
reset role;
select is(
  (select next_value from private.request_counters where company_id = tests.id('company_a') and type = 'enquiry'),
  4, 'the failed call gave its number back'
);
select is_empty(
  $$ select id from public.requests where customer_name = 'Fault Injected' $$,
  'the failed call left no request behind'
);

-- The fault also rolls back a brand-new counter row (a company's first request of a type).
insert into public.companies (id, slug, name) values ('00000000-0000-4000-a000-00000000000c', 'company-c', '{"en": "Company C"}');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request('00000000-0000-4000-a000-00000000000c', 'enquiry', 'en', 'Fault Injected', 'v1', p_phone => '+971500000000') $$,
  'P0001', 'injected failure after the number was taken', 'a failing first request for a new company raises'
);
reset role;
select is_empty(
  $$ select 1 from private.request_counters where company_id = '00000000-0000-4000-a000-00000000000c' $$,
  'the failed first call left no counter row behind'
);

select set_config('tests.fail_first_event', 'off', true);
select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'After Fault', 'v1', p_phone => '+971500000000') $$,
  $$ values (4) $$,
  'the next successful call gets the next number: no gap'
);
reset role;
select results_eq(
  $$ select number from public.requests where company_id = tests.id('company_a') and type = 'enquiry' order by number $$,
  $$ values (1), (2), (3), (4) $$,
  'company A enquiries are numbered 1..4 with no gap and no duplicate'
);

-- A savepoint rollback inside a caller's transaction also gives the number back (the Worker
-- never does this, but it shows the counter is ordinary transactional state).
savepoint before_call;
select tests.act_as_service();
do $$ begin perform public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'Rolled Back', 'v1', p_phone => '+971500000000'); end $$;
rollback to savepoint before_call;
reset role;
select is(
  (select next_value from private.request_counters where company_id = tests.id('company_a') and type = 'enquiry'),
  5, 'a rolled-back call leaves the counter where it was'
);

select * from finish();
rollback;
