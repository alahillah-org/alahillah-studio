-- P1-04 · Requests for Phase 1 (plan §20): the module registry's statuses and transitions, status
-- changes only through set_request_status, separate numbers for test submissions, the site and
-- release a request came from, the notification outbox, and submit_request's input rules.
--
-- Decisions (2026-10-05, Muhammad Basith; research note section 7):
--   * statuses follow @alahillah/modules: new → contacted | cancelled, contacted → completed |
--     cancelled. Plan §20.4's "closed" becomes "completed";
--   * test submissions (demos, test mode) have their own counter, so real numbers start at 1.

-- Statuses ------------------------------------------------------------------------------------------

alter table public.requests drop constraint requests_status_valid;
update public.requests set status = 'completed' where status = 'closed';
alter table public.requests
  add constraint requests_status_valid check (status in ('new', 'contacted', 'completed', 'cancelled'));

alter table public.request_events
  drop constraint request_events_from_status_valid,
  drop constraint request_events_to_status_valid;
update public.request_events set from_status = 'completed' where from_status = 'closed';
update public.request_events set to_status = 'completed' where to_status = 'closed';
alter table public.request_events
  alter column to_status drop not null,
  add constraint request_events_from_status_valid
    check (from_status in ('new', 'contacted', 'completed', 'cancelled')),
  add constraint request_events_to_status_valid
    check (to_status in ('new', 'contacted', 'completed', 'cancelled')),
  -- A status event has a target status; a note event has a note and no status.
  add constraint request_events_kind check (
    to_status is not null or (from_status is null and note is not null)
  ),
  add constraint request_events_note_text check (note is null or private.is_plain_text(note, 2000, true));

-- Allowed transitions, mirrored from the module registry (packages/modules: display and quotes
-- share the request statuses). packages/data checks that both sides agree (test:db).
create table private.request_status_transitions (
  type text not null
    constraint request_status_transitions_type_valid check (type in ('enquiry', 'quote')),
  from_status text not null,
  to_status text not null,
  primary key (type, from_status, to_status)
);

alter table private.request_status_transitions enable row level security;
revoke all on private.request_status_transitions from public, anon, authenticated, service_role;

insert into private.request_status_transitions (type, from_status, to_status)
values
  ('enquiry', 'new', 'contacted'),
  ('enquiry', 'new', 'cancelled'),
  ('enquiry', 'contacted', 'completed'),
  ('enquiry', 'contacted', 'cancelled'),
  ('quote', 'new', 'contacted'),
  ('quote', 'new', 'cancelled'),
  ('quote', 'contacted', 'completed'),
  ('quote', 'contacted', 'cancelled');

-- Read-only view of the table for the portal and the registry check.
create function public.request_status_transitions()
returns table (type text, from_status text, to_status text)
language sql
stable
security definer
set search_path = ''
as $$
  select t.type, t.from_status, t.to_status
  from private.request_status_transitions t
  order by t.type, t.from_status, t.to_status;
$$;

revoke execute on function public.request_status_transitions() from public, anon, authenticated;
grant execute on function public.request_status_transitions() to authenticated, service_role;

-- Requests: site, release, marketing opt-in, text rules, test numbering --------------------------

alter table public.requests
  -- The site whose form was used, and the release it was serving (both set by submit_request).
  add column site_id uuid,
  add column release_id text references private.site_releases (id),
  -- PDPL: a separate, unticked marketing opt-in (plan §23).
  add column marketing_opt_in boolean not null default false,
  add constraint requests_site_fkey foreign key (site_id, company_id)
    references public.sites (id, company_id) on delete set null (site_id),
  add constraint requests_customer_name_text check (
    private.is_plain_text(customer_name, 120, false) and not private.has_format_chars(customer_name)
  ),
  add constraint requests_email_text check (
    email is null or (private.is_plain_text(email, 254, false) and not private.has_format_chars(email))
  ),
  add constraint requests_message_text check (message is null or private.is_plain_text(message, 2000, true)),
  add constraint requests_consent_text_version_format
    check (consent_text_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$'),
  -- Test submissions are numbered on their own (decision above).
  drop constraint requests_company_id_type_number_key,
  add constraint requests_company_id_type_is_test_number_key unique (company_id, type, is_test, number);

create index requests_site_id_company_id_idx on public.requests (site_id, company_id);
create index requests_release_id_idx on public.requests (release_id);

alter table private.request_counters add column is_test boolean not null default false;
alter table private.request_counters drop constraint request_counters_pkey;
-- Rebuild from the stored requests, so every sequence continues after its highest number.
delete from private.request_counters;
insert into private.request_counters (company_id, type, is_test, next_value)
select r.company_id, r.type, r.is_test, max(r.number) + 1
from public.requests r
group by r.company_id, r.type, r.is_test;
alter table private.request_counters add primary key (company_id, type, is_test);

-- Status changes only through set_request_status (which validates and records them). The secret
-- key reads and deletes (retention purge, PDPL erasure) but never rewrites a request.
drop policy requests_update on public.requests;
revoke update on public.requests from authenticated, service_role;

-- request_events: direct inserts are notes only ---------------------------------------------------

revoke insert on public.request_events from authenticated;
grant insert (request_id, company_id, note) on public.request_events to authenticated;

drop policy request_events_insert on public.request_events;
create policy request_events_insert on public.request_events
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and from_status is null
    and to_status is null
    and (
      (select private.is_agency_staff())
      or company_id in (select private.member_company_ids())
    )
  );

