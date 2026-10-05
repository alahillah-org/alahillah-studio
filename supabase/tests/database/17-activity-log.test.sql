-- activity_log (P1-04): every catalog change (services, categories, photos) is recorded with who,
-- what and when, in the writer's transaction, and marks only that company's site pending.
-- Members and agency staff (aal2) read their companies' entries; nobody writes one directly, not
-- even the secret key; anon nothing.
begin;
\ir _helpers.psql

select plan(34);

-- Start from an empty log (the seed's inserts were logged as "system").
delete from public.activity_log;

-- Changes by owner A ---------------------------------------------------------------------------
select tests.act_as(tests.id('owner_a'));
select lives_ok(
  $$ insert into public.services (company_id, name, sort)
     values (tests.id('company_a'), '{"en": "Shave", "ar": "حلاقة"}', 3) $$,
  'owner A adds a service'
);
select lives_ok(
  $$ update public.services set name = '{"en": "Haircut", "ar": "قص"}', featured = false where id = tests.id('service_a1') $$,
  'owner A edits a service'
);
select lives_ok($$ update public.services set name = name where id = tests.id('service_a1') $$, 'owner A saves a service unchanged');
select lives_ok($$ select public.reorder_services(tests.id('company_a'), array[tests.id('service_a2'), tests.service_id(tests.id('company_a'), 'Shave'), tests.id('service_a1')]) $$, 'owner A reorders three services');
select lives_ok($$ update public.services set deleted_at = now() where id = tests.id('service_a2') $$, 'owner A removes a service');
select lives_ok($$ update public.services set deleted_at = null where id = tests.id('service_a2') $$, 'owner A restores it');
select lives_ok($$ insert into public.service_categories (company_id, name) values (tests.id('company_a'), '{"en": "Nails"}') $$, 'owner A adds a category');
select lives_ok(
  $$ insert into public.photos (company_id, storage_path) values (tests.id('company_a'), 'companies/00000000-0000-4000-a000-00000000000a/a.jpg') $$,
  'owner A records a photo'
);
reset role;

select results_eq(
  $$ select action, entity_type, entity_id, data, actor_id, actor_kind
     from public.activity_log
     where company_id = tests.id('company_a') and entity_type = 'service'
     order by case action when 'create' then 1 when 'update' then 2 when 'reorder' then 3 when 'remove' then 4 else 5 end $$,
  $$ values
       ('create'::text, 'service'::text, tests.service_id(tests.id('company_a'), 'Shave'),
        '{"name": {"en": "Shave", "ar": "حلاقة"}}'::jsonb, tests.id('owner_a'), 'member'::text),
       ('update', 'service', tests.id('service_a1'),
        '{"name": {"en": "Haircut", "ar": "قص"}, "fields": ["featured", "name"]}'::jsonb, tests.id('owner_a'), 'member'),
       ('reorder', 'service', null::uuid,
        jsonb_build_object('ids', jsonb_build_array(tests.id('service_a2'), tests.service_id(tests.id('company_a'), 'Shave'), tests.id('service_a1'))),
        tests.id('owner_a'), 'member'),
       ('remove', 'service', tests.id('service_a2'),
        '{"name": {"en": "Beard trim"}, "fields": ["deleted_at"]}'::jsonb, tests.id('owner_a'), 'member'),
       ('restore', 'service', tests.id('service_a2'),
        '{"name": {"en": "Beard trim"}, "fields": ["deleted_at"]}'::jsonb, tests.id('owner_a'), 'member') $$,
  'service changes are logged: create, update (changed fields), one reorder entry, remove, restore; the unchanged save is not'
);
select results_eq(
  $$ select action, entity_type from public.activity_log
     where company_id = tests.id('company_a') and entity_type <> 'service' order by entity_type $$,
  $$ values ('create'::text, 'photo'::text), ('create', 'service_category') $$,
  'category and photo changes are logged too'
);
select results_eq(
  $$ select catalog_version, changes_pending_since is not null from public.sites where id = tests.id('site_a') $$,
  $$ values (7::bigint, true) $$,
  'seven real changes (the reorder counts once) bump company A''s catalog version seven times'
);
select results_eq(
  $$ select catalog_version, changes_pending_since is null from public.sites where id = tests.id('site_b') $$,
  $$ values (0::bigint, true) $$,
  'company B''s site is untouched'
);

-- Changes by agency staff and by the secret key ----------------------------------------------------
select tests.act_as(tests.id('staff'), 'aal2');
select lives_ok($$ update public.service_categories set sort = 5 where id = tests.id('category_b1') $$, 'staff with aal2 edit a company B category');
reset role;
select tests.act_as_service();
select lives_ok($$ update public.services set sort = 7 where id = tests.id('service_b1') $$, 'the secret key edits a company B service');
reset role;
select results_eq(
  $$ select entity_type, actor_id, actor_kind, data from public.activity_log where company_id = tests.id('company_b') order by entity_type $$,
  $$ values ('service'::text, null::uuid, 'system'::text, '{"name": {"en": "Car wash", "ar": "غسيل السيارات"}, "fields": ["sort"]}'::jsonb),
            ('service_category', tests.id('staff'), 'agency', '{"name": {"en": "Exterior", "ar": "الخارج"}, "fields": ["sort"]}'::jsonb) $$,
  'agency staff are logged as agency and the secret key as system; a one-row sort change is an update'
);
select results_eq(
  $$ select catalog_version from public.sites where id = tests.id('site_b') $$,
  $$ values (2::bigint) $$,
  'company B''s site is pending after its own changes only'
);

-- A refused change logs nothing ------------------------------------------------------------------
select count(*) as log_count from public.activity_log \gset
select tests.act_as(tests.id('owner_b'));
select is_empty($$ update public.services set sort = 1 where id = tests.id('service_a1') returning id $$, 'owner B cannot edit a company A service');
reset role;
select is((select count(*) from public.activity_log), :'log_count'::bigint, 'the refused edit wrote no entry');

-- Access to the log ----------------------------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from public.activity_log $$, '42501', 'permission denied for table activity_log', 'anon cannot read the log');
select throws_ok(
  $$ insert into public.activity_log (company_id, actor_kind, action, entity_type, entity_id) values (tests.id('company_a'), 'member', 'create', 'service', gen_random_uuid()) $$,
  '42501', 'permission denied for table activity_log', 'anon cannot write the log'
);
reset role;

