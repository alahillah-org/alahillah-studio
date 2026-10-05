-- Catalog changes mark only the edited company's site pending (P0-05; statement-level since P1-04).
-- The trigger runs in the owner's own transaction, although owners cannot write sites themselves.
-- Categories, photos and the activity log: 17-activity-log.test.sql.
begin;
\ir _helpers.psql

select plan(18);

-- Both seeded sites start clean.
select results_eq(
  $$ select catalog_version, changes_pending_since is null, last_change_at is null
     from public.sites where id in (tests.id('site_a'), tests.id('site_b')) order by slug $$,
  $$ values (0::bigint, true, true), (0::bigint, true, true) $$,
  'both sites start with nothing pending'
);

-- Owner A renames a service --------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ update public.services set name = '{"en": "Haircut and wash", "ar": "قص وغسيل"}'
     where id = tests.id('service_a1') returning id $$,
  'owner A renames a company A service'
);
reset role;

select results_eq(
  $$ select catalog_version, changes_pending_since = now(), last_change_at = now()
     from public.sites where id = tests.id('site_a') $$,
  $$ values (1::bigint, true, true) $$,
  'the company A site is pending, with version 1'
);
select results_eq(
  $$ select catalog_version, changes_pending_since is null
     from public.sites where id = tests.id('site_b') $$,
  $$ values (0::bigint, true) $$,
  'the company B site is untouched'
);

-- Rewriting the same values is not a change ----------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ update public.services set name = name, sort = sort where id = tests.id('service_a1') returning id $$,
  'owner A saves a service without changing it'
);
reset role;
select is(
  (select catalog_version from public.sites where id = tests.id('site_a')), 1::bigint,
  'a no-op update does not bump the version'
);

-- The first pending time is kept; the latest change time moves ------------------------------------
update public.sites
set changes_pending_since = now() - interval '5 minutes', last_change_at = now() - interval '5 minutes'
where id = tests.id('site_a');

select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ insert into public.services (company_id, name, sort) values (tests.id('company_a'), '{"en": "Shave", "ar": "حلاقة"}', 3) returning id $$,
  'owner A adds a service'
);
reset role;
select results_eq(
  $$ select catalog_version, changes_pending_since = now() - interval '5 minutes', last_change_at = now()
     from public.sites where id = tests.id('site_a') $$,
  $$ values (2::bigint, true, true) $$,
  'an insert bumps the version and the last change time, and keeps the first pending time'
);

select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ update public.services set deleted_at = now() where id = tests.id('service_a2') returning id $$,
  'owner A soft-deletes a service'
);
reset role;
select is(
  (select catalog_version from public.sites where id = tests.id('site_a')), 3::bigint,
  'a soft delete bumps the version'
);

-- Hard delete (agency staff with aal2) ---------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select isnt_empty(
  $$ delete from public.services where id = tests.id('service_a2') returning id $$,
  'staff with aal2 hard-delete a service'
);
reset role;
select is(
  (select catalog_version from public.sites where id = tests.id('site_a')), 4::bigint,
  'a hard delete bumps the version'
);
select is(
  (select catalog_version from public.sites where id = tests.id('site_b')), 0::bigint,
  'company B is still untouched after every company A change'
);

-- Owner B cannot reach a company A service, so nothing is marked ----------------------------------
select tests.act_as(tests.id('owner_b'));
select is_empty(
  $$ update public.services set sort = 9 where id = tests.id('service_a1') returning id $$,
  'owner B cannot update a company A service'
);
reset role;
select is(
  (select catalog_version from public.sites where id = tests.id('site_a')), 4::bigint,
  'owner B''s attempt does not mark the company A site'
);

-- Owner B's change marks only company B -------------------------------------------------------------
select tests.act_as(tests.id('owner_b'));
select isnt_empty(
  $$ update public.services set sort = 2 where id = tests.id('service_b1') returning id $$,
  'owner B reorders a company B service'
);
reset role;
select results_eq(
  $$ select slug, catalog_version from public.sites
     where id in (tests.id('site_a'), tests.id('site_b')) order by slug $$,
  $$ values ('company-a'::text, 4::bigint), ('company-b'::text, 1::bigint) $$,
  'owner B bumps only the company B site'
);

-- Moving a service between companies (secret key only) changes both catalogs ------------------------
-- Its category belongs to company A, so the move clears it (the composite key forbids a cross-company
-- reference).
update public.services set company_id = tests.id('company_b'), category_id = null where id = tests.id('service_a1');
select results_eq(
  $$ select slug, catalog_version from public.sites
     where id in (tests.id('site_a'), tests.id('site_b')) order by slug $$,
  $$ values ('company-a'::text, 5::bigint), ('company-b'::text, 2::bigint) $$,
  'a move marks both companies'' sites'
);

select * from finish();
rollback;
