-- reorder_services / reorder_service_categories (P1-04): one call sets the order of a list, under
-- the caller's own RLS (security invoker). An id the caller can't change fails the whole call.
begin;
\ir _helpers.psql

select plan(24);

-- Who may call them -----------------------------------------------------------------------------
select ok(has_function_privilege('authenticated', 'public.reorder_services(uuid,uuid[])', 'execute'), 'signed-in users can reorder services');
select ok(not has_function_privilege('anon', 'public.reorder_services(uuid,uuid[])', 'execute'), 'anon cannot reorder services');
select ok(not has_function_privilege('service_role', 'public.reorder_services(uuid,uuid[])', 'execute'), 'the secret key has no reason to reorder');
select ok(has_function_privilege('authenticated', 'public.reorder_service_categories(uuid,uuid[])', 'execute'), 'signed-in users can reorder categories');
select ok(not has_function_privilege('anon', 'public.reorder_service_categories(uuid,uuid[])', 'execute'), 'anon cannot reorder categories');
select ok(
  (select not p.prosecdef and p.proconfig @> array['search_path=""']
   from pg_proc p where p.oid = 'public.reorder_services(uuid,uuid[])'::regprocedure),
  'reorder_services runs as the caller (RLS applies) with an empty search_path'
);

-- owner A ------------------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select is(
  public.reorder_services(tests.id('company_a'), array[tests.id('service_a2'), tests.id('service_a1')]),
  2, 'owner A reorders company A services'
);
select results_eq(
  $$ select id, sort from public.services where company_id = tests.id('company_a') order by sort $$,
  $$ values (tests.id('service_a2'), 1), (tests.id('service_a1'), 2) $$,
  'the list order becomes sort 1..n'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[tests.id('service_a1'), tests.id('service_b1')]) $$,
  '22023', 'reorder_services: unknown id', 'a company B service in the list fails the whole call'
);
select results_eq(
  $$ select id, sort from public.services where company_id = tests.id('company_a') order by sort $$,
  $$ values (tests.id('service_a2'), 1), (tests.id('service_a1'), 2) $$,
  'the failed call changed nothing'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_b'), array[tests.id('service_b1')]) $$,
  '22023', 'reorder_services: unknown id', 'owner A cannot reorder company B services'
);
select throws_ok(
  $$ select public.reorder_services(null, array[tests.id('service_a1')]) $$,
  '22023', 'reorder_services: invalid company_id', 'a missing company is refused'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[]::uuid[]) $$,
  '22023', 'reorder_services: invalid ids', 'an empty list is refused'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[tests.id('service_a1'), tests.id('service_a1')]) $$,
  '22023', 'reorder_services: invalid ids', 'a repeated id is refused'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[tests.id('service_a1'), null]) $$,
  '22023', 'reorder_services: invalid ids', 'a null id is refused'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[array[tests.id('service_a1')]]) $$,
  '22023', 'reorder_services: invalid ids', 'a two-dimensional list is refused'
);
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), (select array_agg(gen_random_uuid()) from generate_series(1, 501))) $$,
  '22023', 'reorder_services: invalid ids', 'more than 500 ids are refused'
);
select is(
  public.reorder_service_categories(tests.id('company_a'), array[tests.id('category_a2'), tests.id('category_a1')]),
  2, 'owner A reorders company A categories'
);
select throws_ok(
  $$ select public.reorder_service_categories(tests.id('company_a'), array[tests.id('category_b1')]) $$,
  '22023', 'reorder_service_categories: unknown id', 'owner A cannot reorder a company B category'
);
reset role;
select results_eq(
  $$ select sort from public.service_categories where id = tests.id('category_b1') $$,
  $$ values (1) $$,
  'the company B category is unchanged'
);

-- agency staff -------------------------------------------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal1');
select throws_ok(
  $$ select public.reorder_services(tests.id('company_b'), array[tests.id('service_b1')]) $$,
  '22023', 'reorder_services: unknown id', 'staff without aal2 cannot reorder'
);
reset role;
insert into public.services (id, company_id, name, sort)
values ('00000000-0000-4000-d000-0000000000b2', tests.id('company_b'), '{"en": "Polish"}', 2);
select tests.act_as(tests.id('staff'), 'aal2');
select is(
  public.reorder_services(tests.id('company_b'), array['00000000-0000-4000-d000-0000000000b2', tests.id('service_b1')]),
  2, 'staff with aal2 reorder company B services'
);
reset role;
select results_eq(
  $$ select action, actor_kind, data from public.activity_log
     where company_id = tests.id('company_b') and action = 'reorder' $$,
  $$ values ('reorder'::text, 'agency'::text,
       jsonb_build_object('ids', jsonb_build_array('00000000-0000-4000-d000-0000000000b2', tests.id('service_b1')))) $$,
  'the reorder is one activity entry listing the new order'
);

-- anon ---------------------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok(
  $$ select public.reorder_services(tests.id('company_a'), array[tests.id('service_a1')]) $$,
  '42501', 'permission denied for function reorder_services', 'anon cannot call it'
);
reset role;

select * from finish();
rollback;