-- Exact indexes for the foreign keys (P0-02 advisor INFO).
create index request_events_request_id_company_id_idx on public.request_events (request_id, company_id);
create index request_events_actor_id_idx on public.request_events (actor_id);

-- set_request_status --------------------------------------------------------------------------------
-- Members of the request's company and agency staff (aal2). Validates the transition, changes the
-- status and records the event in one transaction. A request the caller can't see reads as missing.

create function public.set_request_status(p_request_id uuid, p_to_status text, p_note text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(private.trim_text(regexp_replace(p_note, E'\r\n?', E'\n', 'g')), '');
  v_request public.requests%rowtype;
  v_event_id uuid;
begin
  if p_request_id is null then
    raise exception using errcode = '22023', message = 'set_request_status: invalid request_id';
  end if;
  if p_to_status is null or p_to_status not in ('new', 'contacted', 'completed', 'cancelled') then
    raise exception using errcode = '22023', message = 'set_request_status: invalid to_status';
  end if;
  if v_note is not null and not private.is_plain_text(v_note, 2000, true) then
    raise exception using errcode = '22023', message = 'set_request_status: invalid note';
  end if;

  -- Lock the row: two people changing one request are serialised, and each sees the other's status.
  select r.* into v_request from public.requests r where r.id = p_request_id for update;
  if v_request.id is null
    or not ((select private.is_agency_staff()) or private.is_company_member(v_request.company_id))
  then
    raise exception using errcode = 'P0002', message = 'set_request_status: request not found';
  end if;

  if not exists (
    select 1
    from private.request_status_transitions t
    where t.type = v_request.type and t.from_status = v_request.status and t.to_status = p_to_status
  ) then
    raise exception using
      errcode = '22023',
      message = format('set_request_status: invalid transition %s -> %s', v_request.status, p_to_status);
  end if;

  update public.requests r set status = p_to_status where r.id = v_request.id;

  insert into public.request_events (request_id, company_id, actor_id, from_status, to_status, note)
  values (v_request.id, v_request.company_id, (select auth.uid()), v_request.status, p_to_status, v_note)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke execute on function public.set_request_status(uuid, text, text) from public, anon, authenticated;
grant execute on function public.set_request_status(uuid, text, text) to authenticated;

-- Notification outbox (operational, private) ---------------------------------------------------------
-- Queued by submit_request in the same transaction; sent by the api Worker's dispatcher (P1-13)
-- through functions it adds. A test submission's row never holds an address: the dispatcher sends
-- it to the agency test inbox, so no module can mail a real person in test mode.

create table private.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  request_id uuid not null,
  channel text not null default 'email'
    constraint notification_outbox_channel_valid check (channel in ('email')),
  template text not null
    constraint notification_outbox_template_format check (template ~ '^[a-z][a-z0-9_]{0,63}$'),
  recipient text
    constraint notification_outbox_recipient_format
    check (length(recipient) <= 254 and recipient ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  locale text not null
    constraint notification_outbox_locale_valid check (locale in ('en', 'ar')),
  -- What the template needs besides the request itself (read at send time). No personal data.
  payload jsonb not null default '{}'::jsonb
    constraint notification_outbox_payload_object
    check (jsonb_typeof(payload) = 'object' and length(payload::text) <= 4096),
  is_test boolean not null,
  status text not null default 'pending'
    constraint notification_outbox_status_valid check (status in ('pending', 'sent', 'failed', 'dead')),
  attempts integer not null default 0
    constraint notification_outbox_attempts_range check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text
    constraint notification_outbox_last_error_length check (length(last_error) <= 1000),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notification_outbox_request_fkey foreign key (request_id, company_id)
    references public.requests (id, company_id) on delete cascade,
  constraint notification_outbox_test_has_no_recipient check (not is_test or recipient is null),
  constraint notification_outbox_real_has_recipient check (is_test or recipient is not null)
);

create index notification_outbox_request_id_company_id_idx
  on private.notification_outbox (request_id, company_id);
create index notification_outbox_due_idx
  on private.notification_outbox (next_attempt_at)
  where status in ('pending', 'failed');

alter table private.notification_outbox enable row level security;
revoke all on private.notification_outbox from public, anon, authenticated, service_role;

-- submit_request, version 2 -------------------------------------------------------------------------
-- Called only by the api Worker with the secret key, after its own checks (plan §20.1). The site
-- (from the form's Origin, never the body) decides the company. In one transaction: validate,
-- number, insert the request, its first event and its notifications. Any error rolls all of it
-- back, including the number.

drop function public.submit_request(uuid, text, text, text, text, text, text, text, boolean);

create function public.submit_request(
  p_site_id uuid,
  p_type text,
  p_locale text,
  p_customer_name text,
  p_consent_text_version text,
  p_phone text default null,
  p_email text default null,
  p_message text default null,
  p_marketing_opt_in boolean default false,
  p_is_test boolean default false
)
returns table (request_id uuid, request_number integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_customer_name text := private.trim_text(p_customer_name);
  v_phone text := nullif(private.trim_text(p_phone), '');
  v_email text := nullif(lower(private.trim_text(p_email)), '');
  -- Line breaks are stored as \n.
  v_message text := nullif(private.trim_text(regexp_replace(p_message, E'\r\n?', E'\n', 'g')), '');
  v_consent_text_version text := private.trim_text(p_consent_text_version);
  v_company_id uuid;
  v_release_id text;
  v_company_locale text;
  v_number integer;
  v_request_id uuid;
begin
  -- 1. Validate everything before taking the counter row lock, to keep the lock short.
  --    22023 = invalid_parameter_value; the message names the field for the Worker's logs.
  if p_type is null or p_type not in ('enquiry', 'quote') then
    raise exception using errcode = '22023', message = 'submit_request: invalid type';
  end if;
  if p_locale is null or p_locale not in ('en', 'ar') then
    raise exception using errcode = '22023', message = 'submit_request: invalid locale';
  end if;
  if not private.is_plain_text(v_customer_name, 120, false) or private.has_format_chars(v_customer_name) then
    raise exception using errcode = '22023', message = 'submit_request: invalid customer_name';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{5,19}$' then
    raise exception using errcode = '22023', message = 'submit_request: invalid phone';
  end if;
  if v_email is not null and (
    not private.is_plain_text(v_email, 254, false)
    or private.has_format_chars(v_email)
    or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ) then
    raise exception using errcode = '22023', message = 'submit_request: invalid email';
  end if;
  if v_phone is null and v_email is null then
    raise exception using errcode = '22023', message = 'submit_request: phone or email required';
  end if;
  if v_message is not null and not private.is_plain_text(v_message, 2000, true) then
    raise exception using errcode = '22023', message = 'submit_request: invalid message';
  end if;
  if v_consent_text_version is null or v_consent_text_version !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$' then
    raise exception using errcode = '22023', message = 'submit_request: invalid consent_text_version';
  end if;
  if p_marketing_opt_in is null then
    raise exception using errcode = '22023', message = 'submit_request: invalid marketing_opt_in';
  end if;
  if p_is_test is null then
    raise exception using errcode = '22023', message = 'submit_request: invalid is_test';
  end if;

  select s.company_id, s.live_release_id, c.default_locale
  into v_company_id, v_release_id, v_company_locale
  from public.sites s
  join public.companies c on c.id = s.company_id
  where s.id = p_site_id and c.status = 'active';
  if v_company_id is null then
    raise exception using errcode = '22023', message = 'submit_request: unknown site or inactive company';
  end if;

  -- 2. Next number for (company, type, test or not). Concurrent calls wait on this row lock until
  --    the first transaction ends; on conflict makes two first calls safe.
  insert into private.request_counters as c (company_id, type, is_test, next_value)
  values (v_company_id, p_type, p_is_test, 2)
  on conflict (company_id, type, is_test) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into v_number;

  -- 3. The request, its first event and its notifications.
  insert into public.requests as r (
    company_id, site_id, release_id, type, number, locale, customer_name, phone, email, message,
    consent_at, consent_text_version, marketing_opt_in, is_test
  )
  values (
    v_company_id, p_site_id, v_release_id, p_type, v_number, p_locale, v_customer_name, v_phone,
    v_email, v_message, now(), v_consent_text_version, p_marketing_opt_in, p_is_test
  )
  returning r.id into v_request_id;

  insert into public.request_events (request_id, company_id, actor_id, from_status, to_status)
  values (v_request_id, v_company_id, null, null, 'new');

  -- The owners hear about every real request (in the company's language). A test request queues
  -- one row without an address. An address the outbox would refuse is skipped, never fatal.
  insert into private.notification_outbox (company_id, request_id, template, recipient, locale, payload, is_test)
  select v_company_id, v_request_id, 'request_received_owner', o.recipient, v_company_locale,
    jsonb_build_object('type', p_type, 'number', v_number), p_is_test
  from (
    select null::text as recipient
    where p_is_test
    union all
    select distinct lower(u.email)
    from public.memberships m
    join auth.users u on u.id = m.user_id
    where not p_is_test
      and m.company_id = v_company_id
      and m.role = 'owner'
      and u.deleted_at is null
      and length(u.email) <= 254
      and lower(u.email) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ) as o;

  return query select v_request_id, v_number;
end;
$$;

revoke execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean)
  to service_role;
