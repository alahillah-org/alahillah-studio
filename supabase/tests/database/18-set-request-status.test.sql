-- public.set_request_status (P1-04): members of the request's company and agency staff (aal2)
-- change a status along the module registry's transitions; each change writes exactly one
-- request_events row (from, to, actor, note) in the same transaction. Invalid transitions, bad
-- input and requests the caller can't see are refused without writing anything.
begin;
\ir _helpers.psql

select plan(32);

-- Who may call it -----------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.set_request_status(uuid,text,text)', 'execute'), 'anon has no EXECUTE');
select ok(has_function_privilege('authenticated', 'public.set_request_status(uuid,text,text)', 'execute'), 'authenticated has EXECUTE');
select ok(not has_function_privilege('service_role', 'public.set_request_status(uuid,text,text)', 'execute'), 'service_role has no EXECUTE (the Worker never changes statuses)');
select ok(
  (select p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.set_request_status(uuid,text,text)'::regprocedure),
  'set_request_status is security definer with an empty search_path'
);

select tests.act_as_anon();
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'contacted') $$,
  '42501', 'permission denied for function set_request_status', 'anon cannot call it'
);
reset role;
select tests.act_as_service();
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'contacted') $$,
  '42501', 'permission denied for function set_request_status', 'service_role cannot call it'
);
reset role;

-- The transitions mirror the registry (packages/modules; checked against it in packages/data) ---
select results_eq(
  $$ select type, from_status, to_status from public.request_status_transitions() $$,
  $$ values ('enquiry'::text, 'contacted'::text, 'cancelled'::text), ('enquiry', 'contacted', 'completed'),
            ('enquiry', 'new', 'cancelled'), ('enquiry', 'new', 'contacted'),
            ('quote', 'contacted', 'cancelled'), ('quote', 'contacted', 'completed'),
            ('quote', 'new', 'cancelled'), ('quote', 'new', 'contacted') $$,
  'enquiry and quote: new -> contacted | cancelled, contacted -> completed | cancelled'
);
select ok(not has_function_privilege('anon', 'public.request_status_transitions()', 'execute'), 'anon cannot read the transitions');

select count(*) as event_count from public.request_events \gset

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'contacted', E'  Called back.\r\nWill visit Monday.  ') $$,
  'owner A moves a company A enquiry from new to contacted'
);
reset role;
select is(
  (select status from public.requests where id = tests.request_id(tests.id('company_a'), 'enquiry', 1)),
  'contacted', 'the status changed'
);
select results_eq(
  $$ select from_status, to_status, actor_id, company_id, note
     from public.request_events
     where request_id = tests.request_id(tests.id('company_a'), 'enquiry', 1) and to_status = 'contacted' $$,
  $$ values ('new'::text, 'contacted'::text, tests.id('owner_a'), tests.id('company_a'), E'Called back.\nWill visit Monday.'::text) $$,
  'exactly one event records from, to, the actor and the trimmed note'
);
select is((select count(*) from public.request_events), :'event_count'::bigint + 1, 'one change, one event');

select tests.act_as(tests.id('owner_a'));
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'new') $$,
  '22023', 'set_request_status: invalid transition contacted -> new', 'going back to new is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'contacted') $$,
  '22023', 'set_request_status: invalid transition contacted -> contacted', 'the same status again is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 2), 'completed') $$,
  '22023', 'set_request_status: invalid transition new -> completed', 'skipping contacted is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'closed') $$,
  '22023', 'set_request_status: invalid to_status', 'an unknown status is refused (closed became completed)'
);
select throws_ok(
  $$ select public.set_request_status(null, 'contacted') $$,
  '22023', 'set_request_status: invalid request_id', 'a missing request id is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 2), 'contacted', repeat('x', 2001)) $$,
  '22023', 'set_request_status: invalid note', 'a note over 2000 characters is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 2), 'contacted', E'see \u202eevil') $$,
  '22023', 'set_request_status: invalid note', 'a note with a bidi override is refused'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1), 'contacted') $$,
  'P0002', 'set_request_status: request not found', 'owner A cannot change a company B request (it reads as missing)'
);
select throws_ok(
  $$ select public.set_request_status(gen_random_uuid(), 'contacted') $$,
  'P0002', 'set_request_status: request not found', 'an unknown request reads the same'
);
select isnt_empty(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'completed') $$,
  'owner A completes the enquiry'
);
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 1), 'cancelled') $$,
  '22023', 'set_request_status: invalid transition completed -> cancelled', 'a completed request is final'
);
reset role;
select is((select count(*) from public.request_events), :'event_count'::bigint + 2, 'refused calls wrote no event');
select results_eq(
  $$ select status from public.requests where id = tests.request_id(tests.id('company_b'), 'quote', 1) $$,
  $$ values ('new'::text) $$,
  'the company B request is unchanged'
);

-- member A (company staff role) ---------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select isnt_empty(
  $$ select public.set_request_status(tests.request_id(tests.id('company_a'), 'enquiry', 2), 'cancelled') $$,
  'member A (company staff) can cancel a new company A enquiry'
);
reset role;
select results_eq(
  $$ select from_status, to_status, actor_id, note from public.request_events
     where request_id = tests.request_id(tests.id('company_a'), 'enquiry', 2) and to_status = 'cancelled' $$,
  $$ values ('new'::text, 'cancelled'::text, tests.id('member_a'), null::text) $$,
  'the event records member A, with no note'
);

-- agency staff -------------------------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1), 'contacted') $$,
  'P0002', 'set_request_status: request not found', 'staff without aal2 cannot change a request'
);
reset role;
select tests.act_as(tests.id('staff'), 'aal2');
select isnt_empty(
  $$ select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1), 'contacted', 'Support call') $$,
  'staff with aal2 can change a company B quote'
);
reset role;
select results_eq(
  $$ select r.status, e.actor_id from public.requests r
     join public.request_events e on e.request_id = r.id and e.to_status = 'contacted'
     where r.id = tests.request_id(tests.id('company_b'), 'quote', 1) $$,
  $$ values ('contacted'::text, tests.id('staff')) $$,
  'the quote moved and the event records the staff member'
);

-- The returned id is the new event's ------------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1), 'completed') as event_id \gset
reset role;
select results_eq(
  format($$ select from_status, to_status from public.request_events where id = %L $$, :'event_id'),
  $$ values ('contacted'::text, 'completed'::text) $$,
  'the function returns the id of the event it wrote'
);

-- Membership is checked on every call (no stale claims) ----------------------------------------------
delete from public.memberships where user_id = tests.id('owner_b');
select tests.act_as(tests.id('owner_b'));
select throws_ok(
  $$ select public.set_request_status(tests.request_id(tests.id('company_b'), 'quote', 1, true), 'cancelled') $$,
  'P0002', 'set_request_status: request not found', 'a removed member can no longer change the company''s requests'
);
reset role;

select * from finish();
rollback;
