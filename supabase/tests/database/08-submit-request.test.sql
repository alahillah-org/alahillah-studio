-- public.submit_request (P1-04 version): only the secret key (service_role) may call it. The site
-- decides the company. It validates input, numbers requests per company, type and test flag
-- without gaps, and writes the request, its first event and its notifications in one
-- transaction. Real concurrency is tested by scripts/db/submit-request-concurrency.mjs.
begin;
\ir _helpers.psql

select plan(65);

-- Who may call it -----------------------------------------------------------------------------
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
  'public', 'submit_request', array['uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'boolean'],
  'the P0-02 version (company id from the caller) is gone'
);

select tests.act_as_anon();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Anon', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'anon cannot call submit_request'
);
reset role;

select tests.act_as(tests.id('owner_a'));
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Owner', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'an owner cannot call submit_request'
);
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Staff', 'v1', p_phone => '+971500000000') $$,
  '42501', 'permission denied for function submit_request', 'agency staff with aal2 cannot call submit_request'
);
reset role;

-- Numbering (seed: company A test enquiries 1 and 2, company B test quote 1) -------------------
-- The live release is recorded on each request.
insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id)
values ('rel-a-1', tests.id('site_a'), 'production', repeat('a', 40), 0, 1);
update public.sites set live_release_id = 'rel-a-1' where id = tests.id('site_a');
-- The seed's site B is a demo, which only takes test submissions (below). Publish it for now.
update public.sites set mode = 'production' where id = tests.id('site_b');

select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(
       tests.id('site_a'), 'enquiry', 'ar', E'\u00a0 Layla Hassan \u3000', 'v1',
       p_email => ' Layla@Example.TEST ', p_message => E' Hello\r\nSecond line ', p_marketing_opt_in => true) $$,
  $$ values (1) $$,
  'the first real company A enquiry is number 1: the seed''s test enquiries don''t count'
);
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  $$ values (1) $$,
  'quotes are numbered separately from enquiries'
);
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'Sara', 'v1', p_phone => '+971500000002') $$,
  $$ values (1) $$,
  'company B has its own enquiry numbers'
);
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Demo Visitor', 'v1', p_phone => '+971500000009', p_is_test => true) $$,
  $$ values (3) $$,
  'a test enquiry continues the test sequence (after the seed''s 1 and 2)'
);
reset role;

select results_eq(
  $$ select status, locale, customer_name, email, phone, message, consent_text_version, consent_at is not null,
       is_test, site_id, release_id, marketing_opt_in
     from public.requests
     where id = tests.request_id(tests.id('company_a'), 'enquiry', 1, false) $$,
  $$ values ('new'::text, 'ar'::text, 'Layla Hassan'::text, 'layla@example.test'::text, null::text,
       E'Hello\nSecond line'::text, 'v1'::text, true, false, tests.id('site_a'), 'rel-a-1'::text, true) $$,
  'the request is stored trimmed (Unicode spaces too) and normalised, with its site, live release, consent and opt-in'
);
select results_eq(
  $$ select e.from_status, e.to_status, e.actor_id, e.company_id
     from public.request_events e
     where e.request_id = tests.request_id(tests.id('company_a'), 'enquiry', 1, false) $$,
  $$ values (null::text, 'new'::text, null::uuid, tests.id('company_a')) $$,
  'exactly one first event: to new, by nobody (the visitor)'
);
select results_eq(
  $$ select is_test, next_value from private.request_counters
     where company_id = tests.id('company_a') and type = 'enquiry' order by is_test $$,
  $$ values (false, 2), (true, 4) $$,
  'company A has a real enquiry counter at 2 and a test one at 4'
);

-- Notifications ------------------------------------------------------------------------------------
select results_eq(
  $$ select template, recipient, locale, payload, is_test, status, attempts
     from private.notification_outbox
     where request_id = tests.request_id(tests.id('company_a'), 'enquiry', 1, false) $$,
  $$ values ('request_received_owner'::text, 'owner-a@example.test'::text, 'en'::text,
       '{"type": "enquiry", "number": 1, "replyTo": null, "companyName": {"en": "Company A", "ar": "شركة أ"}}'::jsonb,
       false, 'pending'::text, 0) $$,
  'a real request queues one email to the company''s owner (not its company staff), in the company language'
);
select results_eq(
  $$ select recipient, locale from private.notification_outbox
     where request_id = tests.request_id(tests.id('company_b'), 'enquiry', 1, false) $$,
  $$ values ('owner-b@example.test'::text, 'ar'::text) $$,
  'company B''s request goes to owner B, in Arabic (company B''s language)'
);
select results_eq(
  $$ select recipient, is_test from private.notification_outbox
     where request_id = tests.request_id(tests.id('company_a'), 'enquiry', 3, true) $$,
  $$ values (null::text, true) $$,
  'a test request queues exactly one notification, flagged as test and with no recipient'
);
select is_empty(
  $$ select o.id
     from private.notification_outbox o
     join public.requests r on r.id = o.request_id
     where r.is_test and (o.recipient is not null or not o.is_test) $$,
  'no test request (seed included) has a notification with a real recipient'
);
select throws_ok(
  $$ insert into private.notification_outbox (company_id, request_id, template, recipient, locale, is_test)
     values (tests.id('company_a'), tests.request_id(tests.id('company_a'), 'enquiry', 3, true),
       'request_received_owner', 'someone@example.test', 'en', true) $$,
  '23514', null, 'the outbox itself refuses a test notification with a recipient'
);

