-- P1-13 · Email notifications (plan §21, §20.5; research notes
-- docs/research/2026-10-11-P1-13-resend.md and 2026-10-11-P1-13-react-email.md):
--
--   * sites: notify_visitor and reply_to_email, mirrored by publish from site.json
--     (notifications.visitorConfirmation, profile.email). Confirmations need a business address
--     to reply to.
--   * record_release, same signature: p_site may carry { "notifications": { "visitorConfirmation",
--     "replyTo" } }.
--   * submit_request, same signature (version 5): also queues the visitor's confirmation when the
--     site sends them and the visitor left an address (at most one per address and site, and 20
--     per site, a day). A test request's row still holds no address.
--   * notification_outbox: Resend's email id once sent (bounces are matched by it) and the known
--     templates.
--   * claim_due_notifications(): the api Worker's dispatcher claims due rows with a lease (an
--     attempt is counted when claimed), so the cron and the send right after a submission never
--     send a row at the same time; what the templates need comes back with each row.
--   * mark_notification_sent() and mark_notification_failed(): the outcome of an attempt.
--   * private.email_bounces and record_email_bounce(): hard bounces and spam complaints from
--     Resend's webhook, matched to the outbox row, so staff can fix an owner's address.
--
-- Everything here is called by the api Worker or CI with the secret key (service_role) only.

-- Sites: what publish mirrors for notifications ---------------------------------------------------

alter table public.sites
  add column notify_visitor boolean not null default false,
  -- The business's address (site.json profile.email): Reply-To of the visitor's confirmation.
  add column reply_to_email text
    constraint sites_reply_to_email_format
    check (
      length(reply_to_email) <= 254
      and reply_to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      and reply_to_email = lower(reply_to_email)
    ),
  add constraint sites_notify_visitor_needs_reply_to
    check (not notify_visitor or reply_to_email is not null);

-- Outbox: Resend's id and the templates the dispatcher knows ----------------------------------------

alter table private.notification_outbox
  add column provider_message_id text
    constraint notification_outbox_provider_message_id_format
    check (provider_message_id ~ '^[A-Za-z0-9-]{1,100}$'),
  add constraint notification_outbox_template_known
    check (template in ('request_received_owner', 'request_received_visitor')),
  add constraint notification_outbox_sent_has_provider_id
    check (status <> 'sent' or provider_message_id is not null);

create unique index notification_outbox_provider_message_id_key
  on private.notification_outbox (provider_message_id)
  where provider_message_id is not null;

-- Bounces and complaints ----------------------------------------------------------------------------
-- One row per webhook event (Resend retries a delivery with the same id). The address is the one
-- our own outbox row holds, never what the webhook body says; a test row's is null (the test
-- inbox). Rows go with their outbox row, which goes with its request (the test purge included).

