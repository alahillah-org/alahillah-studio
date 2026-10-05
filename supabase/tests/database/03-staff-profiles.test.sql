-- staff_profiles: who is agency staff. Nobody signed in can write it (not even staff with aal2),
-- so no session can make itself or anyone else staff. Only the secret key writes it.
begin;
\ir _helpers.psql

select plan(21);

select count(*) as staff_count from public.staff_profiles \gset

-- anon ---------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select user_id from public.staff_profiles $$, '42501', 'permission denied for table staff_profiles', 'anon cannot select staff_profiles');
select throws_ok($$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_a'), 'admin') $$, '42501', 'permission denied for table staff_profiles', 'anon cannot insert staff_profiles');
select throws_ok($$ update public.staff_profiles set role = 'admin' $$, '42501', 'permission denied for table staff_profiles', 'anon cannot update staff_profiles');
select throws_ok($$ delete from public.staff_profiles $$, '42501', 'permission denied for table staff_profiles', 'anon cannot delete staff_profiles');
reset role;

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select is_empty($$ select user_id from public.staff_profiles $$, 'owner A sees no staff profile');
select throws_ok($$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_a'), 'admin') $$, '42501', 'permission denied for table staff_profiles', 'owner A cannot make themselves staff');
select throws_ok($$ update public.staff_profiles set role = 'admin' $$, '42501', 'permission denied for table staff_profiles', 'owner A cannot update staff_profiles');
select throws_ok($$ delete from public.staff_profiles $$, '42501', 'permission denied for table staff_profiles', 'owner A cannot delete staff_profiles');
reset role;

-- agency staff without aal2: may read their own row (the studio uses it to ask for 2FA) ------
select tests.act_as(tests.id('staff'), 'aal1');
select results_eq($$ select user_id from public.staff_profiles $$, $$ values (tests.id('staff')) $$, 'staff without aal2 see only their own profile');
select throws_ok($$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_a'), 'admin') $$, '42501', 'permission denied for table staff_profiles', 'staff without aal2 cannot add staff');
select throws_ok($$ update public.staff_profiles set role = 'admin' where user_id = tests.id('staff') $$, '42501', 'permission denied for table staff_profiles', 'staff without aal2 cannot change their role');
select throws_ok($$ delete from public.staff_profiles where user_id = tests.id('staff') $$, '42501', 'permission denied for table staff_profiles', 'staff without aal2 cannot delete a profile');
reset role;

-- agency staff with aal2: read all, still no writes (deliberate: prevents staff escalation) --
select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.staff_profiles), :'staff_count'::bigint, 'staff with aal2 see every staff profile');
select throws_ok($$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_a'), 'admin') $$, '42501', 'permission denied for table staff_profiles', 'staff with aal2 cannot add staff (secret key only)');
select throws_ok($$ update public.staff_profiles set role = 'admin' where user_id = tests.id('staff') $$, '42501', 'permission denied for table staff_profiles', 'staff with aal2 cannot change a staff role');
select throws_ok($$ delete from public.staff_profiles where user_id = tests.id('staff') $$, '42501', 'permission denied for table staff_profiles', 'staff with aal2 cannot delete a staff profile');
reset role;

-- The secret key manages staff. A new user (no memberships) for the positive case.
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-c000-000000000002', 'authenticated',
  'authenticated', 'staff-two@example.test', '{}', '{}', now(), now());

select tests.act_as_service();
select isnt_empty(
  $$ insert into public.staff_profiles (user_id, role) values ('00000000-0000-4000-c000-000000000002', 'developer') returning user_id $$,
  'service_role can add a staff profile'
);
-- A company member can't become agency staff (P1-04): their membership would keep working at aal1.
select throws_ok(
  $$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_b'), 'developer') $$,
  '23514', 'staff_profiles: company members cannot be agency staff',
  'service_role cannot make a company member agency staff'
);
reset role;

-- A staff profile without aal2 still gives no company access (checked on a table with data).
select tests.act_as('00000000-0000-4000-c000-000000000002', 'aal1');
select is_empty($$ select id from public.companies $$, 'a new staff member at aal1 sees no company');
reset role;
select tests.act_as('00000000-0000-4000-c000-000000000002', 'aal2');
select ok((select count(*) from public.companies) >= 2, 'the same user at aal2 sees every company');
reset role;
select is(
  (select count(*) from public.memberships where user_id = '00000000-0000-4000-c000-000000000002'), 0::bigint,
  'the new staff member holds no membership'
);

select * from finish();
rollback;
