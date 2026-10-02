-- sites (P0-05): members read their own company's site (the portal shows its build status);
-- agency staff with aal2 read all; nobody signed in writes it; anon nothing. The releases table is
-- private and reachable only through the catalog-update functions.
begin;
\ir _helpers.psql

select plan(22);

select count(*) as site_count from public.sites \gset

-- anon -----------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.sites $$, '42501', 'permission denied for table sites', 'anon cannot select sites');
select throws_ok($$ update public.sites set changes_pending_since = null $$, '42501', 'permission denied for table sites', 'anon cannot update sites');
reset role;

-- owner A --------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq($$ select id from public.sites $$, $$ values (tests.id('site_a')) $$, 'owner A sees only the company A site');
select throws_ok(
  $$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'owner-site') $$,
  '42501', 'permission denied for table sites', 'owner A cannot create a site'
);
select throws_ok(
  $$ update public.sites set changes_pending_since = null where id = tests.id('site_a') $$,
  '42501', 'permission denied for table sites', 'owner A cannot clear the pending flag of their own site'
);
select throws_ok(
  $$ update public.sites set live_commit_sha = repeat('c', 40) where id = tests.id('site_a') $$,
  '42501', 'permission denied for table sites', 'owner A cannot change the live design commit'
);
select throws_ok(
  $$ delete from public.sites where id = tests.id('site_b') $$,
  '42501', 'permission denied for table sites', 'owner A cannot delete a site'
);
select throws_ok(
  $$ select id from private.site_releases $$,
  '42501', 'permission denied for table site_releases', 'owner A cannot read releases'
);
reset role;

-- member A (company staff) ---------------------------------------------------------------------
select tests.act_as(tests.id('member_a'));
select results_eq($$ select id from public.sites $$, $$ values (tests.id('site_a')) $$, 'member A sees only the company A site');
reset role;

-- owner B --------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select results_eq($$ select id from public.sites $$, $$ values (tests.id('site_b')) $$, 'owner B sees only the company B site');
reset role;

-- An aal2 session alone is not agency staff ------------------------------------------------------
select tests.act_as(tests.id('owner_a'), 'aal2');
select results_eq($$ select id from public.sites $$, $$ values (tests.id('site_a')) $$, 'owner A with aal2 still sees only the company A site');
reset role;

-- agency staff -----------------------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.sites $$, 'staff without aal2 see no site');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.sites), :'site_count'::bigint, 'staff with aal2 see every site');
select throws_ok(
  $$ update public.sites set changes_pending_since = null where id = tests.id('site_b') $$,
  '42501', 'permission denied for table sites', 'staff with aal2 cannot write sites through the API either (spike)'
);
select throws_ok(
  $$ select id from private.site_releases $$,
  '42501', 'permission denied for table site_releases', 'staff with aal2 cannot read releases directly'
);
reset role;

-- The secret key: reads and seeds sites, never deletes; no direct access to releases -------------
select tests.act_as_service();
select is((select count(*) from public.sites), :'site_count'::bigint, 'service_role reads every site');
select isnt_empty(
  $$ update public.sites set live_commit_sha = repeat('c', 40) where id = tests.id('site_b') returning id $$,
  'service_role can update a site (seeding)'
);
select throws_ok($$ delete from public.sites where id = tests.id('site_b') $$, '42501', 'permission denied for table sites', 'service_role cannot delete sites');
select throws_ok($$ select id from private.site_releases $$, '42501', 'permission denied for schema private', 'service_role cannot read releases directly');
reset role;

-- Constraints ------------------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.sites (company_id, slug, live_commit_sha) values (tests.id('company_a'), 'bad-sha', 'main') $$,
  '23514', null, 'live_commit_sha must be a full commit SHA'
);
select throws_ok(
  $$ update public.sites set last_build_status = 'done' where id = tests.id('site_a') $$,
  '23514', null, 'last_build_status is one of the known values'
);
select throws_ok(
  $$ update public.sites set live_release_id = 'never-uploaded' where id = tests.id('site_a') $$,
  '23503', null, 'live_release_id must name a recorded release'
);

select * from finish();
rollback;
