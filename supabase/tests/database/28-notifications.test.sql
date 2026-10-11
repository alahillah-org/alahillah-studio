-- P1-13 · Email notifications: who may call the outbox functions, the visitor's confirmation
-- queued by submit_request, the dispatcher's claim (lease, attempts, batch size), the outcome of
-- an attempt, the settings publish mirrors, and bounces from the webhook. Times are relative to
-- now(), which is fixed inside the test's transaction.
begin;
\ir _helpers.psql

select plan(69);

-- The seed's test requests queued rows: start from an empty outbox.
delete from private.notification_outbox;

-- Who may call the new functions -------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select * from public.claim_due_notifications(10, 6) $$, '42501', 'permission denied for function claim_due_notifications', 'anon cannot claim notifications');
select throws_ok($$ select public.mark_notification_sent(gen_random_uuid(), 'x') $$, '42501', 'permission denied for function mark_notification_sent', 'anon cannot mark a notification sent');
select throws_ok($$ select public.mark_notification_failed(gen_random_uuid(), 'x', null) $$, '42501', 'permission denied for function mark_notification_failed', 'anon cannot mark a notification failed');
select throws_ok($$ select * from public.record_email_bounce('e', 'm', 'bounce') $$, '42501', 'permission denied for function record_email_bounce', 'anon cannot record a bounce');
reset role;

select tests.act_as(tests.id('owner_a'));
select throws_ok($$ select * from public.claim_due_notifications(10, 6) $$, '42501', 'permission denied for function claim_due_notifications', 'an owner cannot claim notifications');
select throws_ok($$ select public.mark_notification_sent(gen_random_uuid(), 'x') $$, '42501', 'permission denied for function mark_notification_sent', 'an owner cannot mark a notification sent');
select throws_ok($$ select public.mark_notification_failed(gen_random_uuid(), 'x', null) $$, '42501', 'permission denied for function mark_notification_failed', 'an owner cannot mark a notification failed');
select throws_ok($$ select * from public.record_email_bounce('e', 'm', 'bounce') $$, '42501', 'permission denied for function record_email_bounce', 'an owner cannot record a bounce');
select throws_ok($$ select notify_visitor, reply_to_email from public.sites $$, '42501', 'permission denied for table sites', 'an owner cannot read the notification settings');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok($$ select * from public.claim_due_notifications(10, 6) $$, '42501', 'permission denied for function claim_due_notifications', 'agency staff cannot claim notifications');
select throws_ok($$ select * from public.record_email_bounce('e', 'm', 'bounce') $$, '42501', 'permission denied for function record_email_bounce', 'agency staff cannot record a bounce');
reset role;

-- Site settings ----------------------------------------------------------------------------------
select throws_ok(
  $$ update public.sites set notify_visitor = true where id = tests.id('site_a') $$,
  '23514', null, 'confirmations need a business address to reply to'
);
select throws_ok(
  $$ update public.sites set reply_to_email = 'not an address' where id = tests.id('site_a') $$,
  '23514', null, 'the reply-to address must look like one'
);
select throws_ok(
  $$ update public.sites set reply_to_email = 'Info@Company-A.example.test' where id = tests.id('site_a') $$,
  '23514', null, 'the reply-to address is stored in lower case'
);

-- submit_request: the visitor's confirmation --------------------------------------------------------
select tests.act_as_service();
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'ar', 'Visitor Off', 'v1', p_email => 'visitor-off@example.test') $$,
  'a real request with an address, on a site without confirmations'
);
reset role;
select results_eq(
  $$ select o.template from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Visitor Off' $$,
  $$ values ('request_received_owner'::text) $$,
  'without confirmations only the owner is told'
);

update public.sites
set notify_visitor = true, reply_to_email = 'info@company-a.example.test'
where id = tests.id('site_a');

