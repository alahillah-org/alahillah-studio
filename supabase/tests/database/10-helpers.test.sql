-- The policy helpers in schema private, tested directly.
begin;
\ir _helpers.psql

select plan(22);

-- Shape: security definer (they read memberships/staff_profiles past RLS), stable, pinned path.
select ok(
  (select bool_and(p.prosecdef and p.provolatile = 's' and p.proconfig @> array['search_path=""'])
   from pg_proc p
   where p.oid in (
     'private.member_company_ids()'::regprocedure,
     'private.is_company_member(uuid)'::regprocedure,
     'private.is_agency_staff()'::regprocedure
   )),
  'membership and staff helpers are stable security definer functions with an empty search_path'
);

-- anon can't even reach the schema.
select tests.act_as_anon();
select throws_ok($$ select private.is_agency_staff() $$, '42501', 'permission denied for schema private', 'anon cannot call the helpers');
reset role;

-- is_company_member / member_company_ids ------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select ok(private.is_company_member(tests.id('company_a')), 'owner A is a member of company A');
select ok(not private.is_company_member(tests.id('company_b')), 'owner A is not a member of company B');
select ok(not private.is_company_member(null), 'nobody is a member of a null company');
select results_eq($$ select private.member_company_ids() $$, $$ values (tests.id('company_a')) $$, 'owner A belongs to company A only');
reset role;

select tests.act_as(tests.id('member_a'));
select ok(private.is_company_member(tests.id('company_a')), 'member A (company staff role) is a member of company A');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select ok(not private.is_company_member(tests.id('company_a')), 'agency staff are not members of any company');
select is_empty($$ select private.member_company_ids() $$, 'agency staff have no memberships');
reset role;

-- Without a user (sub claim missing), nothing matches.
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
set local role authenticated;
select ok(not private.is_company_member(tests.id('company_a')), 'no sub claim: not a member');
select ok(not private.is_agency_staff(), 'no sub claim: not staff');
reset role;

-- is_agency_staff: staff profile AND aal2 --------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select ok(private.is_agency_staff(), 'staff with aal2 are agency staff');
reset role;
select tests.act_as(tests.id('staff'), 'aal1');
select ok(not private.is_agency_staff(), 'staff with aal1 are not');
reset role;
select set_config('request.jwt.claims', json_build_object('sub', tests.id('staff'), 'role', 'authenticated')::text, true);
set local role authenticated;
select ok(not private.is_agency_staff(), 'staff with no aal claim are not (missing claim fails closed)');
reset role;
select tests.act_as(tests.id('owner_a'), 'aal2');
select ok(not private.is_agency_staff(), 'aal2 without a staff profile is not');
reset role;

-- The legacy single-claim setting is not enough to fake aal2: auth.jwt() reads only
-- request.jwt.claims, so this is aal1 no matter what.
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', tests.id('staff')::text, true);
set local role authenticated;
select ok(not private.is_agency_staff(), 'request.jwt.claim.sub alone gives no aal2');
reset role;
select set_config('request.jwt.claim.sub', '', true);

-- is_valid_photo_path ---------------------------------------------------------------------------
select ok(private.is_valid_photo_path('companies/00000000-0000-4000-a000-00000000000a/front_1.jpg'), 'a plain file in a company folder is valid');
select ok(not private.is_valid_photo_path('companies/00000000-0000-4000-a000-00000000000a/../x.jpg'), '".." is invalid');
select ok(not private.is_valid_photo_path('companies/00000000-0000-4000-a000-00000000000a//x.jpg'), '"//" is invalid');
select ok(not private.is_valid_photo_path('companies/00000000-0000-4000-A000-00000000000A/x.jpg'), 'an uppercase uuid is invalid');
select ok(not private.is_valid_photo_path('companies/00000000-0000-4000-a000-00000000000a/'), 'a folder without a file is invalid');
select ok(not private.is_valid_photo_path(null), 'null is invalid');

select * from finish();
rollback;
