-- catalog_update_begin (P0-05) after P1-04: catalog builds leave out hidden and removed services,
-- and the result is catalog format 1 (since P1-11 the full file: texts, photo, category, featured).
begin;
\ir _helpers.psql

select plan(4);

select tests.act_as(tests.id('owner_a'));
select isnt_empty(
  $$ update public.services set visible = false where id = tests.id('service_a2') returning id $$,
  'owner A hides a service'
);
select isnt_empty(
  $$ insert into public.services (company_id, name, sort, visible) values (tests.id('company_a'), '{"en": "Shave"}', 3, true) returning id $$,
  'owner A adds a visible service'
);
reset role;

select tests.act_as_service();
select public.catalog_update_begin('company-a', repeat('a', 40), 4001) as begun \gset
reset role;

select is(
  (select array_agg(s ->> 'id' order by ord) from jsonb_array_elements(:'begun'::jsonb -> 'services') with ordinality as t(s, ord)),
  array[tests.id('service_a1')::text, (select id::text from public.services where name = '{"en": "Shave"}')],
  'the build reads only visible, not removed services, in sort order'
);
select ok(
  (select bool_and(s - array['id', 'name', 'description', 'priceLabel', 'photo', 'category', 'featured', 'sort'] = '{}'::jsonb)
   from jsonb_array_elements(:'begun'::jsonb -> 'services') as t(s)),
  'each service carries only the fields of catalog format 1 (P1-11: the full catalog file)'
);

select * from finish();
rollback;
