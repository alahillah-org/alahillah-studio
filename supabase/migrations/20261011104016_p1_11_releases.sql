-- P1-11 · What the release workflows write (plan §18; ADR-0003; research note
-- docs/research/2026-10-11-P1-11-release-workflows.md):
--
--   * private.release_catalog(): the full catalog file a build renders (descriptions, prices,
--     photos with their storage paths), shared by every read below so all builds see one format.
--   * catalog_update_begin, version 3: the same bookkeeping, now returning the full catalog.
--   * release_read(): the catalog and its version for a demo or publish build (no status change).
--   * record_release(): a demo or production release. Production also moves the live pointer
--     facts and mirrors site.json (mode, hostnames, modules, Turnstile group) in ONE update, and
--     numbers the release for the git tag site/<slug>/v<N>.
--   * release_history() and record_rollback(): rollback only to an earlier production or
--     catalog-update release of the same site; the live design commit moves with it, so the next
--     catalog update rebuilds the design that is actually live.
--   * private.site_release_events: who published, rolled back or failed what, and when.
--   * catalog_update_finish/fail, version 3: also write an event.
--
-- Everything here is called by CI with the secret key (service_role) only.

-- Releases: a number per production publish (the git tag) -----------------------------------------

alter table private.site_releases
  add column publish_number integer
    constraint site_releases_publish_number_positive check (publish_number > 0),
  -- Only production releases are numbered (record_release numbers every one it records).
  add constraint site_releases_publish_number_production
    check (publish_number is null or kind = 'production'),
  add constraint site_releases_site_publish_number_key unique (site_id, publish_number);

-- Events ------------------------------------------------------------------------------------------

create table private.site_release_events (
  id bigint generated always as identity primary key,
  site_id uuid not null references public.sites (id) on delete restrict,
  kind text not null
    constraint site_release_events_kind_valid
    check (kind in ('demo', 'publish', 'rollback', 'catalog_update', 'failed')),
  -- The release the event made live (or tried to); null for a failure before any upload.
  release_id text references private.site_releases (id),
  previous_release_id text references private.site_releases (id),
  -- What failed: demo, publish, rollback or catalog_update (failures only).
  failed_kind text
    constraint site_release_events_failed_kind_valid
    check (
      (kind = 'failed') = (failed_kind is not null)
      and (failed_kind is null or failed_kind in ('demo', 'publish', 'rollback', 'catalog_update'))
    ),
  actor text not null
    constraint site_release_events_actor_format
    check (actor ~ '^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}(\[bot\])?$'),
  run_id bigint not null
    constraint site_release_events_run_id_positive check (run_id > 0),
  note text
    constraint site_release_events_note_text
    check (note is null or private.is_plain_text(note, 1000, true)),
  created_at timestamptz not null default now()
);

create index site_release_events_site_id_idx on private.site_release_events (site_id, created_at);
create index site_release_events_release_id_idx on private.site_release_events (release_id);
create index site_release_events_previous_release_id_idx
  on private.site_release_events (previous_release_id);

alter table private.site_release_events enable row level security;
revoke all on private.site_release_events from public, anon, authenticated, service_role;

-- Shared input checks -------------------------------------------------------------------------------

