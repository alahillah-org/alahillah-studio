-- Local test data, loaded by `supabase db reset` (local stack only; never applied to hosted
-- projects). The pgTAP tests in supabase/tests rely on these fixed ids, so change both together
-- (supabase/tests/database/_helpers.psql maps the names below to ids).
--
--   company A   00000000-0000-4000-a000-00000000000a   owner A, member A (company staff)
--   company B   00000000-0000-4000-a000-00000000000b   owner B
--   agency staff user 00000000-0000-4000-c000-000000000001 (staff_profiles, role developer)
--
-- The users can't sign in (no password, no identity); the e2e tests create their own users.

insert into auth.users (
  instance_id, id, aud, role, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-b000-00000000000a', 'authenticated',
   'authenticated', 'owner-a@example.test', now(), '{"provider":"email","providers":["email"]}',
   '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-b000-0000000000a2', 'authenticated',
   'authenticated', 'member-a@example.test', now(), '{"provider":"email","providers":["email"]}',
   '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-b000-00000000000b', 'authenticated',
   'authenticated', 'owner-b@example.test', now(), '{"provider":"email","providers":["email"]}',
   '{}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-c000-000000000001', 'authenticated',
   'authenticated', 'staff@example.test', now(), '{"provider":"email","providers":["email"]}',
   '{}', now(), now(), '', '', '', '');

insert into public.companies (id, slug, name, default_locale)
values
  ('00000000-0000-4000-a000-00000000000a', 'company-a', '{"en": "Company A", "ar": "شركة أ"}', 'en'),
  ('00000000-0000-4000-a000-00000000000b', 'company-b', '{"en": "Company B", "ar": "شركة ب"}', 'ar');

insert into public.memberships (user_id, company_id, role)
values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-a000-00000000000a', 'owner'),
  ('00000000-0000-4000-b000-0000000000a2', '00000000-0000-4000-a000-00000000000a', 'staff'),
  ('00000000-0000-4000-b000-00000000000b', '00000000-0000-4000-a000-00000000000b', 'owner');

insert into public.staff_profiles (user_id, role)
values ('00000000-0000-4000-c000-000000000001', 'developer');

insert into public.services (id, company_id, name, sort)
values
  ('00000000-0000-4000-d000-0000000000a1', '00000000-0000-4000-a000-00000000000a',
   '{"en": "Haircut", "ar": "قص الشعر"}', 1),
  ('00000000-0000-4000-d000-0000000000a2', '00000000-0000-4000-a000-00000000000a',
   '{"en": "Beard trim"}', 2),
  ('00000000-0000-4000-d000-0000000000b1', '00000000-0000-4000-a000-00000000000b',
   '{"en": "Car wash", "ar": "غسيل السيارات"}', 1);

-- Requests go through submit_request, like the api Worker, so counters and events are consistent:
-- company A gets enquiries 1 and 2, company B gets quote 1.
select public.submit_request(
  '00000000-0000-4000-a000-00000000000a', 'enquiry', 'en', 'Test Customer One', 'v1',
  p_phone => '+971500000001', p_message => 'Seed enquiry 1', p_is_test => true
);
select public.submit_request(
  '00000000-0000-4000-a000-00000000000a', 'enquiry', 'ar', 'Test Customer Two', 'v1',
  p_email => 'customer-two@example.test', p_is_test => true
);
select public.submit_request(
  '00000000-0000-4000-a000-00000000000b', 'quote', 'ar', 'Test Customer Three', 'v1',
  p_phone => '+971500000003', p_is_test => true
);

-- Sites (P0-05). Inserted after the services so they start with nothing pending; the tests
-- expect catalog_version 0 and no pending change. The commits are placeholders.
insert into public.sites (id, company_id, slug, live_commit_sha)
values
  ('00000000-0000-4000-e000-00000000000a', '00000000-0000-4000-a000-00000000000a', 'company-a',
   'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
  ('00000000-0000-4000-e000-00000000000b', '00000000-0000-4000-a000-00000000000b', 'company-b',
   'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
