-- P1-05 · What the api Worker uses: the Turnstile group column, form_site() (Origin → site),
-- submit_request's module check, the catalog build cap and failure count with
-- catalog_update_alerts(), and purge_test_requests(). Times are relative to now(), which is fixed
-- inside the test's transaction.
begin;
\ir _helpers.psql

select plan(76);

create function tests.claimed()
returns setof text
language sql
as $$ select slug from public.claim_due_catalog_updates(10) order by slug $$;

-- Site A pending and due (idle 3 minutes), nothing in flight.
create function tests.make_due(p_site uuid)
returns void
language sql
as $$
  update public.sites
  set last_build_status = 'idle',
      last_build_status_at = now() - interval '1 hour',
      changes_pending_since = now() - interval '5 minutes',
      last_change_at = now() - interval '3 minutes',
      catalog_version = catalog_version + 1,
      last_build_run_id = null
  where id = p_site;
$$;

-- Who may call the new functions -------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select * from public.form_site('company-a.example.test') $$, '42501', 'permission denied for function form_site', 'anon cannot look up a form''s site');
select throws_ok($$ select public.purge_test_requests() $$, '42501', 'permission denied for function purge_test_requests', 'anon cannot purge test requests');
select throws_ok($$ select * from public.catalog_update_alerts() $$, '42501', 'permission denied for function catalog_update_alerts', 'anon cannot read build alerts');
reset role;

select tests.act_as(tests.id('owner_a'));
select throws_ok($$ select * from public.form_site('company-a.example.test') $$, '42501', 'permission denied for function form_site', 'an owner cannot look up a form''s site');
select throws_ok($$ select public.purge_test_requests() $$, '42501', 'permission denied for function purge_test_requests', 'an owner cannot purge test requests');
select throws_ok($$ select * from public.catalog_update_alerts() $$, '42501', 'permission denied for function catalog_update_alerts', 'an owner cannot read build alerts');
select throws_ok($$ select turnstile_group from public.sites $$, '42501', 'permission denied for table sites', 'an owner cannot read the Turnstile group');
select throws_ok($$ select consecutive_build_failures, builds_in_window from public.sites $$, '42501', 'permission denied for table sites', 'an owner cannot read the build counters');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok($$ select * from public.form_site('company-a.example.test') $$, '42501', 'permission denied for function form_site', 'agency staff cannot call the Worker''s lookup either');
select throws_ok($$ select public.purge_test_requests() $$, '42501', 'permission denied for function purge_test_requests', 'agency staff cannot purge test requests');
reset role;

-- turnstile_group -----------------------------------------------------------------------------------
select tests.act_as_service();
select lives_ok($$ update public.sites set turnstile_group = 'prod_01' where id = tests.id('site_a') $$, 'the secret key sets a site''s Turnstile group');
select throws_ok($$ update public.sites set turnstile_group = 'Prod-01' where id = tests.id('site_a') $$, '23514', null, 'the group is lower case, digits and single underscores');
select throws_ok($$ update public.sites set turnstile_group = '_x' where id = tests.id('site_a') $$, '23514', null, 'the group does not start with an underscore');
select throws_ok($$ update public.sites set turnstile_group = repeat('a', 33) where id = tests.id('site_a') $$, '23514', null, 'the group is at most 32 characters');
reset role;

-- form_site ---------------------------------------------------------------------------------------
select tests.act_as_service();
select results_eq(
  $$ select site_id, slug, mode, modules ? 'quotes', turnstile_group from public.form_site('company-a.example.test') $$,
  $$ values (tests.id('site_a'), 'company-a'::text, 'production'::text, true, 'prod_01'::text) $$,
  'a registered production hostname gives its site, mode, modules and Turnstile group'
);
select results_eq(
  $$ select site_id, mode from public.form_site(p_slug => 'company-b') $$,
  $$ values (tests.id('site_b'), 'demo'::text) $$,
  'a demo host''s slug gives its site'
);
select is_empty($$ select * from public.form_site('unknown.example.test') $$, 'an unknown hostname gives nothing');
select is_empty($$ select * from public.form_site('example.test') $$, 'a parent domain of a registered hostname gives nothing');
select is_empty($$ select * from public.form_site(p_slug => 'no-such-site') $$, 'an unknown slug gives nothing');
select throws_ok($$ select * from public.form_site('company-b') $$, '22023', 'form_site: invalid hostname', 'a slug is not a hostname');
select throws_ok($$ select * from public.form_site() $$, '22023', 'form_site: give a hostname or a slug', 'one of hostname and slug is required');
select throws_ok($$ select * from public.form_site('company-a.example.test', 'company-a') $$, '22023', 'form_site: give a hostname or a slug', 'not both');
select throws_ok($$ select * from public.form_site('Company-A.example.test') $$, '22023', 'form_site: invalid hostname', 'hostnames are lower case (the Worker lowers them)');
select throws_ok($$ select * from public.form_site('company-a.example.test:443') $$, '22023', 'form_site: invalid hostname', 'a port is not part of a hostname');
select throws_ok($$ select * from public.form_site(p_slug => '../x') $$, '22023', 'form_site: invalid slug', 'the slug is validated');
reset role;