create function private.assert_release_inputs(
  p_fn text,
  p_slug text,
  p_release_id text,
  p_run_id bigint,
  p_actor text
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = p_fn || ': invalid slug';
  end if;
  if p_release_id is not null and p_release_id !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$' then
    raise exception using errcode = '22023', message = p_fn || ': invalid release_id';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = p_fn || ': invalid run_id';
  end if;
  if p_actor is null or p_actor !~ '^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}(\[bot\])?$' then
    raise exception using errcode = '22023', message = p_fn || ': invalid actor';
  end if;
end;
$$;

-- Called only from the security definer functions below (as their owner).
revoke execute on function private.assert_release_inputs(text, text, text, bigint, text) from public;

-- The catalog file --------------------------------------------------------------------------------
-- Catalog format 1 (apps/site-renderer/scripts/build-snapshot.ts): visible, not removed services in
-- sort order, each with its texts and photo. `photos` lists every photo of the company (not removed)
-- with its storage path and hash, so the release tooling downloads exactly the ones the catalog and
-- the design reference. Categories have no slugs yet (P1-08 follow-up), so `category` stays null.
-- Called inside the statement that reads catalog_version: one snapshot.

create function private.release_catalog(p_company_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'services', coalesce((
      select jsonb_agg(
        -- Optional texts are left out when empty; a photo keeps `alt: null` (the format's field).
        jsonb_strip_nulls(jsonb_build_object(
          'id', sv.id,
          'name', sv.name,
          'description', sv.short_desc,
          'priceLabel', sv.price_label,
          'featured', sv.featured,
          'sort', sv.sort
        ))
        || case when p.id is not null then jsonb_build_object('photo', jsonb_build_object(
          'id', p.id,
          'alt', p.alt,
          'focal', jsonb_build_object('x', p.focal_x, 'y', p.focal_y)
        )) else '{}'::jsonb end
        || jsonb_build_object('category', null)
        order by sv.sort, sv.id
      )
      from public.services sv
      left join public.photos p
        on p.id = sv.photo_id and p.company_id = sv.company_id and p.deleted_at is null
      where sv.company_id = p_company_id and sv.deleted_at is null and sv.visible
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', p.id, 'storagePath', p.storage_path, 'sha256', p.sha256)
        order by p.id
      )
      from public.photos p
      where p.company_id = p_company_id and p.deleted_at is null
    ), '[]'::jsonb)
  );
$$;

revoke execute on function private.release_catalog(uuid) from public;

-- catalog_update_begin, version 3: the full catalog ------------------------------------------------
-- Same checks and bookkeeping as version 2 (P1-04); `services` now carries the full catalog file
-- and `photos` is new. The release tooling validates the result (scripts/release/supabase.ts).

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
  v_catalog jsonb;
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
    s.catalog_version, s.last_change_at, private.release_catalog(s.company_id)
  into v_site_id, v_live_commit_sha, v_status, v_status_at, v_run_id, v_version,
    v_last_change_at, v_catalog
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
    'services', v_catalog -> 'services',
    'photos', v_catalog -> 'photos'
  );
end;
$$;

-- release_read: the catalog for a demo or publish build -------------------------------------------
-- Read only. Also returns what publish and rollback must know about the live release.

