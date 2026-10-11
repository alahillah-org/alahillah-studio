-- P1-11 release functions: the full catalog, recording demo and production releases, rollback,
-- failures and the event log. Only CI (service_role) may call them; nobody reads the events table.
begin;
\ir _helpers.psql

select plan(84);

-- A photo for service A1 (as postgres: storage rows are not needed for the catalog file).
insert into public.photos (id, company_id, storage_path, sha256, alt, focal_x, focal_y)
values (
  '00000000-0000-4000-8000-0000000000a1', tests.id('company_a'),
  'companies/00000000-0000-4000-a000-00000000000a/00000000-0000-4000-8000-0000000000a1.jpg',
  repeat('ab', 32), '{"en": "A haircut", "ar": "قص شعر"}', 0.25, 0.75
);
insert into public.photos (id, company_id, storage_path, deleted_at)
values (
  '00000000-0000-4000-8000-0000000000a2', tests.id('company_a'),
  'companies/00000000-0000-4000-a000-00000000000a/00000000-0000-4000-8000-0000000000a2.jpg', now()
);
update public.services set photo_id = '00000000-0000-4000-8000-0000000000a1' where id = tests.id('service_a1');
-- The photo change bumped the catalog version; start from a clean state.
update public.sites set changes_pending_since = null, live_release_id = null where id = tests.id('site_a');

-- Who may call them ------------------------------------------------------------------------------
create function tests.release_denials(p_label text)
returns setof text
language plpgsql
as $$
declare
  v_statement text;
begin
  foreach v_statement in array array[
    $s$select public.release_read('company-a')$s$,
    $s$select public.release_hostname_conflicts('company-a', '[]')$s$,
    $s$select public.record_release('company-a', 'r1', 'demo', repeat('a', 40), 0, 1, 'alahillah', null, '[]')$s$,
    $s$select * from public.release_history('company-a')$s$,
    $s$select public.record_rollback('company-a', 'r1', 1, 'alahillah')$s$,
    $s$select public.record_release_failure('company-a', 'publish', 1, 'alahillah')$s$,
    $s$select public.catalog_update_finish('company-a', 1, 'r1', repeat('a', 40), 0, '{}', 'alahillah')$s$
  ] loop
    return next throws_ok(v_statement, '42501', null, p_label || ': ' || split_part(v_statement, '(', 1));
  end loop;
end;
$$;

select tests.act_as_anon();
select * from tests.release_denials('anon');
reset role;
select tests.act_as(tests.id('owner_a'));
select * from tests.release_denials('owner A');
reset role;
select tests.act_as(tests.id('staff'), 'aal2');
select * from tests.release_denials('staff with aal2');
reset role;

select tests.act_as_service();
select throws_ok($$ select id from private.site_release_events $$, '42501', null, 'service_role cannot read the events table directly');
reset role;
select is(
  (select count(*)::integer from pg_proc where proname = 'catalog_update_finish' and pronamespace = 'public'::regnamespace),
  1,
  'catalog_update_finish has one signature (the actor is new, with a default for older callers)'
);

-- The catalog file ---------------------------------------------------------------------------------
select tests.act_as_service();
select public.release_read('company-a') as read \gset
reset role;

select is((:'read'::jsonb ->> 'companyId')::uuid, tests.id('company_a'), 'release_read names the site''s company');
select is((:'read'::jsonb ->> 'catalogVersion')::bigint, (select catalog_version from public.sites where id = tests.id('site_a')), 'release_read returns the current catalog version');
select is(
  :'read'::jsonb -> 'services' -> 0,
  jsonb_build_object(
    'id', tests.id('service_a1'),
    'name', '{"en": "Haircut", "ar": "قص الشعر"}'::jsonb,
    'description', '{"en": "Wash, cut and style.", "ar": "غسيل وقص وتصفيف."}'::jsonb,
    'priceLabel', '{"en": "From AED 50", "ar": "من 50 درهم"}'::jsonb,
    'photo', jsonb_build_object(
      'id', '00000000-0000-4000-8000-0000000000a1',
      'alt', '{"en": "A haircut", "ar": "قص شعر"}'::jsonb,
      'focal', jsonb_build_object('x', 0.25, 'y', 0.75)
    ),
    'category', null,
    'featured', true,
    'sort', 1
  ),
  'a service carries its texts, photo (alt and focal point), featured flag and sort'
);
select is(
  (:'read'::jsonb -> 'services' -> 1) ? 'description',
  false,
  'empty optional texts are left out'
);
select is(
  :'read'::jsonb -> 'photos',
  jsonb_build_array(jsonb_build_object(
    'id', '00000000-0000-4000-8000-0000000000a1',
    'storagePath', 'companies/00000000-0000-4000-a000-00000000000a/00000000-0000-4000-8000-0000000000a1.jpg',
    'sha256', repeat('ab', 32)
  )),
  'photos lists the company''s photos that are not removed, with storage path and hash'
);
select ok(
  (:'read'::jsonb -> 'photos')::text !~ '0000000000b',
  'release_read never returns another company''s data'
);

