-- P0-05 spike · Hardening of the catalog-update bookkeeping after review (code review M3, minor 1
-- and 2; security review M4). Same signatures, so the grants of the first migration still apply;
-- one new function for refused dispatches.
--
--   * A failure before `begin` (or a dispatch GitHub refuses for good) is not retried until a
--     newer edit: otherwise the cron would start a billed run every minute, forever.
--   * "Still pending" after a build restarts the pending clock, so the 10-minute maximum wait
--     can't turn a long editing session into back-to-back builds.
--   * `begin` never takes over a build that another run is doing.

-- Begin: as before, but refuse while another run holds a fresh build ---------------------------

create or replace function public.catalog_update_begin(p_slug text, p_commit_sha text, p_run_id bigint)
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
  v_run_id bigint;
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
    s.id, s.live_commit_sha, s.last_build_status, s.last_build_status_at, s.last_build_run_id,
    s.catalog_version, s.last_change_at,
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
  into v_site_id, v_live_commit_sha, v_status, v_status_at, v_run_id, v_version,
    v_last_change_at, v_services
  from public.sites s
  where s.slug = p_slug;

  if v_site_id is null then
    raise exception using errcode = '22023', message = 'catalog_update_begin: unknown site';
  end if;
  if v_live_commit_sha is distinct from p_commit_sha then
    raise exception using errcode = '22023', message = 'catalog_update_begin: commit is not the live commit';
  end if;
  -- Another run is building (and not stale): never take its build over.
  if v_status = 'building'
    and v_run_id is distinct from p_run_id
    and v_status_at > now() - interval '20 minutes'
  then
    raise exception using errcode = '22023', message = 'catalog_update_begin: another build is running';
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

-- Finish: as before, but an edit during the build restarts the pending clock -------------------

create or replace function public.catalog_update_finish(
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
  -- stays pending, counted from now: the next build waits for the debounce, and the 10-minute
  -- maximum starts again (so continuous edits give at most one build per 10 minutes).
  update public.sites s
  set live_release_id = p_release_id,
      live_catalog_version = p_catalog_version,
      changes_pending_since = case
        when s.catalog_version = p_catalog_version then null
        else now()
      end,
      last_build_status = 'succeeded',
      last_build_status_at = now()
  where s.id = v_site.id;

  return jsonb_build_object('stillPending', v_site.catalog_version <> p_catalog_version);
end;
$$;

-- Fail: a run that failed before `begin` counts as having tried the current version -------------

create or replace function public.catalog_update_fail(p_slug text, p_run_id bigint)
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
  -- A build that began keeps the version it read (edits made during it are retried after the
  -- debounce). A run that failed before reading anything is charged the current version, so only
  -- a newer edit retries it.
  update public.sites s
  set last_build_status = 'failed',
      last_build_status_at = now(),
      build_catalog_version = case
        when s.last_build_status = 'queued' then s.catalog_version
        else s.build_catalog_version
      end
  where s.slug = p_slug
    and s.last_build_run_id = p_run_id
    and s.last_build_status in ('queued', 'building');
  return found;
end;
$$;

-- The cron: GitHub refused the dispatch for good (bad credential, no access, no such workflow
-- or ref). Mark the claim failed instead of releasing it, so the next tick doesn't try again
-- until the owner's next edit. Temporary failures (5xx, 429, network) use
-- release_catalog_update_claim instead.

create function public.fail_catalog_update_claim(p_site_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_site_id is null then
    raise exception using errcode = '22023', message = 'fail_catalog_update_claim: invalid site_id';
  end if;
  update public.sites s
  set last_build_status = 'failed',
      last_build_status_at = now(),
      build_catalog_version = s.catalog_version
  where s.id = p_site_id and s.last_build_status = 'queued' and s.last_build_run_id is null;
  return found;
end;
$$;

revoke execute on function public.fail_catalog_update_claim(uuid) from public, anon, authenticated;
grant execute on function public.fail_catalog_update_claim(uuid) to service_role;
