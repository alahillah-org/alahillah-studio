-- P1-05 · What the api Worker needs from the database (plan §20.1, §20.5; research note
-- docs/research/2026-10-05-P1-05-api-worker.md):
--
--   * sites.turnstile_group: the Turnstile widget a site's forms use (Free: 10 hostnames per
--     widget, so sites share widgets). The Worker reads that widget's secret.
--   * form_site(): a form's Origin → its site, for the Worker (secret key only).
--   * submit_request: the form's module must be enabled on the site (P1-04 follow-up), and it
--     returns the stored test flag, so the visitor's reference (TEST-QT-0003) is the database's.
--   * Catalog-update builds: at most 20 per site in 24 hours, and a count of failures in a row,
--     with catalog_update_alerts() for the Worker's daily check (P0-06 open items).
--   * purge_test_requests(): test submissions (demos, test mode) are deleted after 7 days.
--
-- Decisions (2026-10-05, Muhammad Basith): the cap, the alert threshold and the retention.

-- Turnstile widget group ----------------------------------------------------------------------------
-- The group's secret is the Worker secret TURNSTILE_SECRET_<GROUP in upper case>. Written with the
-- secret key (P1-11 mirrors it from site.json at publish); owners never read or write it.

alter table public.sites
  add column turnstile_group text
    constraint sites_turnstile_group_format
    check (turnstile_group ~ '^[a-z0-9]+(_[a-z0-9]+)*$' and length(turnstile_group) <= 32);

-- Build cap and failure count -----------------------------------------------------------------------

alter table public.sites
  -- A 24-hour window of catalog-update claims: when it started and how many claims it holds.
  add column build_window_started_at timestamptz,
  add column builds_in_window integer not null default 0
    constraint sites_builds_in_window_range check (builds_in_window >= 0),
  -- Builds that failed in a row (any failure: dispatch refused, or the workflow failed). A
  -- successful build resets it.
  add column consecutive_build_failures integer not null default 0
    constraint sites_consecutive_build_failures_range check (consecutive_build_failures >= 0);

create function private.count_build_failures()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.last_build_status = 'failed' then
    new.consecutive_build_failures := old.consecutive_build_failures + 1;
  elsif new.last_build_status = 'succeeded' then
    new.consecutive_build_failures := 0;
  end if;
  return new;
end;
$$;

revoke execute on function private.count_build_failures() from public;

create trigger sites_count_build_failures
  before update of last_build_status on public.sites
  for each row
  when (old.last_build_status is distinct from new.last_build_status)
  execute function private.count_build_failures();

