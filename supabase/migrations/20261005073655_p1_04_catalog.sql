-- P1-04 · The Phase 1 catalog (plan §20.2): service categories, photos and the full services row,
-- server-set soft delete, reordering, the 30-day purge, and staff uploads to the photos bucket.
--
-- Access follows services (P0-02): members manage their own company's rows and soft-delete them;
-- agency staff with aal2 manage every company's rows and alone hard-delete; anon gets nothing.
-- A child row references its parent by (id, company_id), so it can't point into another company.

-- Photo keys: companies/<lowercase uuid>/<file name>.<jpg|jpeg|png|webp|avif> (P0-02 follow-up:
-- image extensions only). Same signature, so the storage policies pick it up.
create or replace function private.is_valid_photo_path(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_name ~ '^companies/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9_-][A-Za-z0-9._-]{0,122}\.(jpe?g|png|webp|avif)$',
    false
  );
$$;

-- Soft delete: the server sets the time ----------------------------------------------------------
-- Members may write deleted_at (that is how they remove an item), but never choose its value: a
-- removal is stamped now(), a removed item keeps its first stamp, and null restores it. So nobody
-- can backdate a removal past the 30-day purge, or postpone a purge by re-stamping it.

create function private.stamp_deleted_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.deleted_at is distinct from old.deleted_at and new.deleted_at is not null then
    new.deleted_at := coalesce(old.deleted_at, now());
  end if;
  return new;
end;
$$;

revoke execute on function private.stamp_deleted_at() from public;

create trigger services_stamp_deleted_at
  before update of deleted_at on public.services
  for each row execute function private.stamp_deleted_at();

-- Service categories --------------------------------------------------------------------------------

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  name jsonb not null
    constraint service_categories_name_localized check (private.is_localized_text(name, 200, false)),
  sort integer not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lets services reference (id, company_id).
  constraint service_categories_id_company_id_key unique (id, company_id)
);

create index service_categories_company_id_idx on public.service_categories (company_id);

create trigger service_categories_set_updated_at
  before update on public.service_categories
  for each row execute function private.set_updated_at();

create trigger service_categories_stamp_deleted_at
  before update of deleted_at on public.service_categories
  for each row execute function private.stamp_deleted_at();

alter table public.service_categories enable row level security;

revoke all on public.service_categories from anon, authenticated, service_role;
grant select, delete on public.service_categories to authenticated;
grant insert (company_id, name, sort) on public.service_categories to authenticated;
grant update (name, sort, deleted_at) on public.service_categories to authenticated;
-- Builds read the catalog with the secret key; the purge is a function.
grant select on public.service_categories to service_role;

create policy service_categories_select on public.service_categories
  for select to authenticated
  using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy service_categories_insert on public.service_categories
  for insert to authenticated
  with check ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy service_categories_update on public.service_categories
  for update to authenticated
  using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()))
  with check ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy service_categories_delete on public.service_categories
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- Photos ---------------------------------------------------------------------------------------
-- One row per uploaded object in the photos bucket. The key must sit in the row's company folder.
-- Removing a row (soft, then the purge) doesn't delete the object: Storage refuses SQL deletes, so
-- the purge returns the keys and the api Worker deletes them through the Storage API.

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  storage_path text not null
    constraint photos_storage_path_key unique
    constraint photos_storage_path_valid check (
      private.is_valid_photo_path(storage_path)
      and split_part(storage_path, '/', 2) = company_id::text
    ),
  -- Content hash, when the uploader computed one (the build hashes the bytes itself).
  sha256 text
    constraint photos_sha256_format check (sha256 ~ '^[0-9a-f]{64}$'),
  alt jsonb
    constraint photos_alt_localized check (alt is null or private.is_localized_text(alt, 300, false)),
  width integer
    constraint photos_width_range check (width between 1 and 20000),
  height integer
    constraint photos_height_range check (height between 1 and 20000),
  -- Focal point for cropping, as fractions of the width and height (P1-08).
  focal_x numeric(4, 3) not null default 0.5
    constraint photos_focal_x_range check (focal_x between 0 and 1),
  focal_y numeric(4, 3) not null default 0.5
    constraint photos_focal_y_range check (focal_y between 0 and 1),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint photos_id_company_id_key unique (id, company_id)
);

