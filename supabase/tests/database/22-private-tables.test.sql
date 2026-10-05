-- The P1-04 private tables, for every role and operation: the notification outbox (written by
-- submit_request, sent by the api Worker's functions in P1-13), the request status transitions
-- (read through request_status_transitions()) and the photo files waiting for deletion (read
-- through purge_deleted_catalog_items(), cleared through confirm_photo_files_deleted()). No API
-- role reaches any of them directly.
begin;
\ir _helpers.psql

select plan(46);

-- anon: no usage on the schema at all ---------------------------------------------------------------
select tests.act_as_anon();
select throws_ok($$ select id from private.notification_outbox $$, '42501', 'permission denied for schema private', 'anon cannot select the outbox');
select throws_ok(
  $$ insert into private.notification_outbox (company_id, request_id, template, locale, is_test) values (tests.id('company_a'), gen_random_uuid(), 'x', 'en', true) $$,
  '42501', 'permission denied for schema private', 'anon cannot insert into the outbox'
);
select throws_ok($$ update private.notification_outbox set status = 'sent' $$, '42501', 'permission denied for schema private', 'anon cannot update the outbox');
select throws_ok($$ delete from private.notification_outbox $$, '42501', 'permission denied for schema private', 'anon cannot delete from the outbox');
select throws_ok($$ select type from private.request_status_transitions $$, '42501', 'permission denied for schema private', 'anon cannot select transitions');
select throws_ok($$ delete from private.request_status_transitions $$, '42501', 'permission denied for schema private', 'anon cannot delete transitions');
select throws_ok($$ select storage_path from private.photo_file_deletions $$, '42501', 'permission denied for schema private', 'anon cannot select the photo deletion queue');
select throws_ok($$ delete from private.photo_file_deletions $$, '42501', 'permission denied for schema private', 'anon cannot delete from the photo deletion queue');
reset role;

-- Signed-in users: usage on the schema (policy helpers), no privilege on the tables ------------------
create function tests.private_table_denials(p_label text)
returns setof text
language plpgsql
as $$
declare
  v_statement text;
begin
  foreach v_statement in array array[
    'select id from private.notification_outbox',
    $s$insert into private.notification_outbox (company_id, request_id, template, locale, is_test) values ('00000000-0000-4000-a000-00000000000a', gen_random_uuid(), 'x', 'en', true)$s$,
    $s$update private.notification_outbox set status = 'sent'$s$,
    'delete from private.notification_outbox',
    'select type from private.request_status_transitions',
    $s$insert into private.request_status_transitions values ('enquiry', 'completed', 'new')$s$,
    $s$update private.request_status_transitions set to_status = 'new'$s$,
    'delete from private.request_status_transitions',
    'select storage_path from private.photo_file_deletions',
    $s$insert into private.photo_file_deletions (storage_path) values ('companies/00000000-0000-4000-a000-00000000000a/x.jpg')$s$,
    $s$update private.photo_file_deletions set queued_at = now()$s$,
    'delete from private.photo_file_deletions'
  ] loop
    return next throws_ok(v_statement, '42501', null, p_label || ': ' || split_part(v_statement, ' (', 1));
  end loop;
end;
$$;

select tests.act_as(tests.id('owner_a'));
select * from tests.private_table_denials('owner A');
reset role;
select tests.act_as(tests.id('staff'), 'aal2');
select * from tests.private_table_denials('staff with aal2');
reset role;
select tests.act_as_service();
select * from tests.private_table_denials('service_role');
reset role;

-- The tables are intact ------------------------------------------------------------------------------
select is((select count(*) from private.request_status_transitions), 8::bigint, 'the eight registry transitions are unchanged');
select is(
  (select count(*) from private.notification_outbox o join public.requests r on r.id = o.request_id where r.is_test),
  3::bigint, 'the seed''s three test requests each queued one notification'
);

select * from finish();
rollback;
