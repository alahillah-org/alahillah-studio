-- request_events: append-only history. Members and agency staff (aal2) read their requests'
-- events and add notes, as themselves. Status events come only from submit_request and
-- set_request_status (18-set-request-status.test.sql), so nobody can record a transition that
-- never happened. Nobody updates or deletes an event, not even the secret key.
begin;
\ir _helpers.psql

select plan(28);

select count(*) as event_count from public.request_events \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.request_events $$, '42501', 'permission denied for table request_events', 'anon cannot select request_events');
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), 'x') $$,
  '42501', 'permission denied for table request_events', 'anon cannot insert request_events'
);
select throws_ok($$ update public.request_events set note = 'x' $$, '42501', 'permission denied for table request_events', 'anon cannot update request_events');
select throws_ok($$ delete from public.request_events $$, '42501', 'permission denied for table request_events', 'anon cannot delete request_events');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select is_empty($$ select id from public.request_events where company_id <> tests.id('company_a') $$, 'owner A sees no event of another company');
select is((select count(*) from public.request_events), 2::bigint, 'owner A sees the first event of both company A requests');
select results_eq(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), 'Called back, no answer')
     returning actor_id, from_status, to_status $$,
  $$ values (tests.id('owner_a'), null::text, null::text) $$,
  'owner A can add a note to a company A request, recorded as owner A, with no status'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, from_status, to_status)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), 'new', 'completed') $$,
  '42501', 'permission denied for table request_events',
  'owner A cannot insert a status event (only set_request_status records transitions)'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, actor_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), tests.id('owner_b'), 'x') $$,
  '42501', 'permission denied for table request_events', 'owner A cannot write an event as someone else (actor_id is not insertable)'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_b'), 'x') $$,
  '42501', 'new row violates row-level security policy for table "request_events"',
  'owner A cannot add a note to a company B request'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_a'), 'x') $$,
  '23503', null,
  'owner A cannot attach a note to a company B request by claiming company A'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a')) $$,
  '23514', null, 'an event with neither a status nor a note is refused'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), E'ok\u202eevil') $$,
  '23514', null, 'a note with a bidi override is refused'
);
select throws_ok($$ update public.request_events set note = 'rewritten' $$, '42501', 'permission denied for table request_events', 'owner A cannot update an event (append-only)');
select throws_ok($$ delete from public.request_events $$, '42501', 'permission denied for table request_events', 'owner A cannot delete an event (append-only)');
reset role;

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.request_events $$, 'staff without aal2 see no event');
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_b'), 'x') $$,
  '42501', 'new row violates row-level security policy for table "request_events"',
  'staff without aal2 cannot add a note'
);
select throws_ok($$ update public.request_events set note = 'x' $$, '42501', 'permission denied for table request_events', 'staff without aal2 cannot update an event');
select throws_ok($$ delete from public.request_events $$, '42501', 'permission denied for table request_events', 'staff without aal2 cannot delete an event');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.request_events), :'event_count'::bigint + 1, 'staff with aal2 see every event');
select results_eq(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_b'), 'Support: customer asked to be called')
     returning actor_id $$,
  $$ values (tests.id('staff')) $$,
  'staff with aal2 can add a note to a company B request, recorded as staff'
);
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, from_status, to_status)
     values (tests.request_id(tests.id('company_b'), 'quote', 1), tests.id('company_b'), 'new', 'contacted') $$,
  '42501', 'permission denied for table request_events', 'staff with aal2 cannot insert a status event either'
);
select throws_ok($$ update public.request_events set note = 'x' $$, '42501', 'permission denied for table request_events', 'staff with aal2 cannot update an event (append-only)');
select throws_ok($$ delete from public.request_events $$, '42501', 'permission denied for table request_events', 'staff with aal2 cannot delete an event (append-only)');
reset role;

-- Not even the secret key rewrites history.
select tests.act_as_service();
select throws_ok(
  $$ insert into public.request_events (request_id, company_id, note)
     values (tests.request_id(tests.id('company_a'), 'enquiry', 1), tests.id('company_a'), 'x') $$,
  '42501', 'permission denied for table request_events', 'service_role cannot insert an event directly'
);
select throws_ok($$ update public.request_events set note = 'x' $$, '42501', 'permission denied for table request_events', 'service_role cannot update an event');
select throws_ok($$ delete from public.request_events $$, '42501', 'permission denied for table request_events', 'service_role cannot delete an event');
reset role;

select is((select count(*) from public.request_events), :'event_count'::bigint + 2, 'only the two allowed notes were added');

select * from finish();
rollback;