create index photos_company_id_idx on public.photos (company_id);

create trigger photos_set_updated_at
  before update on public.photos
  for each row execute function private.set_updated_at();

create trigger photos_stamp_deleted_at
  before update of deleted_at on public.photos
  for each row execute function private.stamp_deleted_at();

alter table public.photos enable row level security;

revoke all on public.photos from anon, authenticated, service_role;
grant select, delete on public.photos to authenticated;
grant insert (company_id, storage_path, sha256, alt, width, height, focal_x, focal_y)
  on public.photos to authenticated;
-- The key and the measured facts of the file are fixed once the row exists.
grant update (alt, focal_x, focal_y, deleted_at) on public.photos to authenticated;
grant select on public.photos to service_role;

create policy photos_select on public.photos
  for select to authenticated
  using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy photos_insert on public.photos
  for insert to authenticated
  with check ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy photos_update on public.photos
  for update to authenticated
  using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()))
  with check ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

create policy photos_delete on public.photos
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- Services: the full Phase 1 row -----------------------------------------------------------------

alter table public.services
  drop constraint services_name_localized,
  add constraint services_name_localized check (private.is_localized_text(name, 200, false)),
  add column category_id uuid,
  add column short_desc jsonb
    constraint services_short_desc_localized
    check (short_desc is null or private.is_localized_text(short_desc, 300, false)),
  -- Plain text with paragraphs in Phase 1 (P1-08).
  add column body jsonb
    constraint services_body_localized check (body is null or private.is_localized_text(body, 5000, true)),
  add column photo_id uuid,
  add column price_label jsonb
    constraint services_price_label_localized
    check (price_label is null or private.is_localized_text(price_label, 100, false)),
  add column featured boolean not null default false,
  -- Hidden services stay in the portal but are left out of the website.
  add column visible boolean not null default true,
  -- A removed category or photo clears the reference, not the company.
  add constraint services_category_fkey foreign key (category_id, company_id)
    references public.service_categories (id, company_id) on delete set null (category_id),
  add constraint services_photo_fkey foreign key (photo_id, company_id)
    references public.photos (id, company_id) on delete set null (photo_id);

create index services_category_id_company_id_idx on public.services (category_id, company_id);
create index services_photo_id_company_id_idx on public.services (photo_id, company_id);

-- The P0-02 grants (insert company_id, name, sort; update name, sort, deleted_at) stay.
grant insert (category_id, short_desc, body, photo_id, price_label, featured, visible)
  on public.services to authenticated;
grant update (category_id, short_desc, body, photo_id, price_label, featured, visible)
  on public.services to authenticated;

-- Reorder -----------------------------------------------------------------------------------------
-- One statement for the whole list, so the activity log records one "reorder" (not one edit per
-- row) and the site's catalog version moves once. security invoker: RLS decides which rows the
-- caller may change, and an id the caller can't update fails the whole call.

create function public.reorder_services(p_company_id uuid, p_ids uuid[])
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_company_id is null then
    raise exception using errcode = '22023', message = 'reorder_services: invalid company_id';
  end if;
  -- One check per statement: SQL doesn't promise to stop at the first true `or`, and
  -- array_position fails on a multi-dimensional array.
  if coalesce(array_ndims(p_ids), 0) <> 1 or cardinality(p_ids) > 500 then
    raise exception using errcode = '22023', message = 'reorder_services: invalid ids';
  end if;
  if array_position(p_ids, null) is not null
    or (select count(distinct t.id) from unnest(p_ids) as t (id)) <> cardinality(p_ids)
  then
    raise exception using errcode = '22023', message = 'reorder_services: invalid ids';
  end if;

  update public.services s
  set sort = o.position::integer
  from unnest(p_ids) with ordinality as o (id, position)
  where s.id = o.id and s.company_id = p_company_id;
  get diagnostics v_count = row_count;

  if v_count <> cardinality(p_ids) then
    raise exception using errcode = '22023', message = 'reorder_services: unknown id';
  end if;
  return v_count;
