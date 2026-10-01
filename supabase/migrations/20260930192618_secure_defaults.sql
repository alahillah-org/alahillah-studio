-- P0-02 · Secure defaults for every later migration.
--
-- Grants: Supabase is removing automatic Data API grants on new tables (github.com/orgs/supabase/
-- discussions/45329), while the local CLI still grants everything. Revoke the defaults so both
-- behave the same: every table grants exactly what each role needs, next to its RLS policies.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated, service_role;

-- New functions are still executable by PUBLIC: a per-schema default cannot remove that built-in
-- grant (postgresql.org/docs/17/sql-alterdefaultprivileges.html). Every function therefore
-- revokes it itself, and supabase/tests/database/00-lockdown.test.sql checks all of them.

-- Internal schema for helper functions and operational tables. It is not listed in
-- `[api] schemas` (supabase/config.toml), so the Data API never serves it.
create schema private;

revoke all on schema private from public;

-- Policies run as the caller, so `authenticated` needs usage to call the policy helpers.
-- Usage exposes nothing by itself: every object in the schema grants its own privileges.
grant usage on schema private to authenticated;
