-- M1-01 · Marketplace foundation: secure defaults and the extensions later prompts rely on
-- (docs/plan/marketplace-plan.md §3; docs/research/2026-10-31-M1-01-foundation.md section 3).
-- No tables yet: listings, categories and orders arrive with M1-04 onwards.

-- Grants: the same defaults as the studio's first migration (supabase/migrations/
-- 20260930192618_secure_defaults.sql). Supabase is removing automatic Data API grants on new
-- tables while the local CLI still grants everything; revoking them here makes both behave the
-- same, so every table grants exactly what each role needs next to its RLS policies.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

-- New functions are still executable by PUBLIC: a per-schema default cannot remove that built-in
-- grant (postgresql.org/docs/17/sql-alterdefaultprivileges.html). Every function therefore
-- revokes it itself, and tests/database/00-guards.test.sql fails on any function anon can run.

-- Distance search for "laundries near me" (M1-04, M1-07). In `extensions`, so PostGIS's own
-- table (spatial_ref_sys) stays out of the exposed `public` schema.
create extension if not exists postgis with schema extensions;

-- Fuzzy Arabic and English name search for listings and the import's duplicate check (M1-04).
create extension if not exists pg_trgm with schema extensions;

-- Scheduled jobs inside the database (slot generation, expiring claims; plan §3). pg_cron is not
-- relocatable: it always installs into pg_catalog and creates its own `cron` schema, whatever
-- schema is named, so this uses Supabase's documented form.
create extension if not exists pg_cron with schema pg_catalog;
