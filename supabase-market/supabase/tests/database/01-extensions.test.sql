-- The extensions the marketplace relies on (docs/plan/marketplace-plan.md §3), each in the schema
-- the foundation migration put it in.
begin;

select plan(6);

select has_extension('extensions', 'postgis', 'PostGIS is installed in extensions');
select has_extension('extensions', 'pg_trgm', 'pg_trgm is installed in extensions');
-- pg_cron is not relocatable: it always lives in pg_catalog, with its jobs in the cron schema.
select has_extension('pg_catalog', 'pg_cron', 'pg_cron is installed (in pg_catalog)');
select has_schema('cron', 'pg_cron created its cron schema');

-- They work, not just exist.
select is(
  extensions.st_distance(
    extensions.st_makepoint(49.6583, 27.0046)::extensions.geography,
    extensions.st_makepoint(49.6583, 27.0046)::extensions.geography
  ),
  0::double precision,
  'PostGIS computes a geography distance'
);
select ok(
  extensions.similarity('مغسلة الجبيل', 'مغسلة الجبيل الصناعية') > 0.3,
  'pg_trgm scores similar Arabic names'
);

select * from finish();
rollback;
