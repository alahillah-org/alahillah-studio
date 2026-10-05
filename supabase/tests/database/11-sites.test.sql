-- sites (P0-05, P1-04): members read the portal columns of their own company's site; agency staff
-- with aal2 read all sites and create or remove site rows; only the secret key (CI) and the
-- functions write the rest; anon nothing. No signed-in user reads the design commit or the
-- GitHub run id. The releases table is private and reachable only through functions.
begin;
\ir _helpers.psql

select plan(45);

select count(*) as site_count from public.sites \gset

-- anon -----------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.sites $$, '42501', 'permission denied for table sites', 'anon cannot select sites');
select throws_ok($$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'anon-site') $$, '42501', 'permission denied for table sites', 'anon cannot insert sites');
select throws_ok($$ update public.sites set changes_pending_since = null $$, '42501', 'permission denied for table sites', 'anon cannot update sites');
select throws_ok($$ delete from public.sites $$, '42501', 'permission denied for table sites', 'anon cannot delete sites');
reset role;

-- owner A --------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select results_eq($$ select id from public.sites $$, $$ values (tests.id('site_a')) $$, 'owner A sees only the company A site');
select results_eq(
  $$ select slug, mode, hostnames, modules ? 'quotes', catalog_version, last_build_status from public.sites $$,
  $$ values ('company-a'::text, 'production'::text, '["company-a.example.test"]'::jsonb, true, 0::bigint, 'idle'::text) $$,
  'owner A reads the portal columns (mode, hostnames, modules, build status)'
);
select throws_ok(
  $$ select live_commit_sha from public.sites $$,
  '42501', 'permission denied for table sites', 'owner A cannot read the live design commit'
);
select throws_ok(
  $$ select last_build_run_id from public.sites $$,
  '42501', 'permission denied for table sites', 'owner A cannot read the GitHub run id'
);
select throws_ok(
  $$ select * from public.sites $$,
  '42501', 'permission denied for table sites', 'select * fails for signed-in users: columns must be listed'
);
select throws_ok(
  $$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'owner-site') $$,
  '42501', 'new row violates row-level security policy for table "sites"', 'owner A cannot create a site'
);
select throws_ok(
  $$ update public.sites set changes_pending_since = null where id = tests.id('site_a') $$,
  '42501', 'permission denied for table sites', 'owner A cannot clear the pending flag of their own site'
);
select throws_ok(
  $$ update public.sites set hostnames = '["evil.example.test"]' where id = tests.id('site_a') $$,
  '42501', 'permission denied for table sites', 'owner A cannot change the site''s hostnames'
);
select is_empty($$ delete from public.sites where id = tests.id('site_a') returning id $$, 'owner A cannot delete their own site');
select is_empty($$ delete from public.sites where id = tests.id('site_b') returning id $$, 'owner A cannot delete a company B site');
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

-- agency staff without aal2 ----------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.sites $$, 'staff without aal2 see no site');
select throws_ok(
  $$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'aal1-site') $$,
  '42501', 'new row violates row-level security policy for table "sites"', 'staff without aal2 cannot create a site'
);
select is_empty($$ delete from public.sites where id = tests.id('site_b') returning id $$, 'staff without aal2 cannot delete a site');
reset role;

-- agency staff with aal2 -------------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.sites), :'site_count'::bigint, 'staff with aal2 see every site');
select isnt_empty(
  $$ insert into public.sites (company_id, slug) values (tests.id('company_a'), 'company-a-second') returning id $$,
  'staff with aal2 can create a site row ("Use template")'
);
select results_eq(
  $$ select mode, hostnames, modules, catalog_version from public.sites where slug = 'company-a-second' $$,
  $$ values ('demo'::text, '[]'::jsonb, '{}'::jsonb, 0::bigint) $$,
  'a new site starts as a demo with no hostnames, no modules and nothing pending'
);
select throws_ok(
  $$ insert into public.sites (company_id, slug, live_commit_sha) values (tests.id('company_a'), 'with-commit', repeat('c', 40)) $$,
  '42501', 'permission denied for table sites', 'staff with aal2 cannot set the live commit (publish only)'
);
select isnt_empty(
  $$ delete from public.sites where slug = 'company-a-second' returning id $$,
  'staff with aal2 can remove a fresh site row (compensation)'
);
select throws_ok(
  $$ update public.sites set changes_pending_since = null where id = tests.id('site_b') $$,
  '42501', 'permission denied for table sites', 'staff with aal2 cannot rewrite sites (CI and the functions do)'
);
select throws_ok(
  $$ select live_commit_sha from public.sites $$,
  '42501', 'permission denied for table sites', 'staff with aal2 cannot read the live commit through the API either'
);
select throws_ok(
  $$ select id from private.site_releases $$,
  '42501', 'permission denied for table site_releases', 'staff with aal2 cannot read releases directly'
);
reset role;

insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id)
values ('rel-b-1', tests.id('site_b'), 'production', repeat('b', 40), 0, 1);
select tests.act_as(tests.id('staff'), 'aal2');
select throws_ok(
  $$ delete from public.sites where id = tests.id('site_b') $$,
  '23503', null, 'a site with releases cannot be deleted'
);
reset role;

-- The secret key: reads and writes sites (publish mirrors site.json), never deletes ---------------
select tests.act_as_service();
select is((select count(*) from public.sites), :'site_count'::bigint, 'service_role reads every site');
select isnt_empty(
  $$ select live_commit_sha from public.sites where id = tests.id('site_a') $$,
  'service_role reads the live commit (CI)'
);
select isnt_empty(
  $$ update public.sites
     set mode = 'production', hostnames = '["company-b.example.test", "www.company-b.example.test"]',
         modules = '{"display": {"enabled": true}}'
     where id = tests.id('site_b') returning id $$,
  'service_role can mirror mode, hostnames and modules at publish'
);
select throws_ok($$ delete from public.sites where id = tests.id('site_b') $$, '42501', 'permission denied for table sites', 'service_role cannot delete sites');
select throws_ok($$ select id from private.site_releases $$, '42501', 'permission denied for table site_releases', 'service_role cannot read releases directly');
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
select throws_ok(
  $$ update public.sites set mode = 'live' where id = tests.id('site_a') $$,
  '23514', null, 'mode is demo or production'
);
select throws_ok(
  $$ update public.sites set hostnames = '["Company-A.example.test"]' where id = tests.id('site_a') $$,
  '23514', null, 'hostnames are lower case'
);
select throws_ok(
  $$ update public.sites set hostnames = '["a.example.test", "a.example.test"]' where id = tests.id('site_a') $$,
  '23514', null, 'a hostname appears once in the list'
);
select throws_ok(
  $$ update public.sites set hostnames = '"a.example.test"' where id = tests.id('site_a') $$,
  '23514', null, 'hostnames is a list'
);
select throws_ok(
  $$ update public.sites set hostnames = '["company-b.example.test"]' where id = tests.id('site_a') $$,
  '23505', 'sites: hostname already used by another site', 'a hostname belongs to one site only'
);
select throws_ok(
  $$ update public.sites set modules = '[]' where id = tests.id('site_a') $$,
  '23514', null, 'modules is an object'
);
select throws_ok(
  $$ insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id, approval_note)
     values ('rel-a-x', tests.id('site_a'), 'production', repeat('a', 40), 0, 2, E'ok\u202e') $$,
  '23514', null, 'a release approval note follows the text rules'
);

select * from finish();
rollback;
