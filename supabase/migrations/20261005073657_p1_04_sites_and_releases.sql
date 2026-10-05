-- P1-04 · Sites and releases, folded into the full Phase 1 schema (plan §18.2, §20.2; P0-05
-- follow-ups). P0-05 created both tables as a minimal slice for the owner-change loop.
--
--   * sites gains what publish mirrors from site.json (mode, hostnames, modules); CI writes them
--     with the secret key. Agency staff (aal2) create and remove site rows from the studio
--     ("Use template" and its compensation, P1-07). Owners still write nothing.
--   * Owners read only the columns the portal needs: no design commit, no GitHub run id
--     (P0-05 security review L3). `select *` therefore fails for signed-in users; list columns.
--   * site_releases gains the publish facts (engine version, component manifest, approval note,
--     who published). It stays private: written only by functions, the publish RPC is P1-11's.

-- A list of distinct lower-case hostnames (at most 20), as the engine's `hostname` schema.
create function private.is_hostname_list(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'array'
    and jsonb_array_length(p_value) <= 20
    and not exists (
      select 1
      from jsonb_array_elements(p_value) as e (value)
      where jsonb_typeof(e.value) <> 'string'
        or length(e.value #>> '{}') > 253
        or (e.value #>> '{}') !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
    )
    and (select count(distinct e.value) from jsonb_array_elements(p_value) as e (value))
      = jsonb_array_length(p_value),
    false
  );
$$;

revoke execute on function private.is_hostname_list(jsonb) from public;
grant execute on function private.is_hostname_list(jsonb) to authenticated, service_role;

alter table public.sites
  -- demo until the first production publish; the router's KV entry carries the same value.
  add column mode text not null default 'demo'
    constraint sites_mode_valid check (mode in ('demo', 'production')),
  -- Production hostnames, mirrored from site.json domains.production at publish. The api Worker
  -- maps a form's Origin to its site with these (P1-05).
  add column hostnames jsonb not null default '[]'::jsonb
    constraint sites_hostnames_valid check (private.is_hostname_list(hostnames)),
  -- Module switches, mirrored from site.json at publish (plan §17): { "<module>": { "enabled": bool } }.
  add column modules jsonb not null default '{}'::jsonb
    constraint sites_modules_object
    check (jsonb_typeof(modules) = 'object' and length(modules::text) <= 2048),
  -- Lets requests reference (site_id, company_id).
  add constraint sites_id_company_id_key unique (id, company_id);

create index sites_hostnames_idx on public.sites using gin (hostnames jsonb_path_ops);

-- A hostname belongs to one site. Writes to hostnames are rare (publish), so they take one lock.
create function private.guard_site_hostnames()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Not a list: the check constraint refuses it after this trigger.
  if jsonb_typeof(new.hostnames) <> 'array' then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('public.sites.hostnames'));
  if exists (
    select 1
    from public.sites s
    where s.id <> new.id
      and s.hostnames ?| array(select jsonb_array_elements_text(new.hostnames))
  ) then
    raise exception using errcode = '23505', message = 'sites: hostname already used by another site';
  end if;
  return new;
end;
$$;

revoke execute on function private.guard_site_hostnames() from public;

create trigger sites_guard_hostnames
  before insert or update of hostnames on public.sites
  for each row
  when (new.hostnames <> '[]'::jsonb)
  execute function private.guard_site_hostnames();

-- Grants: column-level select for signed-in users; staff create and remove rows ------------------

revoke all on public.sites from authenticated;
grant select (
  id, company_id, slug, mode, hostnames, modules, live_release_id,
  changes_pending_since, last_change_at, catalog_version, live_catalog_version,
  build_catalog_version, last_build_status, last_build_status_at, created_at, updated_at
) on public.sites to authenticated;
grant insert (company_id, slug) on public.sites to authenticated;
grant delete on public.sites to authenticated;

create policy sites_insert on public.sites
  for insert to authenticated
  with check ((select private.is_agency_staff()));

-- A site with releases can't be deleted (foreign keys); this is for undoing a fresh "Use template".
create policy sites_delete on public.sites
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- Releases --------------------------------------------------------------------------------------------

alter table private.site_releases
  -- @alahillah/engine version the release was built with.
  add column engine_version text
    constraint site_releases_engine_version_format check (engine_version ~ '^[0-9A-Za-z.+-]{1,64}$'),
  -- The section@_v list the snapshot used (plan §18.2).
  add column component_manifest jsonb
    constraint site_releases_component_manifest_array
    check (jsonb_typeof(component_manifest) = 'array' and length(component_manifest::text) <= 65536),
  add column approval_note text
    constraint site_releases_approval_note_text
    check (approval_note is null or private.is_plain_text(approval_note, 1000, true)),
  -- The GitHub login that ran the workflow (publish records who ran it, plan §18.3).
  add column published_by text
    constraint site_releases_published_by_format
    check (published_by ~ '^[A-Za-z0-9](-?[A-Za-z0-9]){0,38}(\[bot\])?$');