update public.companies set status = 'suspended' where id = tests.id('company_a');
select tests.act_as_service();
select is_empty($$ select * from public.form_site('company-a.example.test') $$, 'a suspended company''s site takes no forms');
reset role;
update public.companies set status = 'active' where id = tests.id('company_a');

-- submit_request: the form's module must be on --------------------------------------------------------
update public.sites set modules = '{"display": {"enabled": true}, "services": {"enabled": true}}' where id = tests.id('site_a');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  '22023', 'submit_request: module not enabled', 'a quote needs the quotes module'
);
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  'an enquiry (the contact form, always on) needs no switch'
);
reset role;
update public.sites set modules = '{"quotes": {"enabled": false}}' where id = tests.id('site_a');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  '22023', 'submit_request: module not enabled', 'a switched-off quotes module refuses quotes'
);
reset role;
update public.sites set modules = '{"quotes": {"enabled": "true"}}' where id = tests.id('site_a');
select tests.act_as_service();
select throws_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  '22023', 'submit_request: module not enabled', 'only a JSON true switches a module on'
);
reset role;
update public.sites set modules = '{"display": {"enabled": true}, "services": {"enabled": true}, "quotes": {"enabled": true}}' where id = tests.id('site_a');
select tests.act_as_service();
select lives_ok(
  $$ select * from public.submit_request(tests.id('site_a'), 'quote', 'en', 'Omar', 'v1', p_phone => '+971 50 000 0000') $$,
  'with the quotes module on, quotes are taken'
);
reset role;

-- submit_request returns the stored test flag (the visitor's reference depends on it) ----------------
select tests.act_as_service();
select is(
  (select request_is_test from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Real', 'v1', p_phone => '+971500000201')),
  false,
  'a real submission on a production site is reported as real'
);
select is(
  (select request_is_test from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Test', 'v1', p_phone => '+971500000202', p_is_test => true)),
  true,
  'a test submission is reported as a test'
);
select is(
  (select request_is_test from public.submit_request(tests.id('site_b'), 'enquiry', 'en', 'Demo', 'v1', p_phone => '+971500000203')),
  true,
  'a demo site''s submission is reported as a test even when the caller says real'
);
reset role;
select ok(
  has_function_privilege('service_role', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.submit_request(uuid,text,text,text,text,text,text,text,boolean,boolean,uuid)', 'execute'),
  'the recreated submit_request is still executable by the secret key only'
);

-- Build cap: 20 claims per site in 24 hours ---------------------------------------------------------
select is(
  (select builds_in_window from public.sites where id = tests.id('site_a')), 0,
  'a site starts with no builds counted'
);
select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the first claim is taken');
reset role;
select results_eq(
  $$ select builds_in_window, build_window_started_at = now() from public.sites where id = tests.id('site_a') $$,
  $$ values (1, true) $$,
  'the first claim opens a 24-hour window with one build'
);
select tests.act_as_service();
select ok(public.release_catalog_update_claim(tests.id('site_a')), 'a passing dispatch failure gives the claim back');
reset role;
select is(
  (select builds_in_window from public.sites where id = tests.id('site_a')), 0,
  'a released claim gives its place in the window back'
);

update public.sites
set build_window_started_at = now() - interval '23 hours', builds_in_window = 19
where id = tests.id('site_a');
select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the 20th build in the window is claimed');
reset role;
select is((select builds_in_window from public.sites where id = tests.id('site_a')), 20, 'the window now holds 20 builds');

select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a 21st build in the window is held back');
reset role;
select ok(
  (select changes_pending_since is not null from public.sites where id = tests.id('site_a')),
  'the held-back changes stay pending'
);
select tests.act_as_service();
select results_eq(
  $$ select slug, reason, count from public.catalog_update_alerts() $$,
  $$ values ('company-a'::text, 'capped'::text, 20) $$,
  'a site held back by the cap is reported'
);
reset role;

update public.sites set build_window_started_at = now() - interval '24 hours 1 minute' where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'once the window has passed the site is claimed again');
reset role;
select results_eq(
  $$ select builds_in_window, build_window_started_at = now() from public.sites where id = tests.id('site_a') $$,
  $$ values (1, true) $$,
  'the claim opens a new window'
);
select tests.act_as_service();
select is_empty($$ select * from public.catalog_update_alerts() $$, 'nothing to report once the cap no longer holds the site back');
reset role;

-- A stale claim taken again counts as a new build (it starts a new run).
update public.sites
set last_build_status = 'queued', last_build_status_at = now() - interval '21 minutes',
    changes_pending_since = now() - interval '30 minutes', last_change_at = now() - interval '30 minutes'
where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'a stale claim is taken again');
reset role;
select is((select builds_in_window from public.sites where id = tests.id('site_a')), 2, 'and counts as another build');

-- Failures in a row -----------------------------------------------------------------------------------
update public.sites set last_build_status = 'idle', builds_in_window = 0, build_window_started_at = null where id = tests.id('site_a');
select is((select consecutive_build_failures from public.sites where id = tests.id('site_a')), 0, 'no failures yet');

select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'claim 1');
select ok(public.fail_catalog_update_claim(tests.id('site_a')), 'GitHub refuses the dispatch for good');
reset role;
select is((select consecutive_build_failures from public.sites where id = tests.id('site_a')), 1, 'a refused dispatch counts as a failure');

select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'claim 2');
select ok(public.record_catalog_update_dispatch(tests.id('site_a'), 6001), 'run 6001 is dispatched');
select ok(public.catalog_update_fail('company-a', 6001), 'run 6001 fails before begin');
reset role;
select is((select consecutive_build_failures from public.sites where id = tests.id('site_a')), 2, 'a failed run counts');