select tests.act_as_service();
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'ar', 'Visitor On', 'v1',
       p_email => 'Visitor-On@Example.test', p_phone => '+971500000010', p_service_id => tests.id('service_a1')) $$,
  'a real quote with an address, on a site with confirmations'
);
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Phone Only', 'v1', p_phone => '+971500000011') $$,
  'a real request without an address'
);
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Test Visitor', 'v1', p_email => 'test-visitor@example.test', p_is_test => true) $$,
  'a test request with an address'
);
reset role;
select results_eq(
  $$ select o.template, o.recipient, o.locale, o.is_test
     from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Visitor On' order by o.template $$,
  $$ values ('request_received_owner'::text, 'owner-a@example.test'::text, 'en'::text, false),
            ('request_received_visitor'::text, 'visitor-on@example.test'::text, 'ar'::text, false) $$,
  'the owner is told in the company language, the visitor is confirmed in theirs, at the lower-case address'
);
select results_eq(
  $$ select distinct o.payload -> 'companyName', o.payload ->> 'replyTo'
     from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Visitor On' $$,
  $$ values ('{"en": "Company A", "ar": "شركة أ"}'::jsonb, 'info@company-a.example.test'::text) $$,
  'each row keeps the company name and reply-to it was queued with'
);
select results_eq(
  $$ select o.template from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Phone Only' $$,
  $$ values ('request_received_owner'::text) $$,
  'a visitor without an address gets no confirmation'
);
select results_eq(
  $$ select o.template, o.recipient, o.is_test
     from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Test Visitor' order by o.template $$,
  $$ values ('request_received_owner'::text, null::text, true),
            ('request_received_visitor'::text, null::text, true) $$,
  'a test request''s confirmation holds no address either (the dispatcher sends it to the test inbox)'
);
select throws_ok(
  $$ update private.notification_outbox set template = 'request_received_staff' where template = 'request_received_owner' $$,
  '23514', null, 'the outbox holds only the templates the dispatcher knows'
);

-- claim_due_notifications ----------------------------------------------------------------------------
select tests.act_as_service();
select throws_ok($$ select * from public.claim_due_notifications(0, 6) $$, '22023', 'claim_due_notifications: invalid limit', 'the batch has at least one row');
select throws_ok($$ select * from public.claim_due_notifications(51, 6) $$, '22023', 'claim_due_notifications: invalid limit', 'the batch has at most 50 rows');
select throws_ok($$ select * from public.claim_due_notifications(10, 0) $$, '22023', 'claim_due_notifications: invalid max_attempts', 'at least one attempt');
select throws_ok($$ select * from public.claim_due_notifications(10, 6, 5) $$, '22023', 'claim_due_notifications: invalid lease_seconds', 'a lease of at least 30 seconds');
reset role;

-- Six rows are due (Visitor Off 1, Visitor On 2, Phone Only 1, Test Visitor 2). A batch of 2 first.
-- Renamed after the rows were queued: the claim still returns the name they were queued with
-- (checked below), so a retry renders the same bytes.
update public.companies set name = '{"en": "Renamed A", "ar": "أ الجديدة"}' where id = tests.id('company_a');
create temporary table claimed_1 as
select * from public.claim_due_notifications(2, 6);
select is((select count(*) from claimed_1), 2::bigint, 'the batch is at most the limit');
select results_eq(
  $$ select distinct template from claimed_1 $$,
  $$ values ('request_received_owner'::text) $$,
  'owners'' alerts are claimed before visitors'' confirmations'
);

create temporary table claimed_2 as
select * from public.claim_due_notifications(50, 6);
select is((select count(*) from claimed_2), 4::bigint, 'the next run gets the rest, never the rows already claimed');
select is_empty($$ select * from public.claim_due_notifications(50, 6) $$, 'claimed rows are leased: a third run gets nothing');