select tests.act_as_service();
select throws_ok($$ select public.release_read('nope') $$, '22023', 'release_read: unknown site', 'release_read refuses an unknown site');
select throws_ok($$ select public.release_read('Bad Slug') $$, '22023', 'release_read: invalid slug', 'release_read refuses a bad slug');
reset role;

select tests.act_as_service();
select public.catalog_update_begin('company-a', repeat('a', 40), 5001) as begun \gset
reset role;
select is(:'begun'::jsonb -> 'services', :'read'::jsonb -> 'services', 'catalog_update_begin returns the same full catalog');
select is(:'begun'::jsonb -> 'photos', :'read'::jsonb -> 'photos', 'catalog_update_begin returns the photos too');
update public.sites set last_build_status = 'idle', last_build_run_id = null where id = tests.id('site_a');

-- Demo releases ------------------------------------------------------------------------------------
select tests.act_as_service();
select is(
  public.record_release('company-b', 'demo-b-1', 'demo', repeat('c', 40), 0, 6001, 'alahillah', '1.0.0', '["Hero@1"]'),
  '{"kind": "demo", "release": "demo-b-1", "stillPending": false, "publishNumber": null, "previousRelease": null}'::jsonb,
  'a demo release is recorded'
);
reset role;
select is(
  (select row(kind, commit_sha, published_by, publish_number)::text from private.site_releases where id = 'demo-b-1'),
  row('demo', repeat('c', 40), 'alahillah', null::integer)::text,
  'the demo row has its kind, commit and actor, and no publish number'
);
select is(
  (select row(mode, live_release_id, live_commit_sha)::text from public.sites where id = tests.id('site_b')),
  row('demo', null::text, repeat('b', 40))::text,
  'a demo release never touches the site''s live settings'
);
select is(
  (select row(kind, release_id, actor)::text from private.site_release_events where release_id = 'demo-b-1'),
  row('demo', 'demo-b-1', 'alahillah')::text,
  'a demo event is logged'
);

select tests.act_as_service();
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-2', 'demo', repeat('c', 40), 0, 6002, 'alahillah', null, '[]', null, '{"hostnames": []}') $$,
  '22023', 'record_release: site settings are for production only', 'a demo cannot change site settings'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-1', 'demo', repeat('c', 40), 0, 6002, 'alahillah', null, '[]') $$,
  '23505', null, 'a release id is never reused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-3', 'demo', repeat('c', 40), 99, 6002, 'alahillah', null, '[]') $$,
  '22023', 'record_release: catalog_version is ahead of the site', 'a catalog version from the future is refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-3', 'live', repeat('c', 40), 0, 6002, 'alahillah', null, '[]') $$,
  '22023', 'record_release: invalid kind', 'an unknown kind is refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo/b', 'demo', repeat('c', 40), 0, 6002, 'alahillah', null, '[]') $$,
  '22023', 'record_release: invalid release_id', 'a release id with a slash is refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-3', 'demo', 'main', 0, 6002, 'alahillah', null, '[]') $$,
  '22023', 'record_release: invalid commit_sha', 'a branch name is not a commit'
);
select throws_ok(
  $$ select public.record_release('company-b', 'demo-b-3', 'demo', repeat('c', 40), 0, 6002, 'not a login!', null, '[]') $$,
  '22023', 'record_release: invalid actor', 'a malformed actor is refused'
);
reset role;

-- Production releases ------------------------------------------------------------------------------
select tests.act_as_service();
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', '  ',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}}') $$,
  '22023', 'record_release: an approval note is required', 'production needs an approval note'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": [], "modules": {}}') $$,
  '22023', 'record_release: invalid site settings', 'production needs at least one hostname'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["www.company-b.example.test"], "modules": {}, "mode": "demo"}') $$,
  '22023', 'record_release: invalid site settings', 'unknown site settings are refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["company-a.example.test"], "modules": {}}') $$,
  '23505', 'sites: hostname already used by another site', 'a hostname of another site is refused'
);
select throws_ok(
  $$ select public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '[]', 'ok',
       '{"hostnames": ["UPPER.example.test"], "modules": {}}') $$,
  '23514', null, 'an invalid hostname is refused by the sites constraint'
);
select is(
  public.record_release('company-b', 'prod-b-1', 'production', repeat('c', 40), 0, 7001, 'alahillah', '1.0.0', '["Hero@1"]',
    ' Approved by the customer on 2026-10-11 ',
    '{"hostnames": ["www.company-b.example.test"], "modules": {"display": {"enabled": true}}, "turnstileGroup": "prod_01"}'),
  '{"kind": "production", "release": "prod-b-1", "stillPending": false, "publishNumber": 1, "previousRelease": null}'::jsonb,
  'the first production release is number 1'
);
reset role;

