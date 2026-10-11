-- P1-10 · A quote request records the service the visitor chose (decision 2026-10-06: a real
-- service_id, not text folded into the message). Like booking_details and order_details later
-- (plan §20.2), the details live in their own table, written only by submit_request, in the same
-- transaction as the request.
--
-- - quote_details: one row per quote that named a service. It keeps the service id while the
--   service exists, and a copy of its name as it was when the visitor sent the request, so a
--   later rename or removal never changes a past request (plan §20.3: copy, don't reference).
-- - submit_request, version 4: an optional p_service_id. It must be a visible, not removed
--   service of the site's company, and only a quote may name one.
-- Members and agency staff (aal2) read the details of their requests; nobody writes them
-- directly, not even the secret key; deleting a request deletes them.

-- Lets quote_details reference (service_id, company_id), so a detail can't point into another
-- company's catalog. The id is already unique: this only adds the pair.
alter table public.services
  add constraint services_id_company_id_key unique (id, company_id);

create table public.quote_details (
  request_id uuid primary key,
  company_id uuid not null references public.companies (id) on delete restrict,
  -- Null once the service is deleted for good (the 30-day purge); the name below stays.
  service_id uuid,
  -- {en, ar} as the catalog had it when the request was sent.
  service_name jsonb not null
    constraint quote_details_service_name_localized check (private.is_localized_text(service_name, 200, false)),
  created_at timestamptz not null default now(),
  -- company_id must be the request's company, and the service's.
  constraint quote_details_request_fkey foreign key (request_id, company_id)
    references public.requests (id, company_id) on delete cascade,
  constraint quote_details_service_fkey foreign key (service_id, company_id)
    references public.services (id, company_id) on delete set null (service_id)
);

alter table public.quote_details enable row level security;

create index quote_details_company_id_idx on public.quote_details (company_id);
create index quote_details_service_id_company_id_idx on public.quote_details (service_id, company_id);

revoke all on public.quote_details from anon, authenticated, service_role;
grant select on public.quote_details to authenticated;
-- The api Worker (notifications, P1-13) reads them with the secret key; it never writes them.
grant select on public.quote_details to service_role;

create policy quote_details_select on public.quote_details
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

-- No insert, update or delete policy and no such grants: rows come only from submit_request, and
-- go with their request.

-- submit_request, version 4 ---------------------------------------------------------------------
-- As version 3 (P1-05), plus p_service_id. A new argument is a new function: drop version 3 and
-- give the grants again below.

drop function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean);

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
  p_is_test boolean default false,
  p_service_id uuid default null
)
returns table (request_id uuid, request_number integer, request_is_test boolean)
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
  -- The module a request type needs, besides the always-on Business Display.
  v_module text := case p_type when 'quote' then 'quotes' end;
  v_company_id uuid;
  v_release_id text;
  v_company_locale text;
  v_site_mode text;
  v_site_modules jsonb;
  v_service_name jsonb;
  v_is_test boolean;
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
  -- Only a quote asks which service.
  if p_service_id is not null and p_type <> 'quote' then
    raise exception using errcode = '22023', message = 'submit_request: invalid service_id';
  end if;

  select s.company_id, s.live_release_id, c.default_locale, s.mode, s.modules
  into v_company_id, v_release_id, v_company_locale, v_site_mode, v_site_modules
  from public.sites s
  join public.companies c on c.id = s.company_id
  where s.id = p_site_id and c.status = 'active';
  if v_company_id is null then
    raise exception using errcode = '22023', message = 'submit_request: unknown site or inactive company';
  end if;
  -- Only a JSON true switches a module on (site.json mirrors booleans; a string "true" is not one).
  if v_module is not null and (v_site_modules -> v_module -> 'enabled') is distinct from 'true'::jsonb then
    raise exception using errcode = '22023', message = 'submit_request: module not enabled';
  end if;

  -- The service must be one the site shows: this company's, visible and not removed. The key
  -- share lock keeps the purge from deleting it before the details row references it.
  if p_service_id is not null then
    select s.name into v_service_name
    from public.services s
    where s.id = p_service_id
      and s.company_id = v_company_id
      and s.visible
      and s.deleted_at is null
    for key share;
    if v_service_name is null then
      raise exception using errcode = '22023', message = 'submit_request: invalid service_id';
    end if;
  end if;

  -- A site that was never published to production can only take test submissions. The caller
  -- can switch test mode on, never off.
  v_is_test := p_is_test or v_site_mode = 'demo';

  -- 2. Next number for (company, type, test or not). Concurrent calls wait on this row lock until
  --    the first transaction ends; on conflict makes two first calls safe.
  insert into private.request_counters as c (company_id, type, is_test, next_value)
  values (v_company_id, p_type, v_is_test, 2)
  on conflict (company_id, type, is_test) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into v_number;

  -- 3. The request, its details, its first event and its notifications.
  insert into public.requests as r (
    company_id, site_id, release_id, type, number, locale, customer_name, phone, email, message,
    consent_at, consent_text_version, marketing_opt_in, is_test
  )
  values (
    v_company_id, p_site_id, v_release_id, p_type, v_number, p_locale, v_customer_name, v_phone,
    v_email, v_message, now(), v_consent_text_version, p_marketing_opt_in, v_is_test
  )
  returning r.id into v_request_id;

  if p_service_id is not null then
    insert into public.quote_details (request_id, company_id, service_id, service_name)
    values (v_request_id, v_company_id, p_service_id, v_service_name);
  end if;

  insert into public.request_events (request_id, company_id, actor_id, from_status, to_status)
  values (v_request_id, v_company_id, null, null, 'new');

  -- The owners hear about every real request (in the company's language), at addresses they have
  -- confirmed by signing in, and not while banned. A test request queues one row without an
  -- address. An address the outbox would refuse is skipped, never fatal.
  insert into private.notification_outbox (company_id, request_id, template, recipient, locale, payload, is_test)
  select v_company_id, v_request_id, 'request_received_owner', o.recipient, v_company_locale,
    jsonb_build_object('type', p_type, 'number', v_number), v_is_test
  from (
    select null::text as recipient
    where v_is_test
    union all
    select distinct lower(u.email)
    from public.memberships m
    join auth.users u on u.id = m.user_id
    where not v_is_test
      and m.company_id = v_company_id
      and m.role = 'owner'
      and u.deleted_at is null
      and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
      and length(u.email) <= 254
      and lower(u.email) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ) as o;

  return query select v_request_id, v_number, v_is_test;
end;
$$;

revoke execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean, uuid)
  to service_role;