select tests.act_as(tests.id('owner_a'));
select is_empty($$ select id from public.activity_log where company_id <> tests.id('company_a') $$, 'owner A reads no other company''s entries');
select is((select count(*) from public.activity_log), 7::bigint, 'owner A reads company A''s seven entries');
select throws_ok(
  $$ insert into public.activity_log (company_id, actor_kind, action, entity_type, entity_id) values (tests.id('company_a'), 'member', 'create', 'service', gen_random_uuid()) $$,
  '42501', 'permission denied for table activity_log', 'owner A cannot forge an entry'
);
select throws_ok($$ update public.activity_log set action = 'create' $$, '42501', 'permission denied for table activity_log', 'owner A cannot rewrite an entry');
select throws_ok($$ delete from public.activity_log $$, '42501', 'permission denied for table activity_log', 'owner A cannot delete an entry');
reset role;

select tests.act_as(tests.id('member_a'));
select is((select count(*) from public.activity_log), 7::bigint, 'member A (company staff) reads company A''s entries');
reset role;

select tests.act_as(tests.id('staff'), 'aal1');
select is_empty($$ select id from public.activity_log $$, 'staff without aal2 read no entry');
reset role;

select tests.act_as(tests.id('staff'), 'aal2');
select is((select count(*) from public.activity_log), :'log_count'::bigint, 'staff with aal2 read every entry');
select throws_ok(
  $$ insert into public.activity_log (company_id, actor_kind, action, entity_type, entity_id) values (tests.id('company_b'), 'agency', 'create', 'service', gen_random_uuid()) $$,
  '42501', 'permission denied for table activity_log', 'staff with aal2 cannot forge an entry'
);
select throws_ok($$ delete from public.activity_log $$, '42501', 'permission denied for table activity_log', 'staff with aal2 cannot delete an entry');
reset role;

select tests.act_as_service();
select is((select count(*) from public.activity_log), :'log_count'::bigint, 'service_role reads the log');
select throws_ok(
  $$ insert into public.activity_log (company_id, actor_kind, action, entity_type, entity_id) values (tests.id('company_b'), 'system', 'create', 'service', gen_random_uuid()) $$,
  '42501', 'permission denied for table activity_log', 'service_role cannot write the log directly'
);
select throws_ok($$ update public.activity_log set action = 'create' $$, '42501', 'permission denied for table activity_log', 'service_role cannot rewrite the log');
select throws_ok($$ delete from public.activity_log $$, '42501', 'permission denied for table activity_log', 'service_role cannot delete from the log');
reset role;

select * from finish();
rollback;
