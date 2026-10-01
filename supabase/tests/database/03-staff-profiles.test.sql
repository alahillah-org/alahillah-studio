-- staff_profiles: who is agency staff. Nobody signed in can write it (not even staff with aal2),
-- so no session can make itself or anyone else staff. Only the secret key writes it.
begin;
\ir _helpers.psql

select plan(19);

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

-- The secret key manages staff.
select tests.act_as_service();
select isnt_empty($$ insert into public.staff_profiles (user_id, role) values (tests.id('owner_b'), 'developer') returning user_id $$, 'service_role can add a staff profile');
reset role;

-- A staff profile without aal2 still gives no company access (checked on a table with data).
select tests.act_as(tests.id('owner_b'), 'aal1');
select results_eq($$ select id from public.companies $$, $$ values (tests.id('company_b')) $$, 'a new staff member at aal1 sees only their own company');
reset role;
select tests.act_as(tests.id('owner_b'), 'aal2');
select ok((select count(*) from public.companies) >= 2, 'the same user at aal2 sees every company');
reset role;

select * from finish();
rollback;