select results_eq(
  $$ select template, locale, recipient, is_test, attempts, request_type, request_number, request_locale,
       customer_name, customer_phone, customer_email, service_name, company_name, business_email
     from (select * from claimed_1 union all select * from claimed_2) c
     where customer_name = 'Visitor On' order by template $$,
  $$ values
     ('request_received_owner'::text, 'en'::text, 'owner-a@example.test'::text, false, 0, 'quote'::text, 1, 'ar'::text,
      'Visitor On'::text, '+971500000010'::text, 'visitor-on@example.test'::text,
      '{"en": "Haircut", "ar": "قص الشعر"}'::jsonb, '{"en": "Company A", "ar": "شركة أ"}'::jsonb, 'info@company-a.example.test'::text),
     ('request_received_visitor'::text, 'ar'::text, 'visitor-on@example.test'::text, false, 0, 'quote'::text, 1, 'ar'::text,
      'Visitor On'::text, '+971500000010'::text, 'visitor-on@example.test'::text,
      '{"en": "Haircut", "ar": "قص الشعر"}'::jsonb, '{"en": "Company A", "ar": "شركة أ"}'::jsonb, 'info@company-a.example.test'::text) $$,
  'each row comes with what its template needs, and the attempts made before this one'
);
select results_eq(
  $$ select distinct attempts, next_attempt_at from private.notification_outbox $$,
  $$ values (1, now() + interval '120 seconds') $$,
  'claiming counts the attempt and leases the row for 120 seconds'
);

-- A run that stopped mid-send: the lease runs out and the row comes back.
update private.notification_outbox o
set next_attempt_at = now() - interval '1 second'
from public.requests r
where r.id = o.request_id and r.customer_name = 'Phone Only';
select results_eq(
  $$ select customer_name, attempts from public.claim_due_notifications(50, 6) $$,
  $$ values ('Phone Only'::text, 1) $$,
  'a row whose lease ran out is claimed again'
);
-- Its attempts are used up and its last run never reported: it comes back once more, flagged, so
-- the Worker marks it dead and alerts staff instead of sending it.
update private.notification_outbox o
set next_attempt_at = now() - interval '1 second', attempts = 6
from public.requests r
where r.id = o.request_id and r.customer_name = 'Phone Only';
select results_eq(
  $$ select customer_name, attempts, exhausted from public.claim_due_notifications(50, 6) $$,
  $$ values ('Phone Only'::text, 6, true) $$,
  'a row with no attempts left comes back flagged exhausted, never silently dead'
);
select results_eq(
  $$ select o.status from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Phone Only' $$,
  $$ values ('pending'::text) $$,
  'it stays open until the Worker records the outcome'
);

-- mark_notification_sent --------------------------------------------------------------------------
create temporary table ids as
select o.template, o.id, r.customer_name
from private.notification_outbox o join public.requests r on r.id = o.request_id;
grant select on ids to service_role;

select tests.act_as_service();
select throws_ok(
  $$ select public.mark_notification_sent((select id from ids where customer_name = 'Visitor Off'), 'not an id!') $$,
  '22023', 'mark_notification_sent: invalid provider_message_id', 'Resend''s id is checked'
);
select is(
  public.mark_notification_sent((select id from ids where customer_name = 'Visitor Off'), '4ef9a417-02e9-4d39-ad75-9611e0fcc33c'),
  true, 'a claimed row is marked sent'
);
select is(
  public.mark_notification_sent((select id from ids where customer_name = 'Visitor Off'), '4ef9a417-02e9-4d39-ad75-9611e0fcc33c'),
  false, 'marking it again changes nothing'
);
select is(
  public.mark_notification_failed((select id from ids where customer_name = 'Visitor Off'), 'resend_500', now()),
  null, 'a sent row cannot be marked failed by a late run'
);
reset role;
select results_eq(
  $$ select status, provider_message_id, sent_at, last_error from private.notification_outbox
     where id = (select id from ids where customer_name = 'Visitor Off') $$,
  $$ values ('sent'::text, '4ef9a417-02e9-4d39-ad75-9611e0fcc33c'::text, now(), null::text) $$,
  'the row keeps Resend''s id and when it was sent'
);
select throws_ok(
  $$ update private.notification_outbox set status = 'sent' where id = (select id from ids where customer_name = 'Test Visitor' and template = 'request_received_owner') $$,
  '23514', null, 'a sent row always has Resend''s id'
);

