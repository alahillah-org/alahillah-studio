-- Catalog-wide guards that every later migration must keep passing. They list no table by name,
-- so they need no update when tables or functions are added: a table in `public` without RLS or
-- with a grant to anon, a function anon can execute, or a function without `search_path = ''`
-- fails here before any per-table test runs (the list-free checks of the studio's 00-lockdown).
begin;
\ir _helpers.psql

select plan(10);

-- The guard itself works: an unprotected table is reported, and stops being reported once RLS
-- is on. Both are rolled back with the test.
create table public.guard_probe (id integer primary key);
select is(
  array(select tests.tables_without_rls(array['public'])),
  array['guard_probe'],
  'the RLS guard reports a public table without RLS'
);
alter table public.guard_probe enable row level security;
select is_empty(
  $$ select tests.tables_without_rls(array['public']) $$,
  'the RLS guard is satisfied once RLS is enabled'
);
-- The default privileges from the foundation migration: a new table grants nothing to anon.
select is_empty(
  $$ select tests.anon_privileged_tables(array['public']) $$,
  'a new public table grants nothing to anon by default'
);
drop table public.guard_probe;

-- The function guard works: a new function is executable by anon through PUBLIC until it
-- revokes that, and an allowlisted signature is not reported.
create function public.guard_probe_fn(p_value integer) returns integer
language sql immutable set search_path = '' as $$ select p_value $$;
select is(
  array(select tests.anon_executable_functions(array['public'])),
  array['guard_probe_fn(integer)'],
  'the function guard reports a new function anon can execute'
);
select is_empty(
  $$ select tests.anon_executable_functions(array['public'], array['guard_probe_fn(integer)']) $$,
  'the function guard skips an allowlisted public RPC'
);
drop function public.guard_probe_fn(integer);

-- The real schema.
select is_empty(
  $$ select tests.tables_without_rls(array['public']) $$,
  'every table in public has RLS enabled'
);
select is_empty(
  $$ select tests.anon_privileged_tables(array['public']) $$,
  'anon has no privilege on any table in public'
);

select is_empty(
  $$ select tests.anon_executable_functions(array['public']) $$,
  'anon can execute no function in public'
);

-- Every function in public pins search_path to '' (security definer ones must; the rest do by
-- convention; .claude/rules/database.md). Extension functions are the extension's.
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_catalog.pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and not coalesce(p.proconfig @> array['search_path=""'], false)
       and not exists (
         select 1 from pg_catalog.pg_depend d
         where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e'
       ) $$,
  'every function in public sets search_path = '''''
);
-- The foundation migration's default privileges are in place for every API role.
select is_empty(
  $$ select d.defaclobjtype::text || ' ' || a.grantee::regrole::text
     from pg_catalog.pg_default_acl d
     cross join lateral pg_catalog.aclexplode(d.defaclacl) a
     where d.defaclrole = 'postgres'::regrole
       and d.defaclnamespace = 'public'::regnamespace
       and a.grantee in ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole) $$,
  'default privileges in public grant nothing to the API roles'
);

select * from finish();
rollback;