-- A demo site only takes test submissions, whatever the caller passes (plan §19.3, §21) -------
update public.sites set mode = 'demo' where id = tests.id('site_b');
select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'Demo Prospect', 'v1', p_phone => '+971500000003', p_is_test => false) $$,
  $$ values (1) $$,
  'a demo site''s submission with is_test = false gets the first test number, not a real one'
);
reset role;
select results_eq(
  $$ select r.is_test, o.is_test, o.recipient
     from public.requests r
     join private.notification_outbox o on o.request_id = r.id
     where r.customer_name = 'Demo Prospect' $$,
  $$ values (true, true, null::text) $$,
  'it is stored as a test request and queues one notification without an address'
);
select is(
  (select next_value from private.request_counters
   where company_id = tests.id('company_b') and type = 'enquiry' and not is_test),
  2, 'company B''s real enquiry numbers did not move'
);

-- Owner alerts go only to confirmed, unbanned addresses -----------------------------------------
update public.sites set mode = 'production' where id = tests.id('site_b');
update auth.users set email_confirmed_at = null where id = tests.id('owner_b');
select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'Unconfirmed Owner', 'v1', p_phone => '+971500000004') $$,
  $$ values (2) $$,
  'a real request is still accepted when no owner has a confirmed address'
);
reset role;
select is_empty(
  $$ select o.id from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Unconfirmed Owner' $$,
  'an owner whose address was never confirmed gets no alert'
);
update auth.users set email_confirmed_at = now(), banned_until = now() + interval '1 day' where id = tests.id('owner_b');
select tests.act_as_service();
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'Banned Owner', 'v1', p_phone => '+971500000005') $$,
  'a real request is accepted while the only owner is banned'
);
reset role;
select is_empty(
  $$ select o.id from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Banned Owner' $$,
  'a banned owner gets no alert'
);
update auth.users set banned_until = null where id = tests.id('owner_b');

-- Validation: every bad input raises 22023 before the counter moves --------------------------
select tests.act_as_service();
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'booking', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid type', 'rejects an unknown type');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), null, 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid type', 'rejects a missing type');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'fr', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid locale', 'rejects an unknown locale');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', E' \u00a0\u2003 ', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a name of Unicode spaces only');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', repeat('x', 121), 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a name over 120 characters');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', E'Line\nBreak', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a line break in the name');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', E'Ali\u200bce', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a zero-width space in the name');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', E'Eve\u202elive', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a bidi override in the name');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', E'\u200fAhmed', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid customer_name', 'rejects a direction mark in the name');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => 'call me') $$,
  '22023', 'submit_request: invalid phone', 'rejects a malformed phone');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => E'+٩٧١٥٠٠٠٠٠٠٠') $$,
  '22023', 'submit_request: invalid phone', 'rejects Arabic-Indic digits in the phone (stored as 0-9 only)');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_email => 'not-an-email') $$,
  '22023', 'submit_request: invalid email', 'rejects a malformed email');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_email => E'a@example.test\nBcc: b@example.test') $$,
  '22023', 'submit_request: invalid email', 'rejects a line break in the email (header injection)');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_email => E'a\u200b@example.test') $$,
  '22023', 'submit_request: invalid email', 'rejects a zero-width character in the email');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => ' ', p_email => '') $$,
  '22023', 'submit_request: phone or email required', 'requires a phone or an email');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_message => repeat('x', 2001)) $$,
  '22023', 'submit_request: invalid message', 'rejects a message over 2000 characters');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_message => E'Pay \u202eto\u202c here') $$,
  '22023', 'submit_request: invalid message', 'rejects a bidi override in the message');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_message => E'bell\u0007') $$,
  '22023', 'submit_request: invalid message', 'rejects a control character in the message');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', '', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid consent_text_version', 'requires a consent text version');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v 1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: invalid consent_text_version', 'rejects a consent version that is not a token');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_marketing_opt_in => null) $$,
  '22023', 'submit_request: invalid marketing_opt_in', 'rejects a null marketing opt-in');
select throws_ok($$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000', p_is_test => null) $$,
  '22023', 'submit_request: invalid is_test', 'rejects a null is_test');