-- mark_notification_failed ------------------------------------------------------------------------
select tests.act_as_service();
select throws_ok(
  $$ select public.mark_notification_failed((select id from ids where customer_name = 'Visitor On' and template = 'request_received_owner'), 'bounced to owner@example.test', null) $$,
  '22023', 'mark_notification_failed: invalid error', 'the error is a short code, never an address'
);
select throws_ok(
  $$ select public.mark_notification_failed((select id from ids where customer_name = 'Visitor On' and template = 'request_received_owner'), 'resend_500', now() + interval '3 days') $$,
  '22023', 'mark_notification_failed: invalid retry_at', 'a retry is at most 2 days ahead'
);
select is(
  public.mark_notification_failed((select id from ids where customer_name = 'Visitor On' and template = 'request_received_owner'), 'resend_500', now() + interval '5 minutes'),
  'failed', 'a passing failure is retried'
);
select is(
  public.mark_notification_failed((select id from ids where customer_name = 'Visitor On' and template = 'request_received_visitor'), 'resend_422_validation_error', null),
  'dead', 'a permanent failure gives up'
);
select is(
  public.mark_notification_failed((select id from ids where customer_name = 'Test Visitor' and template = 'request_received_owner'), 'resend_daily_quota', now() + interval '1 hour', false),
  'failed', 'a failure that is not the email''s is retried'
);
reset role;
select results_eq(
  $$ select i.customer_name, i.template, o.status, o.attempts, o.next_attempt_at, o.last_error
     from private.notification_outbox o join ids i on i.id = o.id
     where i.customer_name in ('Visitor On', 'Test Visitor') order by 1, 2 $$,
  $$ values
     ('Test Visitor'::text, 'request_received_owner'::text, 'failed'::text, 0, now() + interval '1 hour', 'resend_daily_quota'::text),
     ('Test Visitor'::text, 'request_received_visitor'::text, 'pending'::text, 1, now() + interval '120 seconds', null::text),
     ('Visitor On'::text, 'request_received_owner'::text, 'failed'::text, 1, now() + interval '5 minutes', 'resend_500'::text),
     ('Visitor On'::text, 'request_received_visitor'::text, 'dead'::text, 1, now() + interval '120 seconds', 'resend_422_validation_error'::text) $$,
  'the retry time and the error are kept; an attempt that was not the email''s is given back'
);
update private.notification_outbox set next_attempt_at = now() - interval '1 second'
where id = (select id from ids where customer_name = 'Visitor On' and template = 'request_received_owner');
select results_eq(
  $$ select customer_name, template, attempts from public.claim_due_notifications(50, 6) $$,
  $$ values ('Visitor On'::text, 'request_received_owner'::text, 1) $$,
  'a failed row is claimed again once its retry time comes, and never a dead or sent one'
);

-- record_release: publish mirrors the notification settings ----------------------------------------
select tests.act_as_service();
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}, "notifications": {"visitorConfirmation": true, "cc": "x@example.test"}}') $$,
  '22023', 'record_release: invalid site settings', 'unknown notification settings are refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}, "notifications": {"visitorConfirmation": "yes"}}') $$,
  '22023', 'record_release: invalid site settings', 'the switch is a JSON boolean'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}, "notifications": {"visitorConfirmation": true}}') $$,
  '23514', null, 'confirmations without a business address are refused'
);
select lives_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}, "notifications": {"visitorConfirmation": true, "replyTo": " Hello@Company-B.example.test "}}') $$,
  'a publish with confirmations and a business address'
);
reset role;
select results_eq(
  $$ select notify_visitor, reply_to_email from public.sites where id = tests.id('site_b') $$,
  $$ values (true, 'hello@company-b.example.test'::text) $$,
  'publish mirrors the switch and the trimmed, lower-case address'
);
select tests.act_as_service();
select lives_ok(
  $$ select public.record_release('company-b', 'prod-b-2', 'production', repeat('d', 40), 0, 7002, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}}') $$,
  'a publish without notification settings'
);
reset role;
select results_eq(
  $$ select notify_visitor, reply_to_email from public.sites where id = tests.id('site_b') $$,
  $$ values (false, null::text) $$,
  'no settings: no confirmations and no reply-to address'
);

