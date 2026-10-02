-- Catalog-wide guarantees. They catch a forgotten `enable row level security`, a leftover grant
-- or an executable function before any per-table test runs. `supabase db advisors` misses some
-- of these (it has no lint for executable security definer functions).
begin;
\ir _helpers.psql

select plan(17);

-- Every table in the exposed and private schemas has RLS on.
select tables_are(
  'public',
  array['companies', 'memberships', 'request_events', 'requests', 'services', 'sites', 'staff_profiles'],
  'public has exactly the P0-02 and P0-05 tables'
);
select tables_are('private', array['request_counters', 'site_releases'], 'private has exactly the counter and release tables');
select is_empty(
  $$ select c.oid::regclass::text
     from pg_class c
     where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
       and c.relkind in ('r', 'p')
       and not c.relrowsecurity $$,
  'RLS is enabled on every table in public and private'
);

-- anon holds no privilege on any table or column (it is denied before RLS is even evaluated).
select is_empty(
  $$ select c.oid::regclass::text
     from pg_class c
     where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
       and c.relkind in ('r', 'p', 'v', 'm')
       and (
         has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
         or has_any_column_privilege('anon', c.oid, 'select, insert, update, references')
       ) $$,
  'anon has no privilege on any table in public or private'
);
select ok(not has_schema_privilege('anon', 'private', 'usage'), 'anon has no usage on schema private');

-- The counter table is reachable only by its owner (through submit_request).
select is_empty(
  $$ select r.rolname
     from pg_roles r
     where r.rolname in ('anon', 'authenticated', 'service_role')
       and has_table_privilege(r.rolname, 'private.request_counters', 'select, insert, update, delete, truncate') $$,
  'no API role has any privilege on private.request_counters'
);
-- Releases are written only by catalog_update_finish (P0-05).
select is_empty(
  $$ select r.rolname
     from pg_roles r
     where r.rolname in ('anon', 'authenticated', 'service_role')
       and has_table_privilege(r.rolname, 'private.site_releases', 'select, insert, update, delete, truncate') $$,
  'no API role has any privilege on private.site_releases'
);

-- No API role may truncate, reference or trigger anything (only select/insert/update/delete as granted).
select is_empty(
  $$ select c.oid::regclass::text || ' ' || r.rolname
     from pg_class c
     cross join pg_roles r
     where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace)
       and c.relkind in ('r', 'p')
       and r.rolname in ('authenticated', 'service_role')
       and has_table_privilege(r.rolname, c.oid, 'truncate, references, trigger') $$,
  'authenticated and service_role cannot truncate, reference or trigger any table'
);

-- Executable functions: exactly the allowlist. (New functions get EXECUTE for PUBLIC, and a
-- per-schema default can't remove it, so each function must revoke it; this checks they did.)
select set_eq(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and has_function_privilege('anon', p.oid, 'execute') $$,
  array[]::text[],
  'anon can execute no function in public or private'
);
select set_eq(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  array[
    'private.member_company_ids()',
    'private.is_company_member(uuid)',
    'private.is_agency_staff()',
    'private.is_valid_photo_path(text)'
  ],
  'authenticated can execute only the policy helpers'
);
select set_eq(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and has_function_privilege('service_role', p.oid, 'execute') $$,
  array[
    'submit_request(uuid,text,text,text,text,text,text,text,boolean)',
    'claim_due_catalog_updates(integer)',
    'record_catalog_update_dispatch(uuid,bigint)',
    'release_catalog_update_claim(uuid)',
    'fail_catalog_update_claim(uuid)',
    'catalog_update_begin(text,text,bigint)',
    'catalog_update_finish(text,bigint,text,text,bigint,jsonb)',
    'catalog_update_fail(text,bigint)'
  ],
  'service_role can execute only submit_request and the catalog-update functions'
);

-- Every function pins search_path to '' (security definer ones must; the rest do by convention).
select is_empty(
  $$ select p.oid::regprocedure::text
     from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and not coalesce(p.proconfig @> array['search_path=""'], false) $$,
  'every function in public and private sets search_path = '''''
);

-- Policies: never `true`, always `to authenticated`.
select is_empty(
  $$ select schemaname || '.' || tablename || ' ' || policyname
     from pg_policies
     where schemaname in ('public', 'private', 'storage')
       and (qual = 'true' or with_check = 'true') $$,
  'no policy is `using (true)` or `with check (true)`'
);
select is_empty(
  $$ select schemaname || '.' || tablename || ' ' || policyname
     from pg_policies
     where (schemaname in ('public', 'private') or policyname like 'photos\_%')
       and roles <> '{authenticated}' $$,
  'every P0-02 policy applies to authenticated only'
);

-- The default privileges for tables and functions created later by postgres grant nothing.
select is_empty(
  $$ select d.defaclobjtype::text || ' ' || a.grantee::regrole::text
     from pg_default_acl d
     cross join lateral aclexplode(d.defaclacl) a
     where d.defaclrole = 'postgres'::regrole
       and d.defaclnamespace = 'public'::regnamespace
       and a.grantee in ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole) $$,
  'default privileges in public grant nothing to the API roles'
);

-- Behaviour, not only the catalog: a brand-new table is invisible to the API roles, but a
-- brand-new function is still executable by PUBLIC (the built-in default). This documents why
-- every migration must revoke EXECUTE on each function it creates.
create table public.probe_table (id integer);
create function public.probe_function() returns integer language sql set search_path = '' as $$ select 1 $$;
select ok(
  not has_table_privilege('anon', 'public.probe_table', 'select')
    and not has_table_privilege('authenticated', 'public.probe_table', 'select'),
  'a new table in public grants nothing to anon or authenticated'
);
select ok(
  has_function_privilege('anon', 'public.probe_function()', 'execute'),
  'a new function in public is still executable by PUBLIC: revoke it per function'
);

select * from finish();
rollback;