select is(
  (select row(mode, live_release_id, live_commit_sha, live_catalog_version, hostnames, modules, turnstile_group, last_build_status)::text
   from public.sites where id = tests.id('site_b')),
  row('production', 'prod-b-1', repeat('c', 40), 0::bigint, '["www.company-b.example.test"]'::jsonb,
    '{"display": {"enabled": true}}'::jsonb, 'prod_01', 'succeeded')::text,
  'publish moves the live release and commit and mirrors mode, hostnames, modules and Turnstile group in one update'
);
select is(
  (select row(approval_note, published_by, engine_version, component_manifest)::text from private.site_releases where id = 'prod-b-1'),
  row('Approved by the customer on 2026-10-11', 'alahillah', '1.0.0', '["Hero@1"]'::jsonb)::text,
  'the release stores the trimmed approval note, actor, engine version and manifest'
);
select is(
  (select row(kind, previous_release_id, note)::text from private.site_release_events where release_id = 'prod-b-1'),
  row('publish', null::text, 'Approved by the customer on 2026-10-11')::text,
  'a publish event is logged with the note'
);

-- A catalog edit during the build keeps the site pending.
update public.sites set catalog_version = 3, changes_pending_since = now() - interval '1 minute' where id = tests.id('site_b');
select tests.act_as_service();
select is(
  public.record_release('company-b', 'prod-b-2', 'production', repeat('d', 40), 2, 7002, 'MayPhoo-GitHub', '1.0.1', '[]', 'v2',
    '{"hostnames": ["www.company-b.example.test", "company-b.example.test"], "modules": {}, "turnstileGroup": null}'),
  '{"kind": "production", "release": "prod-b-2", "stillPending": true, "publishNumber": 2, "previousRelease": "prod-b-1"}'::jsonb,
  'the second production release is number 2 and knows the previous one'
);
reset role;
select ok(
  (select changes_pending_since is not null and turnstile_group is null from public.sites where id = tests.id('site_b')),
  'a build that read an older catalog version leaves the site pending (and the group can be cleared)'
);
select tests.act_as_service();
select is(
  (public.record_release('company-b', 'prod-b-3', 'production', repeat('e', 40), 3, 7003, 'alahillah', null, '[]', 'v3',
    '{"hostnames": ["www.company-b.example.test"], "modules": {}}') ->> 'stillPending')::boolean,
  false,
  'a build of the current version clears pending'
);
reset role;
select ok(
  (select changes_pending_since is null from public.sites where id = tests.id('site_b')),
  'pending is cleared'
);

-- Hostname conflicts (before any switch) ---------------------------------------------------------------
select tests.act_as_service();
select is(
  public.release_hostname_conflicts('company-a', '["company-a.example.test", "www.company-b.example.test", "new.example.test"]'),
  array['www.company-b.example.test'],
  'a hostname of another site is reported; the site''s own and new ones are not'
);
select is(public.release_hostname_conflicts('company-b', '["www.company-b.example.test"]'), '{}'::text[], 'a site''s own hostname is no conflict');
select throws_ok($$ select public.release_hostname_conflicts('company-a', '["UPPER.test"]') $$, '22023', 'release_hostname_conflicts: invalid hostnames', 'malformed hostnames are refused');
reset role;

-- History and rollback -------------------------------------------------------------------------------
select tests.act_as_service();
select results_eq(
  $$ select release_id, kind, publish_number, is_live from public.release_history('company-b') $$,
  $$ values ('prod-b-3', 'production', 3, true), ('prod-b-2', 'production', 2, false), ('prod-b-1', 'production', 1, false) $$,
  'history lists published releases newest first (no demos) and marks the live one'
);
select throws_ok($$ select * from public.release_history('company-b', 0) $$, '22023', 'release_history: invalid limit', 'history refuses a bad limit');