create function public.release_read(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'release_read: invalid slug';
  end if;

  -- One statement, one snapshot (as catalog_update_begin).
  select jsonb_build_object(
    'siteId', s.id,
    'slug', s.slug,
    'companyId', s.company_id,
    'catalogVersion', s.catalog_version,
    'mode', s.mode,
    'liveReleaseId', s.live_release_id,
    'liveCommitSha', s.live_commit_sha,
    'hostnames', s.hostnames
  ) || private.release_catalog(s.company_id)
  into v_result
  from public.sites s
  where s.slug = p_slug;

  if v_result is null then
    raise exception using errcode = '22023', message = 'release_read: unknown site';
  end if;
  return v_result;
end;
$$;

-- release_hostname_conflicts: hostnames another site already owns --------------------------------
-- Publish asks before it switches any pointer (security review M1): a site.json that lists another
-- company's domain must stop the run, not overwrite that domain's pointer and fail afterwards.

create function public.release_hostname_conflicts(p_slug text, p_hostnames jsonb)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'release_hostname_conflicts: invalid slug';
  end if;
  if p_hostnames is null or not private.is_hostname_list(p_hostnames) then
    raise exception using errcode = '22023', message = 'release_hostname_conflicts: invalid hostnames';
  end if;
  return coalesce((
    select array_agg(h.value order by h.value)
    from jsonb_array_elements_text(p_hostnames) as h (value)
    where exists (
      select 1 from public.sites s
      where s.slug <> p_slug and s.hostnames ? h.value
    )
  ), '{}'::text[]);
end;
$$;

-- record_release: a demo or production release is uploaded and switched ---------------------------
-- p_site (production only) is what publish mirrors from site.json:
--   { "hostnames": [...], "modules": { "<module>": { "enabled": bool } }, "turnstileGroup": text|null }
-- Hostnames are the ones the release is served on (production domains, or the dev account's live
-- hostname). The pending rule is catalog_update_finish's: cleared only when the build read the
-- current catalog version.

create function public.record_release(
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
      or exists (select 1 from jsonb_object_keys(p_site) k where k not in ('hostnames', 'modules', 'turnstileGroup'))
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

-- release_history: the releases a rollback may choose, newest first --------------------------------

create function public.release_history(p_slug text, p_limit integer default 20)
returns table (
  release_id text,
  kind text,
  commit_sha text,
  catalog_version bigint,
  publish_number integer,
  is_live boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'release_history: invalid slug';
  end if;
  if p_limit is null or p_limit not between 1 and 100 then
    raise exception using errcode = '22023', message = 'release_history: invalid limit';
  end if;

  return query
  select r.id, r.kind, r.commit_sha, r.catalog_version, r.publish_number,
    coalesce(r.id = s.live_release_id, false), r.created_at
  from private.site_releases r
  join public.sites s on s.id = r.site_id
  where s.slug = p_slug and r.kind in ('production', 'catalog_update')
  order by r.created_at desc, r.id desc
  limit p_limit;
end;
$$;

-- record_rollback: the live pointer was switched back to an earlier release -----------------------

create function public.record_rollback(
  p_slug text,
  p_release_id text,
  p_run_id bigint,
  p_actor text,
  p_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_site public.sites%rowtype;
  v_release private.site_releases%rowtype;
  v_note text := nullif(private.trim_text(p_note), '');
begin
  perform private.assert_release_inputs('record_rollback', p_slug, p_release_id, p_run_id, p_actor);
  if p_release_id is null then
    raise exception using errcode = '22023', message = 'record_rollback: invalid release_id';
  end if;

  select s.* into v_site from public.sites s where s.slug = p_slug for update;
  if v_site.id is null then
    raise exception using errcode = '22023', message = 'record_rollback: unknown site';
  end if;
  select r.* into v_release from private.site_releases r where r.id = p_release_id;
  if v_release.id is null or v_release.site_id <> v_site.id
    or v_release.kind not in ('production', 'catalog_update')
  then
    raise exception using errcode = '22023', message = 'record_rollback: not a published release of this site';
  end if;
  if v_site.live_release_id = p_release_id then
    raise exception using errcode = '22023', message = 'record_rollback: the release is already live';
  end if;

  insert into private.site_release_events (site_id, kind, release_id, previous_release_id, actor, run_id, note)
  values (v_site.id, 'rollback', p_release_id, v_site.live_release_id, p_actor, p_run_id, v_note);

  -- The live design moves with the release: the next catalog update rebuilds this commit. A release
  -- built from an older catalog than the current one leaves the owner's newer changes pending, so
  -- the cron rebuilds this design with them (code review #3): an owner's edit is never dropped by
  -- a rollback. A failed status no longer blocks that claim (the failure was the newer release's);
  -- a queued or building run is left alone.
  update public.sites s
  set live_release_id = p_release_id,
      live_commit_sha = v_release.commit_sha,
      live_catalog_version = v_release.catalog_version,
      changes_pending_since = case
        when v_release.catalog_version < s.catalog_version then coalesce(s.changes_pending_since, now())
        else s.changes_pending_since
      end,
      last_build_status = case
        when v_release.catalog_version < s.catalog_version and s.last_build_status = 'failed' then 'idle'
        else s.last_build_status
      end
  where s.id = v_site.id;

  return jsonb_build_object(
    'release', p_release_id,
    'previousRelease', v_site.live_release_id,
    'commitSha', v_release.commit_sha
  );
end;
$$;

-- record_release_failure: a demo, publish or rollback failed (catalog updates use
-- catalog_update_fail). The live release is untouched; staff see the event and GitHub's own
-- failed-run notification.

create function public.record_release_failure(
  p_slug text,
  p_kind text,
  p_run_id bigint,
  p_actor text,
  p_release_id text default null,
  p_note text default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_site_id uuid;
  v_release_id text;
begin
  perform private.assert_release_inputs('record_release_failure', p_slug, p_release_id, p_run_id, p_actor);
  if p_kind is null or p_kind not in ('demo', 'publish', 'rollback') then
    raise exception using errcode = '22023', message = 'record_release_failure: invalid kind';
  end if;
  select s.id into v_site_id from public.sites s where s.slug = p_slug;
  if v_site_id is null then
    return false;
  end if;
  -- Only a recorded release of this site is linked (an upload that failed has no row).
  select r.id into v_release_id
  from private.site_releases r
  where r.id = p_release_id and r.site_id = v_site_id;

  insert into private.site_release_events (site_id, kind, failed_kind, release_id, actor, run_id, note)
  values (v_site_id, 'failed', p_kind, v_release_id, p_actor, p_run_id, nullif(private.trim_text(p_note), ''));
  return true;
end;
$$;

-- catalog_update_finish, version 3: also an event (actor: whoever started the run) ------------------

create or replace function public.catalog_update_finish(
  p_slug text,
  p_run_id bigint,
  p_release_id text,
  p_commit_sha text,
  p_catalog_version bigint,
  p_metrics jsonb default '{}'::jsonb,
  p_actor text default 'unknown'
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
  if p_actor is null or p_actor !~ '^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}(\[bot\])?$' then
    raise exception using errcode = '22023', message = 'catalog_update_finish: invalid actor';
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

  insert into private.site_releases (id, site_id, kind, commit_sha, catalog_version, run_id, metrics, published_by)
  values (p_release_id, v_site.id, 'catalog_update', p_commit_sha, p_catalog_version, p_run_id, p_metrics, p_actor);

  insert into private.site_release_events (site_id, kind, release_id, previous_release_id, actor, run_id)
  values (v_site.id, 'catalog_update', p_release_id, v_site.live_release_id, p_actor, p_run_id);

  -- Clear pending only if nothing changed since the build read the catalog (version 2's rule).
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

-- The old six-argument signature is replaced, not overloaded.
drop function public.catalog_update_finish(text, bigint, text, text, bigint, jsonb);

-- catalog_update_fail, version 3: also an event when it marked the build ---------------------------

create or replace function public.catalog_update_fail(p_slug text, p_run_id bigint)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_site_id uuid;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) > 63 then
    raise exception using errcode = '22023', message = 'catalog_update_fail: invalid slug';
  end if;
  if p_run_id is null or p_run_id <= 0 then
    raise exception using errcode = '22023', message = 'catalog_update_fail: invalid run_id';
  end if;
  -- As version 2: a build that began keeps the version it read; a run that failed before reading
  -- anything is charged the current version, so only a newer edit retries it.
  update public.sites s
  set last_build_status = 'failed',
      last_build_status_at = now(),
      build_catalog_version = case
        when s.last_build_status = 'queued' then s.catalog_version
        else s.build_catalog_version
      end
  where s.slug = p_slug
    and s.last_build_run_id = p_run_id
    and s.last_build_status in ('queued', 'building')
  returning s.id into v_site_id;

  if v_site_id is null then
    return false;
  end if;
  insert into private.site_release_events (site_id, kind, failed_kind, actor, run_id)
  values (v_site_id, 'failed', 'catalog_update', 'unknown', p_run_id);
  return true;
end;
$$;

-- Grants: CI only ------------------------------------------------------------------------------------

revoke execute on function public.release_hostname_conflicts(text, jsonb) from public, anon, authenticated;
grant execute on function public.release_hostname_conflicts(text, jsonb) to service_role;

revoke execute on function public.release_read(text) from public, anon, authenticated;
grant execute on function public.release_read(text) to service_role;

revoke execute on function public.record_release(text, text, text, text, bigint, bigint, text, text, jsonb, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.record_release(text, text, text, text, bigint, bigint, text, text, jsonb, text, jsonb, jsonb)
  to service_role;

revoke execute on function public.release_history(text, integer) from public, anon, authenticated;
grant execute on function public.release_history(text, integer) to service_role;

revoke execute on function public.record_rollback(text, text, bigint, text, text) from public, anon, authenticated;
grant execute on function public.record_rollback(text, text, bigint, text, text) to service_role;

revoke execute on function public.record_release_failure(text, text, bigint, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_release_failure(text, text, bigint, text, text, text) to service_role;

revoke execute on function public.catalog_update_finish(text, bigint, text, text, bigint, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.catalog_update_finish(text, bigint, text, text, bigint, jsonb, text)
  to service_role;