select throws_ok($$ select * from public.submit_request(gen_random_uuid(), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown site or inactive company', 'rejects an unknown site');
select throws_ok($$ select * from public.submit_request(null, 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown site or inactive company', 'rejects a missing site');
select throws_ok($$ select * from public.submit_request(tests.id('company_a'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown site or inactive company', 'a company id is not a site id');
reset role;

update public.companies set status = 'suspended' where id = tests.id('company_b');
select tests.act_as_service();
select throws_ok($$ select * from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'X', 'v1', p_phone => '+971500000000') $$,
  '22023', 'submit_request: unknown site or inactive company', 'rejects a suspended company''s site');
reset role;
update public.companies set status = 'active' where id = tests.id('company_b');

select is(
  (select next_value from private.request_counters
   where company_id = tests.id('company_a') and type = 'enquiry' and not is_test),
  2, 'rejected calls did not move the counter'
);

-- Atomicity: a failure after the counter moved rolls the number back ------------------------
-- Inject a fault into the event and the outbox inserts. The triggers are created inside this
-- test's transaction, so they never outlive the test.
create function tests.inject_failure() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_setting('tests.fail_at', true) = tg_table_name then
    raise exception using errcode = 'P0001', message = 'injected failure after the number was taken';
  end if;
  return new;
end;
$$;
create trigger inject_failure before insert on public.request_events
  for each row execute function tests.inject_failure();
create trigger inject_failure before insert on private.notification_outbox
  for each row execute function tests.inject_failure();

select set_config('tests.fail_at', 'request_events', true);
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Fault Injected', 'v1', p_phone => '+971500000000') $$,
  'P0001', 'injected failure after the number was taken', 'a failure at the first event raises'
);
reset role;
select set_config('tests.fail_at', 'notification_outbox', true);
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Fault Injected', 'v1', p_phone => '+971500000000') $$,
  'P0001', 'injected failure after the number was taken', 'a failure at the last step (the outbox) raises'
);
reset role;
select is(
  (select next_value from private.request_counters
   where company_id = tests.id('company_a') and type = 'enquiry' and not is_test),
  2, 'the failed calls gave their numbers back'
);
select is_empty(
  $$ select id from public.requests where customer_name = 'Fault Injected' $$,
  'the failed calls left no request behind'
);

-- The fault also rolls back a brand-new counter row (a company's first request of a type).
select set_config('tests.fail_at', 'request_events', true);
insert into public.companies (id, slug, name) values ('00000000-0000-4000-a000-00000000000c', 'company-c', '{"en": "Company C"}');
insert into public.sites (id, company_id, slug, mode) values ('00000000-0000-4000-e000-00000000000c', '00000000-0000-4000-a000-00000000000c', 'company-c', 'production');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request('00000000-0000-4000-e000-00000000000c', 'enquiry', 'en', 'Fault Injected', 'v1', p_phone => '+971500000000') $$,
  'P0001', 'injected failure after the number was taken', 'a failing first request for a new company raises'
);
reset role;
select is_empty(
  $$ select 1 from private.request_counters where company_id = '00000000-0000-4000-a000-00000000000c' $$,
  'the failed first call left no counter row behind'
);

select set_config('tests.fail_at', 'off', true);
select tests.act_as_service();
select results_eq(
  $$ select request_number from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'After Fault', 'v1', p_phone => '+971500000000') $$,
  $$ values (2) $$,
  'the next successful call gets the next number: no gap'
);
select results_eq(
  $$ select request_number from public.submit_request('00000000-0000-4000-e000-00000000000c', 'enquiry', 'en', 'No Owner Yet', 'v1', p_phone => '+971500000000') $$,
  $$ values (1) $$,
  'a company without owners still takes requests'
);
reset role;
select results_eq(
  $$ select number from public.requests
     where company_id = tests.id('company_a') and type = 'enquiry' and not is_test order by number $$,
  $$ values (1), (2) $$,
  'real company A enquiries are numbered 1..2 with no gap and no duplicate'
);
select is_empty(
  $$ select 1 from private.notification_outbox where company_id = '00000000-0000-4000-a000-00000000000c' $$,
  'a real request for a company without owners queues no notification (nobody to address)'
);

-- A savepoint rollback inside a caller's transaction also gives the number back (the Worker
-- never does this, but it shows the counter is ordinary transactional state).
savepoint before_call;
select tests.act_as_service();
do $$ begin perform public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Rolled Back', 'v1', p_phone => '+971500000000'); end $$;
rollback to savepoint before_call;
reset role;
select is(
  (select next_value from private.request_counters
   where company_id = tests.id('company_a') and type = 'enquiry' and not is_test),
  3, 'a rolled-back call leaves the counter where it was'
);

select * from finish();
rollback;