select throws_ok($$ select public.record_rollback('company-b', 'prod-b-3', 8001, 'alahillah') $$, '22023', 'record_rollback: the release is already live', 'rolling back to the live release is refused');
select throws_ok($$ select public.record_rollback('company-b', 'demo-b-1', 8001, 'alahillah') $$, '22023', 'record_rollback: not a published release of this site', 'a demo is not a rollback target');
select throws_ok($$ select public.record_rollback('company-a', 'prod-b-1', 8001, 'alahillah') $$, '22023', 'record_rollback: not a published release of this site', 'another site''s release is not a rollback target');
select throws_ok($$ select public.record_rollback('company-b', 'missing', 8001, 'alahillah') $$, '22023', 'record_rollback: not a published release of this site', 'an unknown release is refused');
select is(
  public.record_rollback('company-b', 'prod-b-1', 8001, 'alahillah', 'v3 broke the menu'),
  jsonb_build_object('release', 'prod-b-1', 'previousRelease', 'prod-b-3', 'commitSha', repeat('c', 40)),
  'a rollback to an earlier release is recorded'
);
reset role;
select is(
  (select row(live_release_id, live_commit_sha, live_catalog_version)::text from public.sites where id = tests.id('site_b')),
  row('prod-b-1', repeat('c', 40), 0::bigint)::text,
  'the live release, design commit and catalog version move back together'
);
select is(
  (select row(kind, previous_release_id, actor, note)::text from private.site_release_events where kind = 'rollback'),
  row('rollback', 'prod-b-3', 'alahillah', 'v3 broke the menu')::text,
  'a rollback event is logged'
);

-- A rollback to an older catalog leaves the owner's newer changes pending (code review #3).
update public.sites
set catalog_version = 5, live_catalog_version = 3, changes_pending_since = null,
    last_build_status = 'failed', build_catalog_version = 5,
    last_change_at = now() - interval '3 minutes'
where id = tests.id('site_b');
select tests.act_as_service();
select is(
  (public.record_rollback('company-b', 'prod-b-2', 8002, 'alahillah') ->> 'release'),
  'prod-b-2',
  'a rollback to a release built from catalog version 2'
);
select results_eq(
  $$ select slug from public.claim_due_catalog_updates(10) $$,
  $$ values ('company-b'::text) $$,
  'the site is pending again and the cron claims it, even after a failed build'
);
reset role;
select is(
  (select row(live_release_id, live_catalog_version, last_build_status)::text from public.sites where id = tests.id('site_b')),
  row('prod-b-2', 2::bigint, 'queued')::text,
  'the rolled-back release is live and its catalog will be rebuilt'
);

-- Catalog updates now log events -----------------------------------------------------------------------
select tests.act_as_service();
select public.catalog_update_begin('company-a', repeat('a', 40), 9001) as begun2 \gset
select is(
  public.catalog_update_finish('company-a', 9001, 'cu-a-1', repeat('a', 40), (:'begun2'::jsonb ->> 'catalogVersion')::bigint, '{}', 'alahillah-catalog-dispatch[bot]'),
  '{"stillPending": false}'::jsonb,
  'a catalog update finishes with the new signature'
);
select throws_ok(
  $$ select public.catalog_update_finish('company-a', 9001, 'cu-a-2', repeat('a', 40), 0, '{}', 'bad actor') $$,
  '22023', 'catalog_update_finish: invalid actor', 'finish refuses a malformed actor'
);
reset role;
select is(
  (select row(r.published_by, e.kind, e.actor)::text from private.site_releases r join private.site_release_events e on e.release_id = r.id where r.id = 'cu-a-1'),
  row('alahillah-catalog-dispatch[bot]', 'catalog_update', 'alahillah-catalog-dispatch[bot]')::text,
  'the catalog update release and event carry the actor'
);

select tests.act_as_service();
select public.catalog_update_begin('company-a', repeat('a', 40), 9002) as begun3 \gset
select is(public.catalog_update_fail('company-a', 9002), true, 'a failed catalog update is marked');
select is(public.catalog_update_fail('company-a', 9002), false, 'a second fail changes nothing');
reset role;
select is(
  (select count(*)::integer from private.site_release_events where kind = 'failed' and failed_kind = 'catalog_update' and run_id = 9002),
  1,
  'exactly one failure event is logged'
);
select is(
  (select row(last_build_status, live_release_id)::text from public.sites where id = tests.id('site_a')),
  row('failed', 'cu-a-1')::text,
  'the failure keeps the live release (the portal reads last_build_status)'
);

-- Failures of demo, publish and rollback -----------------------------------------------------------------
select tests.act_as_service();
select is(public.record_release_failure('company-b', 'publish', 9101, 'alahillah', 'prod-b-2', 'screenshot step crashed'), true, 'a publish failure is logged');
select is(public.record_release_failure('company-b', 'demo', 9102, 'alahillah', 'not-recorded'), true, 'a failure can name a release that was never recorded');
select is(public.record_release_failure('unknown-site', 'demo', 9103, 'alahillah'), false, 'an unknown site logs nothing');
select throws_ok($$ select public.record_release_failure('company-b', 'catalog_update', 9104, 'alahillah') $$, '22023', 'record_release_failure: invalid kind', 'catalog updates use catalog_update_fail');
reset role;
select is(
  (select array_agg(row(failed_kind, release_id)::text order by run_id) from private.site_release_events where run_id in (9101, 9102)),
  array[row('publish', 'prod-b-2')::text, row('demo', null::text)::text],
  'failure events link only releases of that site that exist'
);

select * from finish();
rollback;
