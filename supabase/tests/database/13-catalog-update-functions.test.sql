-- The catalog-update bookkeeping (P0-05): what the api Worker cron claims, and how the workflow
-- begins, finishes or fails a build. Times are set relative to now(), which is fixed inside the
-- test's transaction.
begin;
\ir _helpers.psql

select plan(49);

-- Helper: put a site into a given state (as postgres).
create function tests.set_site(
  p_site uuid,
  p_status text,
  p_status_age interval default '0 minutes',
  p_pending_age interval default null,
  p_last_change_age interval default null,
  p_version bigint default 1,
  p_build_version bigint default null
)
returns void
language sql
as $$
  update public.sites
  set last_build_status = p_status,
      last_build_status_at = now() - p_status_age,
      changes_pending_since = now() - p_pending_age,
      last_change_at = now() - p_last_change_age,
      catalog_version = p_version,
      build_catalog_version = p_build_version,
      last_build_run_id = null
  where id = p_site;
$$;

create function tests.claimed()
returns setof text
language sql
as $$ select slug from public.claim_due_catalog_updates(10) order by slug $$;

-- Who may call them ---------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select * from public.claim_due_catalog_updates() $$, '42501', 'permission denied for function claim_due_catalog_updates', 'anon cannot claim');
reset role;

select tests.act_as(tests.id('owner_a'));
select throws_ok($$ select * from public.claim_due_catalog_updates() $$, '42501', 'permission denied for function claim_due_catalog_updates', 'an owner cannot claim');
select throws_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 1) $$, '42501', 'permission denied for function catalog_update_begin', 'an owner cannot begin a build');
select throws_ok($$ select public.catalog_update_finish('company-a', 1, 'r1', repeat('a', 40), 0) $$, '42501', 'permission denied for function catalog_update_finish', 'an owner cannot finish a build');
select throws_ok($$ select public.catalog_update_fail('company-a', 1) $$, '42501', 'permission denied for function catalog_update_fail', 'an owner cannot fail a build');
select throws_ok($$ select public.release_catalog_update_claim(tests.id('site_a')) $$, '42501', 'permission denied for function release_catalog_update_claim', 'an owner cannot release a claim');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok($$ select * from public.claim_due_catalog_updates() $$, '42501', 'permission denied for function claim_due_catalog_updates', 'agency staff cannot claim either');
reset role;

-- Claiming: debounce, max wait, builds in flight ----------------------------------------------------
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'nothing is claimed while no site is pending');
reset role;

select tests.set_site(tests.id('site_b'), 'idle', p_pending_age => null, p_last_change_age => null, p_version => 0);

select tests.set_site(tests.id('site_a'), 'succeeded', p_pending_age => '1 minute', p_last_change_age => '1 minute');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a site edited 1 minute ago is not due (debounce)');
reset role;

select tests.set_site(tests.id('site_a'), 'succeeded', p_pending_age => '5 minutes', p_last_change_age => '30 seconds');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a site still being edited is not due before the 10-minute maximum');
reset role;

select tests.set_site(tests.id('site_a'), 'succeeded', p_pending_age => '11 minutes', p_last_change_age => '30 seconds');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'after 10 minutes pending the site is due even while edits continue');
reset role;

select tests.set_site(tests.id('site_a'), 'idle', p_pending_age => '3 minutes', p_last_change_age => '2 minutes 1 second');
select tests.act_as_service();
select results_eq(
  $$ select site_id, slug, commit_sha from public.claim_due_catalog_updates(10) $$,
  $$ values (tests.id('site_a'), 'company-a'::text, repeat('a', 40)) $$,
  'a site idle for 2 minutes is claimed, with its live commit'
);
select is_empty($$ select * from tests.claimed() $$, 'a claimed site is not claimed twice (overlapping ticks)');
reset role;
select results_eq(
  $$ select last_build_status, last_build_status_at = now(), last_build_run_id is null from public.sites where id = tests.id('site_a') $$,
  $$ values ('queued'::text, true, true) $$,
  'the claim marks the site queued'
);
select is((select last_build_status from public.sites where id = tests.id('site_b')), 'idle', 'the other site is untouched');

select tests.set_site(tests.id('site_a'), 'building', p_status_age => '5 minutes', p_pending_age => '9 minutes', p_last_change_age => '9 minutes');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a site with a build in flight is skipped');
reset role;

select tests.set_site(tests.id('site_a'), 'queued', p_status_age => '21 minutes', p_pending_age => '25 minutes', p_last_change_age => '25 minutes');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'a claim left queued for 20 minutes is claimable again');
reset role;

select tests.set_site(tests.id('site_a'), 'failed', p_pending_age => '5 minutes', p_last_change_age => '5 minutes', p_version => 3, p_build_version => 3);
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a failed build is not retried without a newer edit');
reset role;

select tests.set_site(tests.id('site_a'), 'failed', p_pending_age => '5 minutes', p_last_change_age => '3 minutes', p_version => 4, p_build_version => 3);
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'a failed build is retried once a newer version exists');
reset role;

update public.sites set live_commit_sha = null where id = tests.id('site_b');
select tests.set_site(tests.id('site_b'), 'idle', p_pending_age => '5 minutes', p_last_change_age => '5 minutes');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a site without a live design commit is never claimed');
select throws_ok($$ select * from public.claim_due_catalog_updates(0) $$, '22023', 'claim_due_catalog_updates: invalid limit', 'the limit is validated');
reset role;
update public.sites set live_commit_sha = repeat('b', 40) where id = tests.id('site_b');
select tests.set_site(tests.id('site_b'), 'idle', p_pending_age => null, p_last_change_age => null, p_version => 0);