select tests.act_as_service();
select is_empty($$ select * from public.catalog_update_alerts() $$, 'two failures in a row are not reported yet');
reset role;

select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'claim 3');
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 6002) $$, 'run 6002 begins');
select ok(public.catalog_update_fail('company-a', 6002), 'run 6002 fails after begin');
select results_eq(
  $$ select site_id, slug, reason, count from public.catalog_update_alerts() $$,
  $$ values (tests.id('site_a'), 'company-a'::text, 'failing'::text, 3) $$,
  'three failures in a row are reported'
);
select is_empty($$ select * from public.catalog_update_alerts(4) $$, 'the threshold is a parameter');
select throws_ok($$ select * from public.catalog_update_alerts(0) $$, '22023', 'catalog_update_alerts: invalid min_failures', 'the threshold is validated');
reset role;

select tests.make_due(tests.id('site_a'));
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'claim 4');
select public.catalog_update_begin('company-a', repeat('a', 40), 6003) ->> 'catalogVersion' as v \gset
select is(
  public.catalog_update_finish('company-a', 6003, 'release-6003', repeat('a', 40), :'v'::bigint),
  '{"stillPending": false}'::jsonb,
  'run 6003 succeeds'
);
reset role;
select is((select consecutive_build_failures from public.sites where id = tests.id('site_a')), 0, 'a successful build resets the count');

-- purge_test_requests ---------------------------------------------------------------------------------
-- Old and new, test and real requests of company A (as postgres, which can set created_at).
select tests.act_as_service();
select request_id as old_test from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Old test', 'v1', p_phone => '+971500000101', p_is_test => true) \gset
select request_id as new_test from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'New test', 'v1', p_phone => '+971500000102', p_is_test => true) \gset
select request_id as old_real from public.submit_request(tests.id('site_a'), 'enquiry', 'en', 'Old real', 'v1', p_phone => '+971500000103') \gset
reset role;
update public.requests set created_at = now() - interval '7 days 1 minute' where id in (:'old_test', :'old_real');
update public.requests set created_at = now() - interval '6 days 23 hours' where id = :'new_test';
select is(
  (select count(*)::integer from private.notification_outbox where request_id = :'old_test'),
  1,
  'the old test request has an outbox row'
);

select tests.act_as_service();
select ok(public.purge_test_requests() >= 1, 'the purge reports what it deleted');
reset role;
select is_empty(format($$ select id from public.requests where id = %L $$, :'old_test'), 'a test request older than 7 days is deleted');
select is_empty(format($$ select id from public.request_events where request_id = %L $$, :'old_test'), 'with its events');
select is_empty(format($$ select id from private.notification_outbox where request_id = %L $$, :'old_test'), 'and its outbox rows');
select isnt_empty(format($$ select id from public.requests where id = %L $$, :'new_test'), 'a test request younger than 7 days is kept');
select isnt_empty(format($$ select id from public.requests where id = %L $$, :'old_real'), 'a real request is never purged by age');
select tests.act_as_service();
select is(public.purge_test_requests(), 0, 'a second run finds nothing');
reset role;

select * from finish();
rollback;