create table private.email_bounces (
  event_id text primary key
    constraint email_bounces_event_id_format check (event_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  kind text not null
    constraint email_bounces_kind_valid check (kind in ('bounce', 'complaint')),
  bounce_type text
    constraint email_bounces_bounce_type_format check (bounce_type ~ '^[A-Za-z]{1,40}$'),
  provider_message_id text not null
    constraint email_bounces_provider_message_id_format
    check (provider_message_id ~ '^[A-Za-z0-9-]{1,100}$'),
  -- Null when no outbox row has that id (a staff alert, or mail from the other environment).
  outbox_id uuid references private.notification_outbox (id) on delete cascade,
  company_id uuid references public.companies (id) on delete cascade,
  template text,
  recipient text,
  created_at timestamptz not null default now()
);

create index email_bounces_outbox_id_idx on private.email_bounces (outbox_id);
create index email_bounces_company_id_idx on private.email_bounces (company_id);

alter table private.email_bounces enable row level security;
revoke all on private.email_bounces from public, anon, authenticated, service_role;

-- record_release, same signature ------------------------------------------------------------------
-- As P1-11, plus the notification settings in p_site:
--   { ..., "notifications": { "visitorConfirmation": bool, "replyTo": text|null } }
-- Absent: no confirmations and no Reply-To address.

create or replace function public.record_release(
  p_slug text,
  p_release_id text,
  p_kind text,
  p_commit_sha text,
  p_catalog_version bigint,
  p_run_id bigint,
  p_actor text,
  p_engine_version text,
  p_component_manifest jsonb,
  p_note text default null,
  p_site jsonb default null,
  p_metrics jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_site public.sites%rowtype;
  v_number integer;
  v_note text := nullif(private.trim_text(p_note), '');
begin
  perform private.assert_release_inputs('record_release', p_slug, p_release_id, p_run_id, p_actor);
  if p_release_id is null then
    raise exception using errcode = '22023', message = 'record_release: invalid release_id';
  end if;
  if p_kind is null or p_kind not in ('demo', 'production') then
    raise exception using errcode = '22023', message = 'record_release: invalid kind';
  end if;
  if p_commit_sha is null or p_commit_sha !~ '^[0-9a-f]{40}$' then
    raise exception using errcode = '22023', message = 'record_release: invalid commit_sha';
  end if;
  if p_catalog_version is null or p_catalog_version < 0 then
    raise exception using errcode = '22023', message = 'record_release: invalid catalog_version';
  end if;
  if p_metrics is null or jsonb_typeof(p_metrics) <> 'object' or length(p_metrics::text) > 4096 then
    raise exception using errcode = '22023', message = 'record_release: invalid metrics';
  end if;
  if p_kind = 'production' then
    -- Plan §18.3: publish records who ran it and the approval note.
    if v_note is null then
      raise exception using errcode = '22023', message = 'record_release: an approval note is required';
    end if;
    if p_site is null or jsonb_typeof(p_site) <> 'object'
      or jsonb_typeof(p_site -> 'hostnames') <> 'array'
      or jsonb_array_length(p_site -> 'hostnames') = 0
      or jsonb_typeof(p_site -> 'modules') <> 'object'
      or jsonb_typeof(coalesce(p_site -> 'turnstileGroup', 'null'::jsonb)) not in ('string', 'null')
      or exists (select 1 from jsonb_object_keys(p_site) k where k not in ('hostnames', 'modules', 'turnstileGroup', 'notifications'))
      or jsonb_typeof(coalesce(p_site -> 'notifications', '{}'::jsonb)) <> 'object'
      or exists (
        select 1 from jsonb_object_keys(coalesce(p_site -> 'notifications', '{}'::jsonb)) k
        where k not in ('visitorConfirmation', 'replyTo')
      )
      or jsonb_typeof(coalesce(p_site -> 'notifications' -> 'visitorConfirmation', 'false'::jsonb)) <> 'boolean'
      or jsonb_typeof(coalesce(p_site -> 'notifications' -> 'replyTo', 'null'::jsonb)) not in ('string', 'null')
    then
      raise exception using errcode = '22023', message = 'record_release: invalid site settings';
    end if;
  elsif p_site is not null then
    raise exception using errcode = '22023', message = 'record_release: site settings are for production only';
  end if;

  select s.* into v_site from public.sites s where s.slug = p_slug for update;
  if v_site.id is null then
    raise exception using errcode = '22023', message = 'record_release: unknown site';
  end if;
  if p_catalog_version > v_site.catalog_version then
    raise exception using errcode = '22023', message = 'record_release: catalog_version is ahead of the site';
  end if;

  if p_kind = 'production' then
    select coalesce(max(r.publish_number), 0) + 1 into v_number
    from private.site_releases r
    where r.site_id = v_site.id;
  end if;

  -- The engine version and manifest are checked by the table's constraints.
  insert into private.site_releases (
    id, site_id, kind, commit_sha, catalog_version, run_id, metrics,
    engine_version, component_manifest, approval_note, published_by, publish_number
  )
  values (
    p_release_id, v_site.id, p_kind, p_commit_sha, p_catalog_version, p_run_id, p_metrics,
    p_engine_version, p_component_manifest, v_note, p_actor, v_number
  );

  insert into private.site_release_events (site_id, kind, release_id, previous_release_id, actor, run_id, note)
  values (
    v_site.id,
    case p_kind when 'production' then 'publish' else 'demo' end,
    p_release_id,
    case p_kind when 'production' then v_site.live_release_id end,
    p_actor, p_run_id, v_note
  );

  if p_kind = 'production' then
    -- One update (P1-05): a site whose hostnames are live but whose mode still says demo would store
    -- real visitors as tests. The constraints and the hostname trigger check the values.
    update public.sites s
    set live_release_id = p_release_id,
        live_commit_sha = p_commit_sha,
        live_catalog_version = p_catalog_version,
        mode = 'production',
        hostnames = p_site -> 'hostnames',
        modules = p_site -> 'modules',
        turnstile_group = p_site ->> 'turnstileGroup',
        -- The table's constraints check the address, and that confirmations have one.
        notify_visitor = coalesce((p_site -> 'notifications' ->> 'visitorConfirmation')::boolean, false),
        reply_to_email = lower(private.trim_text(p_site -> 'notifications' ->> 'replyTo')),
        changes_pending_since = case
          when s.catalog_version = p_catalog_version then null
          else now()
        end,
        build_catalog_version = p_catalog_version,
        last_build_status = 'succeeded',
        last_build_status_at = now(),
        last_build_run_id = p_run_id
    where s.id = v_site.id;
  end if;

  return jsonb_build_object(
    'release', p_release_id,
    'kind', p_kind,
    'publishNumber', v_number,
    'previousRelease', case p_kind when 'production' then v_site.live_release_id end,
    'stillPending', p_kind = 'production' and v_site.catalog_version <> p_catalog_version
  );
end;
$$;

-- submit_request, same signature (version 5) -------------------------------------------------------
-- As version 4 (P1-10), plus the visitor's confirmation.

create or replace function public.submit_request(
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
  v_notify_visitor boolean;
  -- Frozen into each notification's payload, so every attempt renders the same bytes (Resend
  -- refuses a reused idempotency key with another body) whatever is renamed meanwhile.
  v_company_name jsonb;
  v_reply_to text;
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

  select s.company_id, s.live_release_id, c.default_locale, s.mode, s.modules, s.notify_visitor,
    c.name, s.reply_to_email
  into v_company_id, v_release_id, v_company_locale, v_site_mode, v_site_modules, v_notify_visitor,
    v_company_name, v_reply_to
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
    jsonb_build_object('type', p_type, 'number', v_number, 'companyName', v_company_name,
      'replyTo', v_reply_to), v_is_test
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

  -- P1-13: the visitor's confirmation, in the language they wrote in, when the site sends them and
  -- the visitor left an address (already checked above with the outbox's own pattern). A test
  -- request's row holds no address, like the owner's.
  insert into private.notification_outbox (company_id, request_id, template, recipient, locale, payload, is_test)
  select v_company_id, v_request_id, 'request_received_visitor',
    case when v_is_test then null else v_email end, p_locale,
    jsonb_build_object('type', p_type, 'number', v_number, 'companyName', v_company_name,
      'replyTo', v_reply_to), v_is_test
  where v_notify_visitor and v_email is not null
    -- At most one confirmation per address and site a day, and 20 per site a day, so a form can't
    -- mail strangers in bulk or spend the sending quota other companies' owners need (P1-13
    -- security review M1). Past either cap the request is stored as usual, without a confirmation.
    and not exists (
      select 1
      from private.notification_outbox o
      join public.requests r on r.id = o.request_id and r.company_id = o.company_id
      where o.company_id = v_company_id
        and o.template = 'request_received_visitor'
        and o.created_at > now() - interval '24 hours'
        and r.site_id = p_site_id
        and r.email = v_email
    )
    and (
      select count(*)
      from private.notification_outbox o
      join public.requests r on r.id = o.request_id and r.company_id = o.company_id
      where o.company_id = v_company_id
        and o.template = 'request_received_visitor'
        and o.created_at > now() - interval '24 hours'
        and r.site_id = p_site_id
    ) < 20;
  -- The caps are read without a lock: two submissions at the same moment may pass one each, a
  -- small overshoot that is acceptable for an abuse brake.

  return query select v_request_id, v_number, v_is_test;
end;
$$;

-- claim_due_notifications: the dispatcher's batch ------------------------------------------------------
-- Due rows (pending, or failed with their retry time reached) are claimed with a lease: the attempt
-- is counted and next_attempt_at moves past the lease, so another run skips them (skip locked
-- while this transaction runs, the lease after it). A run that stops mid-send leaves its rows to
-- come back after the lease; Resend's idempotency key (the row id) makes that resend harmless.
-- A row whose attempts were all used without an outcome comes back `exhausted`: the Worker marks it
-- dead and alerts staff instead of sending it. Owners' alerts come first. `queued_at` lets the
-- Worker stop before Resend forgets the key (24 hours).

create function public.claim_due_notifications(
  p_limit integer,
  p_max_attempts integer,
  p_lease_seconds integer default 120
)
returns table (
  outbox_id uuid,
  template text,
  locale text,
  recipient text,
  is_test boolean,
  attempts integer,
  exhausted boolean,
  queued_at timestamptz,
  request_id uuid,
  request_type text,
  request_number integer,
  request_locale text,
  request_created_at timestamptz,
  customer_name text,
  customer_phone text,
  customer_email text,
  message text,
  service_name jsonb,
  company_name jsonb,
  business_email text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_limit is null or p_limit not between 1 and 50 then
    raise exception using errcode = '22023', message = 'claim_due_notifications: invalid limit';
  end if;
  if p_max_attempts is null or p_max_attempts not between 1 and 20 then
    raise exception using errcode = '22023', message = 'claim_due_notifications: invalid max_attempts';
  end if;
  if p_lease_seconds is null or p_lease_seconds not between 30 and 900 then
    raise exception using errcode = '22023', message = 'claim_due_notifications: invalid lease_seconds';
  end if;

  return query
  with due as (
    select o.id
    from private.notification_outbox o
    where o.status in ('pending', 'failed')
      and o.next_attempt_at <= now()
    -- Owners first: confirmations never use up the sending quota ahead of an owner's alert.
    order by (o.template = 'request_received_owner') desc, o.next_attempt_at, o.id
    limit p_limit
    for update skip locked
  ),
  claimed as (
    update private.notification_outbox o
    set attempts = o.attempts + 1,
        next_attempt_at = now() + make_interval(secs => p_lease_seconds)
    from due
    where o.id = due.id
    returning o.id, o.template, o.locale, o.recipient, o.is_test, o.attempts - 1 as attempts_before,
      o.request_id, o.company_id, o.payload, o.created_at
  )
  select c.id, c.template, c.locale, c.recipient, c.is_test, c.attempts_before,
    c.attempts_before >= p_max_attempts, c.created_at,
    r.id, r.type, r.number, r.locale, r.created_at, r.customer_name, r.phone, r.email, r.message,
    q.service_name,
    -- What the row was queued with; live values only for rows queued before P1-13.
    case when c.payload ? 'companyName' then c.payload -> 'companyName' else co.name end,
    case when c.payload ? 'replyTo' then c.payload ->> 'replyTo' else s.reply_to_email end
  from claimed c
  join public.requests r on r.id = c.request_id and r.company_id = c.company_id
  join public.companies co on co.id = c.company_id
  left join public.sites s on s.id = r.site_id
  left join public.quote_details q on q.request_id = r.id
  order by c.id;
end;
$$;

-- mark_notification_sent: Resend accepted the email ------------------------------------------------
-- Only an open row (pending or failed) changes, so a late answer from a run whose lease ran out
-- never undoes another run's outcome. Returns whether the row changed.

create function public.mark_notification_sent(p_outbox_id uuid, p_provider_message_id text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_outbox_id is null then
    raise exception using errcode = '22023', message = 'mark_notification_sent: invalid outbox_id';
  end if;
  if p_provider_message_id is null or p_provider_message_id !~ '^[A-Za-z0-9-]{1,100}$' then
    raise exception using errcode = '22023', message = 'mark_notification_sent: invalid provider_message_id';
  end if;

  update private.notification_outbox o
  set status = 'sent',
      sent_at = now(),
      provider_message_id = p_provider_message_id,
      last_error = null
  where o.id = p_outbox_id and o.status in ('pending', 'failed');
  return found;
end;
$$;

-- mark_notification_failed: an attempt failed ---------------------------------------------------------
-- p_retry_at null (or left out): give up (dead). p_count_attempt false: the failure was not the email's (our key
-- or domain, the daily quota), so the attempt claimed for it is given back. p_error is a short code
-- (status and Resend's error name), never an address. Returns the new status, or null when the row
-- was not open.

create function public.mark_notification_failed(
  p_outbox_id uuid,
  p_error text,
  p_retry_at timestamptz default null,
  p_count_attempt boolean default true
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_outbox_id is null then
    raise exception using errcode = '22023', message = 'mark_notification_failed: invalid outbox_id';
  end if;
  if p_error is null or p_error !~ '^[a-z0-9_.:-]{1,200}$' then
    raise exception using errcode = '22023', message = 'mark_notification_failed: invalid error';
  end if;
  if p_retry_at is not null and p_retry_at > now() + interval '2 days' then
    raise exception using errcode = '22023', message = 'mark_notification_failed: invalid retry_at';
  end if;
  if p_count_attempt is null then
    raise exception using errcode = '22023', message = 'mark_notification_failed: invalid count_attempt';
  end if;

  update private.notification_outbox o
  set status = case when p_retry_at is null then 'dead' else 'failed' end,
      next_attempt_at = coalesce(p_retry_at, o.next_attempt_at),
      attempts = case when p_count_attempt then o.attempts else greatest(o.attempts - 1, 0) end,
      last_error = p_error
  where o.id = p_outbox_id and o.status in ('pending', 'failed')
  returning o.status into v_status;
  return v_status;
end;
$$;

-- record_email_bounce: a verified webhook event (hard bounce or spam complaint) ---------------------
-- Called by the api Worker after it checked the webhook's signature. Returns one row: whether the
-- event is new, and the outbox row it matched (template, company, test or not) for the staff alert.

create function public.record_email_bounce(
  p_event_id text,
  p_provider_message_id text,
  p_kind text,
  p_bounce_type text default null
)
returns table (
  recorded boolean,
  matched boolean,
  template text,
  company_slug text,
  is_test boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_outbox private.notification_outbox%rowtype;
  v_slug text;
  v_recorded boolean;
begin
  if p_event_id is null or p_event_id !~ '^[A-Za-z0-9_-]{1,100}$' then
    raise exception using errcode = '22023', message = 'record_email_bounce: invalid event_id';
  end if;
  if p_provider_message_id is null or p_provider_message_id !~ '^[A-Za-z0-9-]{1,100}$' then
    raise exception using errcode = '22023', message = 'record_email_bounce: invalid provider_message_id';
  end if;
  if p_kind is null or p_kind not in ('bounce', 'complaint') then
    raise exception using errcode = '22023', message = 'record_email_bounce: invalid kind';
  end if;
  if p_bounce_type is not null and p_bounce_type !~ '^[A-Za-z]{1,40}$' then
    raise exception using errcode = '22023', message = 'record_email_bounce: invalid bounce_type';
  end if;

  select o.* into v_outbox
  from private.notification_outbox o
  where o.provider_message_id = p_provider_message_id;

  if v_outbox.id is not null then
    select c.slug into v_slug from public.companies c where c.id = v_outbox.company_id;
  end if;

  insert into private.email_bounces as b (
    event_id, kind, bounce_type, provider_message_id, outbox_id, company_id, template, recipient
  )
  values (
    p_event_id, p_kind, p_bounce_type, p_provider_message_id, v_outbox.id, v_outbox.company_id,
    v_outbox.template, v_outbox.recipient
  )
  on conflict (event_id) do nothing;
  v_recorded := found;

  return query select v_recorded, v_outbox.id is not null, v_outbox.template, v_slug, v_outbox.is_test;
end;
$$;

-- Grants: the secret key only ------------------------------------------------------------------------

revoke execute on function public.claim_due_notifications(integer, integer, integer)
  from public, anon, authenticated;
grant execute on function public.claim_due_notifications(integer, integer, integer) to service_role;

revoke execute on function public.mark_notification_sent(uuid, text)
  from public, anon, authenticated;
grant execute on function public.mark_notification_sent(uuid, text) to service_role;

revoke execute on function public.mark_notification_failed(uuid, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.mark_notification_failed(uuid, text, timestamptz, boolean) to service_role;

revoke execute on function public.record_email_bounce(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_email_bounce(text, text, text, text) to service_role;