-- claim_due_catalog_updates, version 2: as P0-05, plus the cap. A capped site stays pending and is
-- claimed once its window has passed. Every claim counts, including a stale claim taken again
-- (it starts a new run).
create or replace function public.claim_due_catalog_updates(p_limit integer default 10)
returns table (site_id uuid, slug text, commit_sha text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Decision 2026-10-05: at most 20 catalog-update builds per site in 24 hours.
  c_cap constant integer := 20;
  c_window constant interval := interval '24 hours';
begin
  if p_limit is null or p_limit not between 1 and 20 then
    raise exception using errcode = '22023', message = 'claim_due_catalog_updates: invalid limit';
  end if;

  return query
  with due as (
    select d.id
    from public.sites d
    where d.changes_pending_since is not null
      and d.live_commit_sha is not null
      and (
        d.last_change_at <= now() - interval '2 minutes'
        or d.changes_pending_since <= now() - interval '10 minutes'
      )
      and (
        d.last_build_status in ('idle', 'succeeded')
        or (
          d.last_build_status = 'failed'
          and d.catalog_version > coalesce(d.build_catalog_version, -1)
        )
        or (
          d.last_build_status in ('queued', 'building')
          and d.last_build_status_at <= now() - interval '20 minutes'
        )
      )
      and (
        d.build_window_started_at is null
        or d.build_window_started_at <= now() - c_window
        or d.builds_in_window < c_cap
      )
    order by d.changes_pending_since, d.id
    limit p_limit
    for update of d skip locked
  ),
  claimed as (
    update public.sites s
    set last_build_status = 'queued',
        last_build_status_at = now(),
        last_build_run_id = null,
        build_window_started_at = case
          when s.build_window_started_at is null or s.build_window_started_at <= now() - c_window
            then now()
          else s.build_window_started_at
        end,
        builds_in_window = case
          when s.build_window_started_at is null or s.build_window_started_at <= now() - c_window
            then 1
          else s.builds_in_window + 1
        end
    from due
    where s.id = due.id
    returning s.id, s.slug, s.live_commit_sha
  )
  select c.id, c.slug, c.live_commit_sha from claimed c;
end;
$$;

-- release_catalog_update_claim, version 2: a dispatch that failed for a passing reason started no
-- build, so it gives its place in the window back.
create or replace function public.release_catalog_update_claim(p_site_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_site_id is null then
    raise exception using errcode = '22023', message = 'release_catalog_update_claim: invalid site_id';
  end if;
  update public.sites s
  set last_build_status = 'idle',
      last_build_status_at = now(),
      builds_in_window = greatest(s.builds_in_window - 1, 0)
  where s.id = p_site_id and s.last_build_status = 'queued' and s.last_build_run_id is null;
  return found;
end;
$$;

-- The sites a human should look at: builds failing in a row, or pending changes held back by the
-- cap. The Worker logs one alert per row from its daily job.
create function public.catalog_update_alerts(p_min_failures integer default 3)
returns table (site_id uuid, slug text, reason text, count integer, since timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_min_failures is null or p_min_failures not between 1 and 100 then
    raise exception using errcode = '22023', message = 'catalog_update_alerts: invalid min_failures';
  end if;

  return query
  select s.id, s.slug, 'failing'::text, s.consecutive_build_failures, s.last_build_status_at
  from public.sites s
  where s.consecutive_build_failures >= p_min_failures
  union all
  select s.id, s.slug, 'capped'::text, s.builds_in_window, s.build_window_started_at
  from public.sites s
  where s.changes_pending_since is not null
    and s.build_window_started_at > now() - interval '24 hours'
    and s.builds_in_window >= 20
  order by 2, 3;
end;
$$;

revoke execute on function public.catalog_update_alerts(integer) from public, anon, authenticated;
grant execute on function public.catalog_update_alerts(integer) to service_role;

-- form_site: a form's Origin → its site --------------------------------------------------------------
-- By a registered production hostname, or (the dev Worker's demo hosts, <slug>.<preview domain>)
-- by slug. Only sites of active companies. Nothing personal is returned.

create function public.form_site(p_hostname text default null, p_slug text default null)
returns table (site_id uuid, slug text, mode text, modules jsonb, turnstile_group text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (p_hostname is null) = (p_slug is null) then
    raise exception using errcode = '22023', message = 'form_site: give a hostname or a slug';
  end if;
  if p_hostname is not null and not private.is_hostname_list(jsonb_build_array(p_hostname)) then
    raise exception using errcode = '22023', message = 'form_site: invalid hostname';
  end if;
  if p_slug is not null and (p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63) then
    raise exception using errcode = '22023', message = 'form_site: invalid slug';
  end if;

  return query
  select s.id, s.slug, s.mode, s.modules, s.turnstile_group
  from public.sites s
  join public.companies c on c.id = s.company_id
  where c.status = 'active'
    and (
      (p_hostname is not null and s.hostnames ? p_hostname)
      or (p_slug is not null and s.slug = p_slug)
    );
end;
$$;

revoke execute on function public.form_site(text, text) from public, anon, authenticated;
grant execute on function public.form_site(text, text) to service_role;

-- submit_request, version 3 -------------------------------------------------------------------------
-- As the P1-04 review version, plus: the form's module must be enabled on the site. Enquiries come
-- from the contact form (Business Display, always on); quotes need the quotes module
-- (packages/data REQUEST_TYPE_MODULE). It also returns whether the request was stored as a test
-- (a demo site forces it), so the Worker answers with the right reference. A new result column
-- needs a new function: same arguments, grants given again below.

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
  p_is_test boolean default false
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

  -- A site that was never published to production can only take test submissions. The caller
  -- can switch test mode on, never off.
  v_is_test := p_is_test or v_site_mode = 'demo';

  -- 2. Next number for (company, type, test or not). Concurrent calls wait on this row lock until
  --    the first transaction ends; on conflict makes two first calls safe.
  insert into private.request_counters as c (company_id, type, is_test, next_value)
  values (v_company_id, p_type, v_is_test, 2)
  on conflict (company_id, type, is_test) do update set next_value = c.next_value + 1
  returning c.next_value - 1 into v_number;

  -- 3. The request, its first event and its notifications.
  insert into public.requests as r (
    company_id, site_id, release_id, type, number, locale, customer_name, phone, email, message,
    consent_at, consent_text_version, marketing_opt_in, is_test
  )
  values (
    v_company_id, p_site_id, v_release_id, p_type, v_number, p_locale, v_customer_name, v_phone,
    v_email, v_message, now(), v_consent_text_version, p_marketing_opt_in, v_is_test
  )
  returning r.id into v_request_id;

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

revoke execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_request(uuid, text, text, text, text, text, text, text, boolean, boolean)
  to service_role;

-- Test submissions are deleted after 7 days ----------------------------------------------------------
-- Demo forms may hold a real visitor's details (PDPL), so they are kept only long enough to check
-- that a demo works. Their events and outbox rows go with them (on delete cascade). At most 5000
-- per run; the next day's run takes the rest.

create function public.purge_test_requests()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.requests r
  where r.id in (
    select t.id
    from public.requests t
    where t.is_test and t.created_at < now() - interval '7 days'
    order by t.created_at, t.id
    limit 5000
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.purge_test_requests() from public, anon, authenticated;
grant execute on function public.purge_test_requests() to service_role;
