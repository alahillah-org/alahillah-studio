-- memberships: members see their company's members; only agency staff (aal2) change them.
-- The key escalation to rule out: an owner adding themselves to another company.
begin;
\ir _helpers.psql

select plan(26);

select count(*) as membership_count from public.memberships \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select user_id from public.memberships $$, '42501', 'permission denied for table memberships', 'anon cannot select memberships');
select throws_ok($$ insert into public.memberships (user_id, company_id, role) values (tests.id('owner_a'), tests.id('company_b'), 'owner') $$, '42501', 'permission denied for table memberships', 'anon cannot insert memberships');
select throws_ok($$ update public.memberships set role = 'owner' $$, '42501', 'permission denied for table memberships', 'anon cannot update memberships');
select throws_ok($$ delete from public.memberships $$, '42501', 'permission denied for table memberships', 'anon cannot delete memberships');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select set_eq(
  $$ select user_id from public.memberships $$,
  $$ values (tests.id('owner_a')), (tests.id('member_a')) $$,
  'owner A sees the members of company A only'
);
select throws_ok(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('owner_a'), tests.id('company_b'), 'owner') $$,
  '42501', 'new row violates row-level security policy for table "memberships"',
  'owner A cannot add themselves to company B'
);
select throws_ok(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('owner_b'), tests.id('company_a'), 'staff') $$,
  '42501', 'new row violates row-level security policy for table "memberships"',
  'owner A cannot add members to company A either (agency-managed)'
);
select is_empty($$ update public.memberships set role = 'staff' where company_id = tests.id('company_b') returning user_id $$, 'owner A cannot change company B memberships');
select is_empty($$ update public.memberships set role = 'owner' where user_id = tests.id('member_a') returning user_id $$, 'owner A cannot promote a member of company A');
select throws_ok(
  $$ update public.memberships set company_id = tests.id('company_b') where user_id = tests.id('owner_a') $$,
  '42501', 'permission denied for table memberships',
  'company_id is not updatable (no moving a membership to company B)'
);
select is_empty($$ delete from public.memberships where company_id = tests.id('company_b') returning user_id $$, 'owner A cannot delete company B memberships');
reset role;
select is((select count(*) from public.memberships), :'membership_count'::bigint, 'no membership was added or removed');

-- agency staff without aal2 ------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select user_id from public.memberships $$, 'staff without aal2 see no membership');
select throws_ok(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('staff'), tests.id('company_b'), 'owner') $$,
  '42501', 'new row violates row-level security policy for table "memberships"',
  'staff without aal2 cannot add a membership (not even their own)'
);
select is_empty($$ update public.memberships set role = 'staff' where company_id = tests.id('company_b') returning user_id $$, 'staff without aal2 cannot update memberships');
select is_empty($$ delete from public.memberships where company_id = tests.id('company_b') returning user_id $$, 'staff without aal2 cannot delete memberships');
reset role;

-- agency staff with aal2 ---------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.memberships), :'membership_count'::bigint, 'staff with aal2 see every membership');
select isnt_empty(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('owner_a'), tests.id('company_b'), 'staff') returning user_id $$,
  'staff with aal2 can add owner A to company B'
);
select isnt_empty($$ update public.memberships set role = 'owner' where user_id = tests.id('owner_a') and company_id = tests.id('company_b') returning user_id $$, 'staff with aal2 can change a role');
-- Agency staff never hold memberships (P1-04): a staff password at aal1 would reach the company.
select throws_ok(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('staff'), tests.id('company_a'), 'staff') $$,
  '23514', 'memberships: agency staff cannot be company members',
  'staff with aal2 cannot give an agency staff user a membership'
);
select throws_ok(
  $$ update public.memberships set user_id = tests.id('staff') where user_id = tests.id('member_a') $$,
  '42501', 'permission denied for table memberships',
  'user_id is not updatable, so a membership cannot be handed to a staff user either'
);
reset role;
-- The guard serialises per user (P1-04 review): a membership insert holds that user's advisory
-- lock until commit, so a concurrent staff_profiles insert for the same user waits and then sees
-- the committed membership. (Two sessions can't run inside pgTAP; this checks the lock is taken.)
select ok(
  exists (
    select 1 from pg_locks l
    where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.granted
      and l.classid::integer = hashtext('private.guard_staff_membership')
      and l.objid::integer = hashtext(tests.id('owner_a')::text)
  ),
  'adding owner A''s membership took the per-user guard lock'
);

-- Membership changes apply to the very next statement: policies look memberships up, they don't
-- trust claims in an old JWT.
select tests.act_as(tests.id('owner_a'));
select set_eq(
  $$ select id from public.companies $$,
  $$ values (tests.id('company_a')), (tests.id('company_b')) $$,
  'owner A sees company B as soon as the membership exists'
);
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select isnt_empty($$ delete from public.memberships where user_id = tests.id('owner_a') and company_id = tests.id('company_b') returning user_id $$, 'staff with aal2 can remove a membership');
reset role;

select tests.act_as(tests.id('owner_a'));
select results_eq($$ select id from public.companies $$, $$ values (tests.id('company_a')) $$, 'owner A loses company B as soon as the membership is removed');
reset role;

-- member A (company staff role) has no more rights than the owner here.
select tests.act_as(tests.id('member_a'));
select throws_ok(
  $$ insert into public.memberships (user_id, company_id, role) values (tests.id('member_a'), tests.id('company_b'), 'owner') $$,
  '42501', 'new row violates row-level security policy for table "memberships"',
  'member A cannot add themselves to company B'
);
reset role;

select * from finish();
rollback;