-- Dispatch bookkeeping ------------------------------------------------------------------------------
select tests.set_site(tests.id('site_a'), 'idle', p_pending_age => '3 minutes', p_last_change_age => '3 minutes');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'site A is claimed');
select ok(public.release_catalog_update_claim(tests.id('site_a')), 'a failed dispatch gives the claim back');
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the next tick claims it again');
select ok(public.record_catalog_update_dispatch(tests.id('site_a'), 1001), 'the dispatched run is recorded');
select ok(not public.release_catalog_update_claim(tests.id('site_a')), 'a dispatched claim cannot be released');
select throws_ok($$ select public.record_catalog_update_dispatch(tests.id('site_a'), 0) $$, '22023', 'record_catalog_update_dispatch: invalid run_id', 'the run id is validated');
reset role;

-- Begin: only the live commit, catalog and version from one read ----------------------------------
select tests.act_as_service();
select throws_ok($$ select public.catalog_update_begin('company-a', repeat('c', 40), 1001) $$, '22023', 'catalog_update_begin: commit is not the live commit', 'a commit other than the live one is refused');
select throws_ok($$ select public.catalog_update_begin('no-such-site', repeat('a', 40), 1001) $$, '22023', 'catalog_update_begin: unknown site', 'an unknown site is refused');
select throws_ok($$ select public.catalog_update_begin('Company A', repeat('a', 40), 1001) $$, '22023', 'catalog_update_begin: invalid slug', 'the slug is validated');
select throws_ok($$ select public.catalog_update_begin('company-a', 'main', 1001) $$, '22023', 'catalog_update_begin: invalid commit_sha', 'the commit is validated');
select public.catalog_update_begin('company-a', repeat('a', 40), 1001) as begun \gset
reset role;

select is((:'begun'::jsonb ->> 'catalogVersion')::bigint, 1::bigint, 'begin returns the catalog version');
select ok((:'begun'::jsonb ->> 'queuedAt') is not null, 'begin returns when the cron claimed the site');
select is(
  (select array_agg(s ->> 'id' order by ord) from jsonb_array_elements(:'begun'::jsonb -> 'services') with ordinality as t(s, ord)),
  array[tests.id('service_a1')::text, tests.id('service_a2')::text],
  'begin returns only company A services, in sort order'
);
select results_eq(
  $$ select last_build_status, last_build_run_id, build_catalog_version from public.sites where id = tests.id('site_a') $$,
  $$ values ('building'::text, 1001::bigint, 1::bigint) $$,
  'begin marks the site building by this run, at the version it read'
);

-- An owner edits during the build: the version moves on.
select tests.act_as(tests.id('owner_a'));
select isnt_empty($$ update public.services set name = '{"en": "Beard trim", "ar": "تهذيب اللحية"}' where id = tests.id('service_a2') returning id $$, 'owner A edits during the build');
reset role;

-- Finish ----------------------------------------------------------------------------------------------
select tests.act_as_service();
select throws_ok(
  $$ select public.catalog_update_finish('company-a', 999, 'release-x', repeat('a', 40), 1) $$,
  '22023', 'catalog_update_finish: not the current build', 'another run cannot finish this build'
);
select throws_ok(
  $$ select public.catalog_update_finish('company-a', 1001, 'release-x', repeat('a', 40), 2) $$,
  '22023', 'catalog_update_finish: not the current build', 'a run cannot claim a version it did not read'
);
select is(
  public.catalog_update_finish('company-a', 1001, 'release-1', repeat('a', 40), 1, '{"latencySeconds": 200}'),
  '{"stillPending": true}'::jsonb,
  'finish reports that an edit arrived during the build'
);
reset role;
select results_eq(
  $$ select live_release_id, live_catalog_version, last_build_status, changes_pending_since is not null
     from public.sites where id = tests.id('site_a') $$,
  $$ values ('release-1'::text, 1::bigint, 'succeeded'::text, true) $$,
  'the release is live and the site stays pending for the newer edit'
);
select results_eq(
  $$ select site_id, kind, commit_sha, catalog_version, run_id, metrics from private.site_releases where id = 'release-1' $$,
  $$ values (tests.id('site_a'), 'catalog_update'::text, repeat('a', 40), 1::bigint, 1001::bigint, '{"latencySeconds": 200}'::jsonb) $$,
  'the release row is recorded'
);

-- The next build catches up and clears pending.
update public.sites set last_change_at = now() - interval '3 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the newer edit is claimed after the debounce');
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 1002) $$, 'the second build begins');
select is(
  public.catalog_update_finish('company-a', 1002, 'release-2', repeat('a', 40), 2),
  '{"stillPending": false}'::jsonb,
  'the second build is up to date'
);
reset role;
select results_eq(
  $$ select live_release_id, live_catalog_version, changes_pending_since is null from public.sites where id = tests.id('site_a') $$,
  $$ values ('release-2'::text, 2::bigint, true) $$,
  'pending is cleared once the live release has the latest version'
);

-- Fail: keeps the live release and the pending change ------------------------------------------------
select tests.set_site(tests.id('site_a'), 'idle', p_pending_age => '3 minutes', p_last_change_age => '3 minutes', p_version => 3);
update public.sites set live_release_id = 'release-2', live_catalog_version = 2 where id = tests.id('site_a');
select tests.act_as_service();
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 1003) $$, 'a third build begins');
select ok(not public.catalog_update_fail('company-a', 999), 'another run cannot mark this build failed');
select ok(public.catalog_update_fail('company-a', 1003), 'the build''s own run marks it failed');
reset role;
select results_eq(
  $$ select last_build_status, live_release_id, changes_pending_since is not null from public.sites where id = tests.id('site_a') $$,
  $$ values ('failed'::text, 'release-2'::text, true) $$,
  'a failed build keeps the previous release live and the change pending'
);

select * from finish();
rollback;
