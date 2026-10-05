-- P1-04 · Fixes from the P1-04 code and security reviews (2026-10-05), before the first push to a
-- hosted project. The earlier P1-04 files stay as they are (append-only).
--
--   * submit_request: a site in demo mode always stores test requests (plan §19.3, §21: "no module
--     can bypass this"), whatever the caller passes. Owner alerts go only to confirmed addresses.
--   * set_request_status: the caller's access is part of the locking query, so nobody can lock (or
--     wait on) another company's request.
--   * Single-line text also refuses the line and paragraph separators (U+2028, U+2029).
--   * Photo files: deleting a photos row (the purge, or agency staff) queues its Storage key until
--     the api Worker confirms the file is gone, so a failed Worker run can't orphan a file.
--   * The staff/membership guard takes a per-user lock, so two concurrent inserts can't both pass.
--   * Indexes: the hostname guard's ?| can use the GIN index; the outbox gets its company_id index.

-- Text rules: U+2028 and U+2029 break a single line like a newline does ------------------------
create or replace function private.is_plain_text(p_value text, p_max_length integer, p_multiline boolean)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    length(p_value) between 1 and p_max_length
    and p_value !~ E'^[\\t\\n\\v\\f\\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
    and p_value !~ E'[\u202a-\u202e\u2066-\u2069]'
    and case
      when p_multiline then p_value !~ E'[\u0001-\u0008\u000b-\u001f\u007f-\u009f]'
      else p_value !~ E'[\u0001-\u001f\u007f-\u009f\u2028\u2029]'
    end,
    false
  );
$$;

-- Agency staff never hold company memberships: serialised per user -----------------------------
-- Without the lock, a membership insert and a staff_profiles insert for the same user in two
-- concurrent transactions each miss the other's uncommitted row. With it, the second waits for the
-- first to commit, and its check (a new snapshot per statement) sees the committed row.
create or replace function private.guard_staff_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('private.guard_staff_membership'), hashtext(new.user_id::text));
  if tg_table_name = 'memberships' then
    if exists (select 1 from public.staff_profiles s where s.user_id = new.user_id) then
      raise exception using
        errcode = '23514',
        message = 'memberships: agency staff cannot be company members';
    end if;
  elsif exists (select 1 from public.memberships m where m.user_id = new.user_id) then
    raise exception using
      errcode = '23514',
      message = 'staff_profiles: company members cannot be agency staff';
  end if;
  return null;
end;
$$;

-- set_request_status: authorise in the locking query ---------------------------------------------

create or replace function public.set_request_status(p_request_id uuid, p_to_status text, p_note text default null)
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

  -- Lock the row, but only one the caller may change: two people changing one request are
  -- serialised and each sees the other's status, and nobody can hold another company's row.
  select r.* into v_request
  from public.requests r
  where r.id = p_request_id
    and ((select private.is_agency_staff()) or r.company_id in (select private.member_company_ids()))
  for update of r;
  if v_request.id is null then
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

-- submit_request: demo sites are always test mode; alerts only to confirmed owners ---------------
-- Same signature and grants (create or replace keeps them).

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
  v_site_mode text;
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

  select s.company_id, s.live_release_id, c.default_locale, s.mode
  into v_company_id, v_release_id, v_company_locale, v_site_mode
  from public.sites s
  join public.companies c on c.id = s.company_id
  where s.id = p_site_id and c.status = 'active';
  if v_company_id is null then
    raise exception using errcode = '22023', message = 'submit_request: unknown site or inactive company';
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

  return query select v_request_id, v_number;
end;
$$;

-- Photo files to delete from Storage ------------------------------------------------------------
-- Storage refuses SQL deletes, so the api Worker deletes files through the Storage API. A key
-- stays here from the moment its photos row is deleted until the Worker confirms the file is
-- gone: a failed run gets the same keys again the next day.

create table private.photo_file_deletions (
  storage_path text primary key
    constraint photo_file_deletions_storage_path_valid check (private.is_valid_photo_path(storage_path)),
  queued_at timestamptz not null default now()
);

alter table private.photo_file_deletions enable row level security;
revoke all on private.photo_file_deletions from public, anon, authenticated, service_role;

create function private.queue_photo_file_deletions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.photo_file_deletions (storage_path)
  select o.storage_path from old_rows o
  on conflict (storage_path) do nothing;
  return null;
end;
$$;

revoke execute on function private.queue_photo_file_deletions() from public;

create trigger photos_queue_file_deletions
  after delete on public.photos
  referencing old table as old_rows
  for each statement execute function private.queue_photo_file_deletions();

-- The purge: same counts; photoPaths is now every key still waiting (oldest first, at most 1000
-- per run), not only this run's.
create or replace function public.purge_deleted_catalog_items()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cutoff timestamptz := now() - interval '30 days';
  v_services integer;
  v_categories integer;
  v_photos integer;
  v_photo_paths text[];
begin
  with removed as (
    delete from public.services s where s.deleted_at < v_cutoff returning s.id
  )
  select count(*) into v_services from removed;

  with removed as (
    delete from public.service_categories c where c.deleted_at < v_cutoff returning c.id
  )
  select count(*) into v_categories from removed;

  -- The delete trigger queues the keys.
  with removed as (
    delete from public.photos p where p.deleted_at < v_cutoff returning p.id
  )
  select count(*) into v_photos from removed;

  -- A key that a photos row uses again is no longer the old file's: never delete it.
  delete from private.photo_file_deletions q
  where exists (select 1 from public.photos p where p.storage_path = q.storage_path);

  select coalesce(array_agg(q.storage_path order by q.storage_path), '{}') into v_photo_paths
  from (
    select d.storage_path
    from private.photo_file_deletions d
    order by d.queued_at, d.storage_path
    limit 1000
  ) as q;

  return jsonb_build_object(
    'services', v_services,
    'serviceCategories', v_categories,
    'photos', v_photos,
    'photoPaths', to_jsonb(v_photo_paths)
  );
end;
$$;

-- The api Worker reports the keys it deleted. A key leaves the queue only when its file is really
-- gone from the bucket and no photos row uses it; the others stay for the next run.
create function public.confirm_photo_files_deleted(p_paths text[])
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if coalesce(array_ndims(p_paths), 0) <> 1 or cardinality(p_paths) > 1000 then
    raise exception using errcode = '22023', message = 'confirm_photo_files_deleted: invalid paths';
  end if;

  delete from private.photo_file_deletions q
  where q.storage_path = any (p_paths)
    and not exists (
      select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = q.storage_path
    )
    and not exists (select 1 from public.photos p where p.storage_path = q.storage_path);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.confirm_photo_files_deleted(text[]) from public, anon, authenticated;
grant execute on function public.confirm_photo_files_deleted(text[]) to service_role;

-- Indexes -----------------------------------------------------------------------------------------

-- jsonb_path_ops serves only @>; the hostname guard's ?| (and the Worker's ? lookups) need the
-- default operator class.
drop index public.sites_hostnames_idx;
create index sites_hostnames_idx on public.sites using gin (hostnames);

-- Every tenant row has a company_id index (database rules).
create index notification_outbox_company_id_idx on private.notification_outbox (company_id);
