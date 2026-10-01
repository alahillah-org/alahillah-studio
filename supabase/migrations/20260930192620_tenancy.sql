-- P0-02 · Companies, memberships and agency staff, plus the helpers every policy uses.
--
-- Access model (plan §16, §20.3, §23):
--   * members (memberships.role owner | staff) reach their own companies only;
--   * agency staff (staff_profiles) reach every company, but only with a 2FA session (aal2);
--   * anon reaches nothing.

-- Keeps updated_at current. Trigger functions are not called through the API.
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.set_updated_at() from public;

-- Companies ---------------------------------------------------------------------------------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint companies_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 63),
  -- Localized text: an object with only "en"/"ar" string values, at least one of them.
  name jsonb not null
    constraint companies_name_localized check (
      jsonb_typeof(name) = 'object'
      and name - array['en', 'ar'] = '{}'::jsonb
      and (name ? 'en' or name ? 'ar')
      and jsonb_typeof(coalesce(name -> 'en', '""'::jsonb)) = 'string'
      and jsonb_typeof(coalesce(name -> 'ar', '""'::jsonb)) = 'string'
    ),
  status text not null default 'active'
    constraint companies_status_valid check (status in ('active', 'suspended')),
  default_locale text not null default 'en'
    constraint companies_default_locale_valid check (default_locale in ('en', 'ar')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger companies_set_updated_at
  before update on public.companies
  for each row execute function private.set_updated_at();

-- Memberships: which users belong to which company, and as what.
create table public.memberships (
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  role text not null
    constraint memberships_role_valid check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);

-- The primary key serves lookups by user (the policy helpers); this one serves the foreign key.
create index memberships_company_id_idx on public.memberships (company_id);

-- Agency staff (Al Ahillah team). Rows are written only by the secret key (CI or SQL), never
-- through the API, so no signed-in user can make themselves staff.
create table public.staff_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null
    constraint staff_profiles_role_valid check (role in ('admin', 'developer')),
  created_at timestamptz not null default now()
);

-- Policy helpers ----------------------------------------------------------------------------
-- security definer: they read memberships/staff_profiles as their owner (postgres, which
-- bypasses RLS), so policies on those tables can call them without recursion.
-- search_path = '': no caller can shadow a name inside them. Every name is schema-qualified.

-- Companies the signed-in user belongs to. Use it in policies as
--   company_id in (select private.member_company_ids())
-- so it runs once per statement (about 50x faster than a per-row call; see the research note).
create function private.member_company_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id
  from public.memberships m
  where m.user_id = (select auth.uid());
$$;

-- Single-company check, for function code and other one-row checks.
create function private.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.company_id = p_company_id
      and m.user_id = (select auth.uid())
  );
$$;

-- Agency staff with a 2FA session. aal2 alone is not enough (owners could enrol TOTP too), and a
-- staff_profiles row alone is not enough (password-only sessions are aal1).
create function private.is_agency_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    and exists (
      select 1
      from public.staff_profiles s
      where s.user_id = (select auth.uid())
    );
$$;

revoke execute on function private.member_company_ids() from public;
revoke execute on function private.is_company_member(uuid) from public;
revoke execute on function private.is_agency_staff() from public;

grant execute on function private.member_company_ids() to authenticated;
grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.is_agency_staff() to authenticated;

-- companies: members read their own; agency staff (aal2) manage all ------------------------

alter table public.companies enable row level security;

revoke all on public.companies from anon, authenticated, service_role;
grant select, delete on public.companies to authenticated;
grant insert (slug, name, status, default_locale) on public.companies to authenticated;
grant update (slug, name, status, default_locale) on public.companies to authenticated;
grant select, insert, update, delete on public.companies to service_role;

create policy companies_select on public.companies
  for select to authenticated
  using ((select private.is_agency_staff()) or id in (select private.member_company_ids()));

create policy companies_insert on public.companies
  for insert to authenticated
  with check ((select private.is_agency_staff()));

create policy companies_update on public.companies
  for update to authenticated
  using ((select private.is_agency_staff()))
  with check ((select private.is_agency_staff()));

create policy companies_delete on public.companies
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- memberships: members see who else is in their company; only agency staff change them -----

alter table public.memberships enable row level security;

revoke all on public.memberships from anon, authenticated, service_role;
grant select, delete on public.memberships to authenticated;
grant insert (user_id, company_id, role) on public.memberships to authenticated;
grant update (role) on public.memberships to authenticated;
grant select, insert, update, delete on public.memberships to service_role;

create policy memberships_select on public.memberships
  for select to authenticated
  using (
    (select private.is_agency_staff())
    or company_id in (select private.member_company_ids())
  );

create policy memberships_insert on public.memberships
  for insert to authenticated
  with check ((select private.is_agency_staff()));

create policy memberships_update on public.memberships
  for update to authenticated
  using ((select private.is_agency_staff()))
  with check ((select private.is_agency_staff()));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using ((select private.is_agency_staff()));

-- staff_profiles: read your own row (the studio checks it); agency staff read all.
-- No insert/update/delete grant to authenticated at all: staff are added with the secret key.

alter table public.staff_profiles enable row level security;

revoke all on public.staff_profiles from anon, authenticated, service_role;
grant select on public.staff_profiles to authenticated;
grant select, insert, update, delete on public.staff_profiles to service_role;

create policy staff_profiles_select on public.staff_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_agency_staff()));
