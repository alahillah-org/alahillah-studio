-- P0-02 · Services: the first owner-editable catalog table (minimal slice of plan §20.2).

create table public.services (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete restrict,
  -- Localized text: an object with only "en"/"ar" string values, at least one of them.
  -- A missing Arabic name hides the item on the Arabic site (plan §16).
  name jsonb not null
    constraint services_name_localized check (
      jsonb_typeof(name) = 'object'
      and name - array['en', 'ar'] = '{}'::jsonb
      and (name ? 'en' or name ? 'ar')
      and jsonb_typeof(coalesce(name -> 'en', '""'::jsonb)) = 'string'
      and jsonb_typeof(coalesce(name -> 'ar', '""'::jsonb)) = 'string'
    ),
  sort integer not null default 0,
  -- Owners remove items by setting deleted_at; a purge job deletes them after 30 days.
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index services_company_id_idx on public.services (company_id);

create trigger services_set_updated_at
  before update on public.services
  for each row execute function private.set_updated_at();

alter table public.services enable row level security;

-- Writable columns are listed explicitly: nobody can move a row to another company
-- (company_id is not updatable) or forge timestamps.
revoke all on public.services from anon, authenticated, service_role;
grant select, delete on public.services to authenticated;
grant insert (company_id, name, sort) on public.services to authenticated;
grant update (name, sort, deleted_at) on public.services to authenticated;
grant select, insert, update, delete on public.services to service_role;

create policy services_select on public.services
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

create policy services_insert on public.services
  for insert to authenticated
  with check (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

create policy services_update on public.services
  for update to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  )
  with check (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

-- Hard delete is for agency staff only (support, purge). Owners soft-delete with deleted_at.
create policy services_delete on public.services
  for delete to authenticated
  using ((select private.is_agency_staff()));