end;
$$;

create function public.reorder_service_categories(p_company_id uuid, p_ids uuid[])
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_company_id is null then
    raise exception using errcode = '22023', message = 'reorder_service_categories: invalid company_id';
  end if;
  -- One check per statement: SQL doesn't promise to stop at the first true `or`, and
  -- array_position fails on a multi-dimensional array.
  if coalesce(array_ndims(p_ids), 0) <> 1 or cardinality(p_ids) > 500 then
    raise exception using errcode = '22023', message = 'reorder_service_categories: invalid ids';
  end if;
  if array_position(p_ids, null) is not null
    or (select count(distinct t.id) from unnest(p_ids) as t (id)) <> cardinality(p_ids)
  then
    raise exception using errcode = '22023', message = 'reorder_service_categories: invalid ids';
  end if;

  update public.service_categories c
  set sort = o.position::integer
  from unnest(p_ids) with ordinality as o (id, position)
  where c.id = o.id and c.company_id = p_company_id;
  get diagnostics v_count = row_count;

  if v_count <> cardinality(p_ids) then
    raise exception using errcode = '22023', message = 'reorder_service_categories: unknown id';
  end if;
  return v_count;
end;
$$;

revoke execute on function public.reorder_services(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.reorder_service_categories(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_services(uuid, uuid[]) to authenticated;
grant execute on function public.reorder_service_categories(uuid, uuid[]) to authenticated;

-- Purge: removed more than 30 days ago (api Worker cron, daily; plan §20.5) -----------------------
-- Returns the counts and the photo keys whose objects the Worker must delete through the Storage
-- API. The window is fixed here, never chosen by the caller.

create function public.purge_deleted_catalog_items()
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

  with removed as (
    delete from public.photos p where p.deleted_at < v_cutoff returning p.storage_path
  )
  select coalesce(array_agg(r.storage_path order by r.storage_path), '{}') into v_photo_paths
  from removed r;

  return jsonb_build_object(
    'services', v_services,
    'serviceCategories', v_categories,
    'photos', cardinality(v_photo_paths),
    'photoPaths', to_jsonb(v_photo_paths)
  );
end;
$$;

revoke execute on function public.purge_deleted_catalog_items() from public, anon, authenticated;
grant execute on function public.purge_deleted_catalog_items() to service_role;

-- Catalog builds leave hidden services out --------------------------------------------------------
-- Same signature and result shape as P0-05 (the catalog-update tooling validates it strictly); only
-- the filter is new. The full catalog file (categories, descriptions, photos) is P1-11's.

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
      where sv.company_id = s.company_id and sv.deleted_at is null and sv.visible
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

-- Storage: agency staff (aal2) may now write photos too (P1-08 manages any company's catalog) ----
-- Same key rules as members. Every policy still filters the bucket and compares the company folder
-- as text (never cast to uuid; P0-02 research section 6).

drop policy photos_insert on storage.objects;
drop policy photos_update on storage.objects;
drop policy photos_delete on storage.objects;

create policy photos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and private.is_valid_photo_path(name)
    and (
      (select private.is_agency_staff())
      or (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
    )
  );

create policy photos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'photos'
    and (
      (select private.is_agency_staff())
      or (
        (storage.foldername(name))[1] = 'companies'
        and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
      )
    )
  )
  with check (
    bucket_id = 'photos'
    and private.is_valid_photo_path(name)
    and (
      (select private.is_agency_staff())
      or (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
    )
  );

create policy photos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'photos'
    and (
      (select private.is_agency_staff())
      or (
        (storage.foldername(name))[1] = 'companies'
        and (storage.foldername(name))[2] in (select t.id::text from private.member_company_ids() as t (id))
      )
    )
  );
