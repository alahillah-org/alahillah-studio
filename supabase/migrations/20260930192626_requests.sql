-- P0-02 · Requests from website forms, their gap-free numbers and their history (plan §20).
-- Minimal slice: enquiry and quote only. Booking and order add their types, statuses and
-- detail tables with their modules.

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  type text not null
    constraint requests_type_valid check (type in ('enquiry', 'quote')),
  -- Per company and type, from private.request_counters. Never from a sequence (gaps).
  number integer not null
    constraint requests_number_positive check (number > 0),
  status text not null default 'new'
    constraint requests_status_valid check (status in ('new', 'contacted', 'closed')),
  is_test boolean not null default false,
  locale text not null
    constraint requests_locale_valid check (locale in ('en', 'ar')),
  customer_name text not null
    constraint requests_customer_name_length check (length(customer_name) between 1 and 120),
  phone text
    constraint requests_phone_format check (phone ~ '^\+?[0-9][0-9 ()-]{5,19}$'),
  email text
    constraint requests_email_format check (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message text
    constraint requests_message_length check (length(message) <= 2000),
  consent_at timestamptz not null,
  consent_text_version text not null
    constraint requests_consent_text_version_length check (length(consent_text_version) between 1 and 32),
  created_at timestamptz not null default now(),
  constraint requests_contact_present check (phone is not null or email is not null),
  -- Backstop for the counter: a duplicate number can never be stored. Its leading column also
  -- serves the company_id foreign key.
  constraint requests_company_id_type_number_key unique (company_id, type, number),
  -- Lets request_events reference (id, company_id), so an event can't point at another
  -- company's request.
  constraint requests_id_company_id_key unique (id, company_id)
);

create index requests_company_id_created_at_idx on public.requests (company_id, created_at desc);

-- Next number per company and type. Private: only submit_request (security definer) uses it.
create table private.request_counters (
  company_id uuid not null references public.companies (id) on delete cascade,
  type text not null
    constraint request_counters_type_valid check (type in ('enquiry', 'quote')),
  -- The number the next request will get.
  next_value integer not null
    constraint request_counters_next_value_positive check (next_value > 0),
  primary key (company_id, type)
);

-- Append-only history of each request (plan §20.3).
create table public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  company_id uuid not null,
  -- The signed-in user who made the change; null for the website visitor's submission.
  actor_id uuid default auth.uid() references auth.users (id) on delete set null,
  from_status text
    constraint request_events_from_status_valid check (from_status in ('new', 'contacted', 'closed')),
  to_status text not null
    constraint request_events_to_status_valid check (to_status in ('new', 'contacted', 'closed')),
  note text
    constraint request_events_note_length check (length(note) <= 2000),
  at timestamptz not null default now(),
  -- company_id must be the request's company: the foreign key covers both columns.
  constraint request_events_request_fkey foreign key (request_id, company_id)
    references public.requests (id, company_id) on delete cascade
);

create index request_events_request_id_at_idx on public.request_events (request_id, at);
create index request_events_company_id_idx on public.request_events (company_id);

-- requests: members and agency staff (aal2) read and change status; only staff delete.
-- Nobody inserts directly, not even the secret key: every request comes from submit_request,
-- so every number comes from the counter.

alter table public.requests enable row level security;

revoke all on public.requests from anon, authenticated, service_role;
grant select, delete on public.requests to authenticated;
grant update (status) on public.requests to authenticated;
grant select, update, delete on public.requests to service_role;

create policy requests_select on public.requests
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

create policy requests_update on public.requests
  for update to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  )
  with check (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

-- Personal-data erasure (PDPL) and support. Owners keep the full history.
create policy requests_delete on public.requests
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- request_counters: no grants and no policies. Only its owner (postgres, via submit_request)
-- reads or writes it.

alter table private.request_counters enable row level security;

revoke all on private.request_counters from public, anon, authenticated, service_role;

-- request_events: members and agency staff read and add events for their requests; nobody
-- updates or deletes one (append-only), not even the secret key. Deleting a request removes
-- its events through the foreign key.

alter table public.request_events enable row level security;

revoke all on public.request_events from anon, authenticated, service_role;
grant select on public.request_events to authenticated;
-- actor_id is not insertable: it defaults to auth.uid(), so nobody can write as someone else.
grant insert (request_id, company_id, from_status, to_status, note) on public.request_events to authenticated;
grant select on public.request_events to service_role;

create policy request_events_select on public.request_events
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

create policy request_events_insert on public.request_events
  for insert to authenticated
  with check (
    actor_id = (select auth.uid())
    and (
      (select private.is_agency_staff())
      or company_id in (select private.member_company_ids())
    )
  );

-- submit_request -----------------------------------------------------------------------------
-- Called only by the api Worker with the secret key (service_role), after its own checks
-- (origin, Turnstile, rate limit, Zod; plan §20.1). In one transaction it validates the input,
-- takes the next number, and inserts the request and its first event. Any error rolls all of
-- it back, including the number, so numbers have no gaps.

create function public.submit_request(
  p_company_id uuid,
  p_type text,
  p_locale text,
  p_customer_name text,
  p_consent_text_version text,
  p_phone text default null,
  p_email text default null,
  p_message text default null,
  p_is_test boolean default false
)
returns table (request_id uuid, request_number integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_customer_name text := btrim(p_customer_name);
  v_phone text := nullif(btrim(p_phone), '');
  v_email text := nullif(lower(btrim(p_email)), '');
  v_message text := nullif(btrim(p_message), '');
  v_consent_text_version text := btrim(p_consent_text_version);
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
  if v_customer_name is null or length(v_customer_name) not between 1 and 120 then
    raise exception using errcode = '22023', message = 'submit_request: invalid customer_name';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{5,19}$' then
    raise exception using errcode = '22023', message = 'submit_request: invalid phone';
  end if;
  if v_email is not null and (length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception using errcode = '22023', message = 'submit_request: invalid email';
  end if;
  if v_phone is null and v_email is null then
    raise exception using errcode = '22023', message = 'submit_request: phone or email required';
  end if;
  if v_message is not null and length(v_message) > 2000 then
    raise exception using errcode = '22023', message = 'submit_request: invalid message';
  end if;
  if v_consent_text_version is null or length(v_consent_text_version) not between 1 and 32 then
    raise exception using errcode = '22023', message = 'submit_request: invalid consent_text_version';
  end if;
  if p_is_test is null then
    raise exception using errcode = '22023', message = 'submit_request: invalid is_test';
  end if;
  if p_company_id is null or not exists (
    select 1 from public.companies c where c.id = p_company_id and c.status = 'active'
  ) then
    raise exception using errcode = '22023', message = 'submit_request: unknown or inactive company';
  end if;

  -- 2. Next number. Concurrent calls for the same company and type wait on this row lock until
  --    the first transaction ends; the first call for a pair inserts the row (on conflict makes
  --    the race safe).
  insert into private.request_counters as c (company_id, type, next_value)
  values (p_company_id, p_type, 2)
  on conflict (company_id, type) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into v_number;

  -- 3. The request and its first event.
  insert into public.requests as r (
    company_id, type, number, locale, customer_name, phone, email, message,
    consent_at, consent_text_version, is_test
  )
  values (
    p_company_id, p_type, v_number, p_locale, v_customer_name, v_phone, v_email, v_message,
    now(), v_consent_text_version, p_is_test
  )
  returning r.id into v_request_id;

  insert into public.request_events (request_id, company_id, actor_id, from_status, to_status)
  values (v_request_id, p_company_id, null, null, 'new');

  return query select v_request_id, v_number;
end;
$$;

revoke execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean)
  to service_role;