-- record_email_bounce ------------------------------------------------------------------------------
select tests.act_as_service();
select throws_ok($$ select * from public.record_email_bounce('msg_1', '4ef9a417-02e9-4d39-ad75-9611e0fcc33c', 'delivered') $$, '22023', 'record_email_bounce: invalid kind', 'only bounces and complaints');
select throws_ok($$ select * from public.record_email_bounce('msg 1', '4ef9a417-02e9-4d39-ad75-9611e0fcc33c', 'bounce') $$, '22023', 'record_email_bounce: invalid event_id', 'the event id is checked');
select results_eq(
  $$ select recorded, matched, template, company_slug, is_test
     from public.record_email_bounce('msg_2Abc', '4ef9a417-02e9-4d39-ad75-9611e0fcc33c', 'bounce', 'Permanent') $$,
  $$ values (true, true, 'request_received_owner'::text, 'company-a'::text, false) $$,
  'a bounce of a sent email is recorded and matched to its outbox row'
);
select results_eq(
  $$ select recorded, matched from public.record_email_bounce('msg_2Abc', '4ef9a417-02e9-4d39-ad75-9611e0fcc33c', 'bounce', 'Permanent') $$,
  $$ values (false, true) $$,
  'the same event delivered again is not recorded twice'
);
select results_eq(
  $$ select recorded, matched, template, company_slug
     from public.record_email_bounce('msg_3', '00000000-0000-4000-8000-000000000000', 'complaint') $$,
  $$ values (true, false, null::text, null::text) $$,
  'an email no outbox row sent (a staff alert) is recorded without a match'
);
reset role;
select results_eq(
  $$ select event_id, kind, bounce_type, company_id, template, recipient from private.email_bounces order by event_id $$,
  $$ values ('msg_2Abc'::text, 'bounce'::text, 'Permanent'::text, tests.id('company_a'), 'request_received_owner'::text, 'owner-a@example.test'::text),
            ('msg_3'::text, 'complaint'::text, null::text, null::uuid, null::text, null::text) $$,
  'the bad address is the one our outbox row held, so staff can fix the owner''s login'
);
delete from public.requests where customer_name = 'Visitor Off';
select is_empty(
  $$ select 1 from private.email_bounces where event_id = 'msg_2Abc' $$,
  'a bounce goes with its request (the test purge and request deletion)'
);

-- Confirmation caps (security review M1) -------------------------------------------------------------
select tests.act_as_service();
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Visitor Again', 'v1', p_email => 'visitor-on@example.test') $$,
  'the same visitor sends another request the same day'
);
reset role;
select results_eq(
  $$ select o.template from private.notification_outbox o join public.requests r on r.id = o.request_id
     where r.customer_name = 'Visitor Again' $$,
  $$ values ('request_received_owner'::text) $$,
  'one confirmation per address and site a day: the owner is still told'
);
-- Site A has 2 confirmations today (Visitor On, Test Visitor): 18 more reach the cap of 20.
select tests.act_as_service();
select lives_ok(
  $$ select count(*) from generate_series(1, 19) g,
       lateral public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Bulk ' || g, 'v1',
         p_email => 'bulk-' || g || '@example.test') $$,
  '19 more visitors with different addresses'
);
reset role;
select is(
  (select count(*) from private.notification_outbox o join public.requests r on r.id = o.request_id
   where r.customer_name like 'Bulk %' and o.template = 'request_received_visitor'),
  18::bigint,
  'at most 20 confirmations per site a day; the rest are stored without one'
);
select is(
  (select count(*) from private.notification_outbox o join public.requests r on r.id = o.request_id
   where r.customer_name like 'Bulk %' and o.template = 'request_received_owner'),
  19::bigint,
  'every one of them still alerts the owner'
);

select * from finish();
rollback;
