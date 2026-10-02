-- Retry and takeover rules of the catalog-update bookkeeping (P0-05 hardening): failures never
-- turn into a build every minute, edits during a build never turn into back-to-back builds, and a
-- run never takes over another run's build. Times are relative to now(), fixed in the transaction.
begin;
\ir _helpers.psql

select plan(23);

-- Site A pending for 3 minutes, idle (as postgres).
create function tests.make_due()
returns void
language sql
as $$
  update public.sites
  set last_build_status = 'idle', last_build_status_at = now() - interval '3 minutes',
      changes_pending_since = now() - interval '3 minutes', last_change_at = now() - interval '3 minutes',
      last_build_run_id = null
  where id = tests.id('site_a');
$$;

-- An owner edit, as postgres (fires the trigger like a portal save).
create function tests.edit_a()
returns void
language sql
as $$ update public.services set sort = sort + 1 where id = tests.id('service_a1'); $$;

create function tests.claimed()
returns setof text
language sql
as $$ select slug from public.claim_due_catalog_updates(10) order by slug $$;

-- Who may call the new function ------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select throws_ok(
  $$ select public.fail_catalog_update_claim(tests.id('site_a')) $$,
  '42501', 'permission denied for function fail_catalog_update_claim', 'an owner cannot fail a claim'
);
reset role;

-- A run that fails before `begin` is not retried until a newer edit ----------------------------
select tests.edit_a();
select tests.make_due();
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'site A is claimed');
select ok(public.record_catalog_update_dispatch(tests.id('site_a'), 2001), 'run 2001 is dispatched');
select ok(public.catalog_update_fail('company-a', 2001), 'run 2001 fails before begin (e.g. the commit check)');
reset role;
update public.sites set last_build_status_at = now() - interval '5 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'a failure before begin is not retried without a newer edit');
reset role;
select tests.edit_a();
update public.sites set last_change_at = now() - interval '3 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'a newer edit retries it after the debounce');
reset role;

-- A dispatch GitHub refuses for good ---------------------------------------------------------------
select tests.make_due();
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'site A is claimed again');
select ok(public.fail_catalog_update_claim(tests.id('site_a')), 'a refused dispatch marks the claim failed');
select is_empty($$ select * from tests.claimed() $$, 'a refused dispatch is not retried every tick');
reset role;
select is(
  (select last_build_status from public.sites where id = tests.id('site_a')), 'failed',
  'the portal sees the failure'
);
select tests.edit_a();
update public.sites set last_change_at = now() - interval '3 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the owner''s next edit tries again');
select ok(public.record_catalog_update_dispatch(tests.id('site_a'), 2002), 'run 2002 is dispatched');
select ok(not public.fail_catalog_update_claim(tests.id('site_a')), 'a dispatched claim cannot be failed by the cron');
select throws_ok($$ select public.fail_catalog_update_claim(null) $$, '22023', 'fail_catalog_update_claim: invalid site_id', 'the site id is validated');
reset role;

-- A failed build that saw an edit during it is retried after the debounce -------------------------
select tests.make_due();
select tests.act_as_service();
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 3001) $$, 'run 3001 begins');
reset role;
select tests.edit_a();
select tests.act_as_service();
select ok(public.catalog_update_fail('company-a', 3001), 'run 3001 fails after begin');
reset role;
update public.sites set last_change_at = now() - interval '3 minutes', last_build_status_at = now() - interval '1 minute' where id = tests.id('site_a');
select tests.act_as_service();
select results_eq($$ select * from tests.claimed() $$, $$ values ('company-a'::text) $$, 'the edit made during the failed build is retried');
reset role;

-- Never take over another run's build --------------------------------------------------------------
select tests.make_due();
select tests.act_as_service();
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 4001) $$, 'run 4001 begins');
select throws_ok(
  $$ select public.catalog_update_begin('company-a', repeat('a', 40), 4002) $$,
  '22023', 'catalog_update_begin: another build is running', 'run 4002 cannot take over a fresh build'
);
reset role;
update public.sites set last_build_status_at = now() - interval '21 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select lives_ok($$ select public.catalog_update_begin('company-a', repeat('a', 40), 4002) $$, 'a build left for 20 minutes can be taken over');
reset role;

-- An edit during a successful build restarts the pending clock -----------------------------------
select tests.make_due();
update public.sites set changes_pending_since = now() - interval '15 minutes' where id = tests.id('site_a');
select tests.act_as_service();
select public.catalog_update_begin('company-a', repeat('a', 40), 5001) ->> 'catalogVersion' as v \gset
reset role;
select tests.edit_a();
select tests.act_as_service();
select is(
  public.catalog_update_finish('company-a', 5001, 'release-5001', repeat('a', 40), :'v'::bigint),
  '{"stillPending": true}'::jsonb,
  'the build finishes with an edit still pending'
);
reset role;
select ok(
  (select changes_pending_since = now() from public.sites where id = tests.id('site_a')),
  'the pending clock restarts at the end of the build'
);
-- Still editing 30 seconds ago: neither the debounce nor the 10-minute maximum is due yet.
update public.sites set last_change_at = now() - interval '30 seconds' where id = tests.id('site_a');
select tests.act_as_service();
select is_empty($$ select * from tests.claimed() $$, 'no back-to-back build while the owner keeps editing');
reset role;

select * from finish();
rollback;
