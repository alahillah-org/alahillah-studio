-- P0-05 spike · Sites, catalog-change tracking and catalog-update bookkeeping (plan §18.4, §20.2,
-- §20.5; ADR-0006). A minimal slice: P1-04 owns the full sites and site_releases schema.
--
-- The loop:
--   1. an owner changes a service; a trigger bumps sites.catalog_version and marks the site
--      pending, in the owner's own transaction;
--   2. every minute the api Worker (secret key) calls claim_due_catalog_updates() and starts the
--      catalog-update workflow for each claimed site, then record_catalog_update_dispatch() (or
--      release_catalog_update_claim() when the dispatch failed);
--   3. the workflow calls catalog_update_begin() (catalog and version from one snapshot), builds
--      the live design commit, uploads, switches the live pointer, then catalog_update_finish(),
--      or catalog_update_fail() on failure. Pending is cleared only if no edit arrived meanwhile.
--
-- Why a version counter and not timestamps: now() is the transaction START time, so an edit whose
-- transaction began before the build read the catalog but committed after it carries an older
-- timestamp than changes the build did see. See docs/research/2026-10-01-P0-05-*.md section 5.

-- Sites ----------------------------------------------------------------------------------------

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  slug text not null unique
    constraint sites_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 63),
  -- The live release and the design commit it was built from. A catalog update rebuilds exactly
  -- this commit; only publish (P1-11) moves it.
  live_release_id text
    constraint sites_live_release_id_format check (live_release_id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  live_commit_sha text
    constraint sites_live_commit_sha_format check (live_commit_sha ~ '^[0-9a-f]{40}$'),
  -- Catalog changes that are not live yet: the first one (null = nothing pending), the latest
  -- one (the 2-minute debounce), and a counter bumped by every change.
  changes_pending_since timestamptz,
  last_change_at timestamptz,
  catalog_version bigint not null default 0,
  -- Catalog version in the live release, and the version the current or last build read.
  live_catalog_version bigint,
  build_catalog_version bigint,
  last_build_status text not null default 'idle'
    constraint sites_last_build_status_valid
      check (last_build_status in ('idle', 'queued', 'building', 'succeeded', 'failed')),
  last_build_status_at timestamptz not null default now(),
  -- GitHub Actions run of the current or last build (recorded at dispatch and at begin).
  last_build_run_id bigint
    constraint sites_last_build_run_id_positive check (last_build_run_id > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sites_company_id_idx on public.sites (company_id);
create index sites_pending_idx on public.sites (changes_pending_since)
  where changes_pending_since is not null;

create trigger sites_set_updated_at
  before update on public.sites
  for each row execute function private.set_updated_at();

alter table public.sites enable row level security;

-- Members read their own site (the portal shows its build status). Nobody signed in writes it:
-- the trigger, the functions below and the secret key (seeding) do. Agency staff editing sites
-- from the studio is P1-04/P1-07.
revoke all on public.sites from anon, authenticated, service_role;
grant select on public.sites to authenticated;
grant select, insert, update on public.sites to service_role;

create policy sites_select on public.sites
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

-- Releases (operational, private: written only by catalog_update_finish) -------------------------

create table private.site_releases (
  id text primary key
    constraint site_releases_id_format check (id ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
  site_id uuid not null references public.sites (id) on delete restrict,
  kind text not null
    constraint site_releases_kind_valid
      check (kind in ('demo', 'production', 'catalog_update', 'security_rebuild')),
  commit_sha text not null
    constraint site_releases_commit_sha_format check (commit_sha ~ '^[0-9a-f]{40}$'),
  catalog_version bigint not null,
  run_id bigint not null
    constraint site_releases_run_id_positive check (run_id > 0),
  -- Timings measured by the workflow (spike latency evidence). Small object only.
  metrics jsonb not null default '{}'::jsonb
    constraint site_releases_metrics_object
      check (jsonb_typeof(metrics) = 'object' and length(metrics::text) <= 4096),
  created_at timestamptz not null default now()
);

create index site_releases_site_id_idx on private.site_releases (site_id, created_at);

alter table private.site_releases enable row level security;
revoke all on private.site_releases from public, anon, authenticated, service_role;

alter table public.sites
  add constraint sites_live_release_id_fkey
  foreign key (live_release_id) references private.site_releases (id);
create index sites_live_release_id_idx on public.sites (live_release_id);

-- Catalog changes mark the company's site(s) pending ---------------------------------------------
-- security definer: owners have no grant on sites. A trigger function needs no EXECUTE grant for
-- the role whose statement fires it (P0-02 research, section 10).

create function private.mark_catalog_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_ids uuid[] := case tg_op
    when 'INSERT' then array[new.company_id]
    when 'DELETE' then array[old.company_id]
    else array[old.company_id, new.company_id] -- a move (secret key only) changes both catalogs
  end;
begin
  update public.sites s
  set catalog_version = s.catalog_version + 1,
      last_change_at = now(),
      changes_pending_since = coalesce(s.changes_pending_since, now())
  where s.company_id = any (v_company_ids);
  return null;
end;
$$;

revoke execute on function private.mark_catalog_changed() from public;

create trigger services_mark_catalog_changed
  after insert or delete on public.services
  for each row execute function private.mark_catalog_changed();

-- Only real changes count: an update that rewrites the same values (or only touches updated_at)
-- doesn't start a rebuild.
create trigger services_mark_catalog_changed_on_update
  after update on public.services
  for each row
  when ((to_jsonb(old) - 'updated_at') is distinct from (to_jsonb(new) - 'updated_at'))
  execute function private.mark_catalog_changed();

-- Cron: claim the sites that are due ----------------------------------------------------------------
-- Due = pending, has a live design commit, idle for 2 minutes (or pending for 10, so a long
-- editing session can't postpone the update forever), and no build in flight. A failed build is
-- retried only once a newer catalog version exists; a queued or building row untouched for 20
-- minutes (a pending run that GitHub replaced, a dead runner) is claimable again.
-- `for update skip locked` + the status change make overlapping cron ticks safe.

create function public.claim_due_catalog_updates(p_limit integer default 10)
returns table (site_id uuid, slug text, commit_sha text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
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
    order by d.changes_pending_since, d.id
    limit p_limit
    for update of d skip locked
  ),
  claimed as (
    update public.sites s
    set last_build_status = 'queued',
        last_build_status_at = now(),
        last_build_run_id = null
    from due
    where s.id = due.id
    returning s.id, s.slug, s.live_commit_sha
  )
  select c.id, c.slug, c.live_commit_sha from claimed c;
end;
$$;

-- After a successful dispatch: remember the run, so the run can report a failure even before it
-- reaches catalog_update_begin().
create function public.record_catalog_update_dispatch(p_site_id uuid, p_run_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_site_id is null then
    raise exception using errcode = '22023', message = 'record_catalog_update_dispatch: invalid site_id';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = 'record_catalog_update_dispatch: invalid run_id';
  end if;
  update public.sites s
  set last_build_run_id = p_run_id
  where s.id = p_site_id and s.last_build_status = 'queued' and s.last_build_run_id is null;
  return found;
end;
$$;

-- After a failed dispatch: give the claim back, so the next tick tries again.
create function public.release_catalog_update_claim(p_site_id uuid)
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
  set last_build_status = 'idle', last_build_status_at = now()
  where s.id = p_site_id and s.last_build_status = 'queued' and s.last_build_run_id is null;
  return found;
end;
$$;

-- Workflow: start a build ---------------------------------------------------------------------------
-- Refuses any commit other than the live one, so a dispatch can never publish a newer (or
-- foreign) design. Returns the catalog and the version it belongs to, read in ONE statement.

create function public.catalog_update_begin(p_slug text, p_commit_sha text, p_run_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_site_id uuid;
  v_live_commit_sha text;
  v_status text;
  v_status_at timestamptz;
  v_version bigint;
  v_last_change_at timestamptz;
  v_services jsonb;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'catalog_update_begin: invalid slug';
  end if;
  if p_commit_sha is null or p_commit_sha !~ '^[0-9a-f]{40}$' then
    raise exception using errcode = '22023', message = 'catalog_update_begin: invalid commit_sha';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = 'catalog_update_begin: invalid run_id';
  end if;

  -- One statement, one snapshot: an owner's edit and its version bump are both seen or both not.
  select
    s.id, s.live_commit_sha, s.last_build_status, s.last_build_status_at, s.catalog_version,
    s.last_change_at,
    (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('id', sv.id, 'name', sv.name, 'sort', sv.sort)
          order by sv.sort, sv.id
        ),
        '[]'::jsonb
      )
      from public.services sv
      where sv.company_id = s.company_id and sv.deleted_at is null
    )
  into v_site_id, v_live_commit_sha, v_status, v_status_at, v_version, v_last_change_at, v_services
  from public.sites s
  where s.slug = p_slug;

  if v_site_id is null then
    raise exception using errcode = '22023', message = 'catalog_update_begin: unknown site';
  end if;
  if v_live_commit_sha is distinct from p_commit_sha then
    raise exception using errcode = '22023', message = 'catalog_update_begin: commit is not the live commit';
  end if;

  update public.sites s
  set last_build_status = 'building',
      last_build_status_at = now(),
      last_build_run_id = p_run_id,
      build_catalog_version = v_version
  where s.id = v_site_id;

  return jsonb_build_object(
    'siteId', v_site_id,
    'slug', p_slug,
    'commitSha', v_live_commit_sha,
    'catalogVersion', v_version,
    'lastChangeAt', v_last_change_at,
    -- When the cron claimed the site (null for a manual run): splits the latency into stages.
    'queuedAt', case when v_status = 'queued' then v_status_at end,
    'services', v_services
  );
end;
$$;

-- Workflow: the new release is live -------------------------------------------------------------

create function public.catalog_update_finish(
  p_slug text,
  p_run_id bigint,
  p_release_id text,
  p_commit_sha text,
  p_catalog_version bigint,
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
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid slug';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid run_id';
  end if;
  if p_release_id is null or p_release_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid release_id';
  end if;
  if p_commit_sha is null or p_commit_sha !~ '^[0-9a-f]{40}$' then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid commit_sha';
  end if;
  if p_catalog_version is null or p_catalog_version < 0 then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid catalog_version';
  end if;
  if p_metrics is null or jsonb_typeof(p_metrics) <> 'object' or length(p_metrics::text) > 4096 then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid metrics';
  end if;

  select s.* into v_site from public.sites s where s.slug = p_slug for update;
  if v_site.id is null then
    raise exception using errcode = '22023', message = 'catalog_update_finish: unknown site';
  end if;
  -- Only the run that began this build may finish it, with what it read.
  if v_site.last_build_status <> 'building'
    or v_site.last_build_run_id is distinct from p_run_id
    or v_site.build_catalog_version is distinct from p_catalog_version
    or v_site.live_commit_sha is distinct from p_commit_sha
  then
    raise exception using errcode = '22023', message = 'catalog_update_finish: not the current build';
  end if;

  insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id, metrics)
  values (p_release_id, v_site.id, 'catalog_update', p_commit_sha, p_catalog_version, p_run_id, p_metrics);

  -- Clear pending only if nothing changed since the build read the catalog. Otherwise the site
  -- stays pending and the next tick rebuilds it after the debounce.
  update public.sites s
  set live_release_id = p_release_id,
      live_catalog_version = p_catalog_version,
      changes_pending_since = case
        when s.catalog_version = p_catalog_version then null
        else s.changes_pending_since
      end,
      last_build_status = 'succeeded',
      last_build_status_at = now()
  where s.id = v_site.id;

  return jsonb_build_object('stillPending', v_site.catalog_version <> p_catalog_version);
end;
$$;

-- Workflow: the build failed or was cancelled. The live release is untouched; the site stays
-- pending. Only the run that holds the build may mark it failed.

create function public.catalog_update_fail(p_slug text, p_run_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'catalog_update_fail: invalid slug';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = 'catalog_update_fail: invalid run_id';
  end if;
  update public.sites s
  set last_build_status = 'failed', last_build_status_at = now()
  where s.slug = p_slug
    and s.last_build_run_id = p_run_id
    and s.last_build_status in ('queued', 'building');
  return found;
end;
$$;

-- Only the secret key (api Worker, CI) runs the bookkeeping functions.
revoke execute on function public.claim_due_catalog_updates(integer) from public, anon, authenticated;
revoke execute on function public.record_catalog_update_dispatch(uuid, bigint) from public, anon, authenticated;
revoke execute on function public.release_catalog_update_claim(uuid) from public, anon, authenticated;
revoke execute on function public.catalog_update_begin(text, text, bigint) from public, anon, authenticated;
revoke execute on function public.catalog_update_finish(text, bigint, text, text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.catalog_update_fail(text, bigint) from public, anon, authenticated;

grant execute on function public.claim_due_catalog_updates(integer) to service_role;
grant execute on function public.record_catalog_update_dispatch(uuid, bigint) to service_role;
grant execute on function public.release_catalog_update_claim(uuid) to service_role;
grant execute on function public.catalog_update_begin(text, text, bigint) to service_role;
grant execute on function public.catalog_update_finish(text, bigint, text, text, bigint, jsonb) to service_role;
grant execute on function public.catalog_update_fail(text, bigint) to service_role;
