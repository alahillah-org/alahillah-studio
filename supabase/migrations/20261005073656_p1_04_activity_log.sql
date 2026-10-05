-- P1-04 · Activity log (plan §16, §20.3) and catalog-change tracking for every catalog table.
--
-- Every catalog change writes activity_log rows (who, what, when) and marks only the changed
-- companies' sites pending (plan §18.4), in the writer's own transaction. Both happen in one
-- statement-level trigger per table and event, with transition tables:
--   * a reorder (one statement changing only `sort` on several rows) is one "reorder" entry, not
--     one entry per row, and moves the site's catalog version once;
--   * a statement that changes nothing (no rows, or the same values) writes nothing.
-- This replaces the P0-05 row-level trigger on services (same pending rules).

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  -- The signed-in user; null for the secret key (CI, the api Worker's purge).
  actor_id uuid references auth.users (id) on delete set null,
  -- member: an owner or company staff; agency: Al Ahillah staff (aal2); system: no user.
  actor_kind text not null
    constraint activity_log_actor_kind_valid check (actor_kind in ('member', 'agency', 'system')),
  action text not null
    constraint activity_log_action_valid
    check (action in ('create', 'update', 'remove', 'restore', 'delete', 'reorder')),
  entity_type text not null
    constraint activity_log_entity_type_valid check (entity_type in ('service', 'service_category', 'photo')),
  -- The changed row; null for a reorder, which lists its rows in data.ids.
  entity_id uuid,
  -- No personal data: the item's name, the changed column names, or the reordered ids.
  data jsonb not null default '{}'::jsonb
    constraint activity_log_data_object check (jsonb_typeof(data) = 'object'),
  at timestamptz not null default now(),
  constraint activity_log_entity_id_present check ((action = 'reorder') = (entity_id is null))
);

create index activity_log_company_id_at_idx on public.activity_log (company_id, at desc);
create index activity_log_actor_id_idx on public.activity_log (actor_id);

-- Append-only: members and agency staff read their companies' entries; nobody writes one except
-- the trigger below (security definer); the secret key reads.
alter table public.activity_log enable row level security;

revoke all on public.activity_log from anon, authenticated, service_role;
grant select on public.activity_log to authenticated;
grant select on public.activity_log to service_role;

create policy activity_log_select on public.activity_log
  for select to authenticated
  using ((select private.is_agency_staff()) or company_id in (select private.member_company_ids()));

-- The trigger ---------------------------------------------------------------------------------------
-- Every trigger names its transition tables old_rows / new_rows. PL/pgSQL plans each query when it
-- first runs, so the branches for other events never touch a table their trigger doesn't have.

create function private.track_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := case tg_table_name
    when 'services' then 'service'
    when 'service_categories' then 'service_category'
    when 'photos' then 'photo'
  end;
  v_actor uuid := (select auth.uid());
  v_kind text;
  v_companies uuid[];
begin
  if v_entity is null then
    raise exception 'track_catalog_change: unexpected table %', tg_table_name;
  end if;
  v_kind := case
    when v_actor is null then 'system'
    when private.is_agency_staff() then 'agency'
    else 'member'
  end;

  if tg_op = 'INSERT' then
    insert into public.activity_log (company_id, actor_id, actor_kind, action, entity_type, entity_id, data)
    select n.company_id, v_actor, v_kind, 'create', v_entity, n.id,
      jsonb_strip_nulls(jsonb_build_object('name', to_jsonb(n) -> 'name'))
    from new_rows n;
    select array_agg(distinct n.company_id) into v_companies from new_rows n;

  elsif tg_op = 'DELETE' then
    insert into public.activity_log (company_id, actor_id, actor_kind, action, entity_type, entity_id, data)
    select o.company_id, v_actor, v_kind, 'delete', v_entity, o.id,
      jsonb_strip_nulls(jsonb_build_object('name', to_jsonb(o) -> 'name'))
    from old_rows o;
    select array_agg(distinct o.company_id) into v_companies from old_rows o;

  else
    -- Rows that really changed (updated_at alone doesn't count), with their changed columns. A
    -- reorder is several rows of one company where only sort changed: one entry for all of them.
    with changes as (
      select n.company_id, o.company_id as old_company_id, n.id,
        (to_jsonb(n) ->> 'sort')::integer as sort,
        (
          select array_agg(e.key order by e.key)
          from jsonb_each(to_jsonb(n) - 'updated_at') as e
          where e.value is distinct from (to_jsonb(o) -> e.key)
        ) as fields,
        case
          when o.deleted_at is null and n.deleted_at is not null then 'remove'
          when o.deleted_at is not null and n.deleted_at is null then 'restore'
          else 'update'
        end as action,
        to_jsonb(n) -> 'name' as name
      from old_rows o
      join new_rows n on n.id = o.id
      where (to_jsonb(o) - 'updated_at') is distinct from (to_jsonb(n) - 'updated_at')
    ),
    reorders as (
      select c.company_id
      from changes c
      group by c.company_id
      having count(*) > 1 and bool_and(c.fields = array['sort'] and c.company_id = c.old_company_id)
    ),
    logged as (
      insert into public.activity_log (company_id, actor_id, actor_kind, action, entity_type, entity_id, data)
      select c.company_id, v_actor, v_kind, 'reorder', v_entity, null::uuid,
        jsonb_build_object('ids', jsonb_agg(c.id order by c.sort, c.id))
      from changes c
      where c.company_id in (select r.company_id from reorders r)
      group by c.company_id
      union all
      select c.company_id, v_actor, v_kind, c.action, v_entity, c.id,
        jsonb_strip_nulls(jsonb_build_object('name', c.name, 'fields', to_jsonb(c.fields)))
      from changes c
      where c.company_id not in (select r.company_id from reorders r)
      returning 1
    )
    -- A move between companies (secret key only) changes both catalogs.
    select array_agg(distinct x.company_id) into v_companies
    from (
      select c.company_id from changes c
      union
      select c.old_company_id from changes c
    ) as x;
  end if;

  if v_companies is not null then
    update public.sites s
    set catalog_version = s.catalog_version + 1,
        last_change_at = now(),
        changes_pending_since = coalesce(s.changes_pending_since, now())
    where s.company_id = any (v_companies);
  end if;
  return null;
end;
$$;

revoke execute on function private.track_catalog_change() from public;

drop trigger services_mark_catalog_changed on public.services;
drop trigger services_mark_catalog_changed_on_update on public.services;
drop function private.mark_catalog_changed();

create trigger services_track_insert
  after insert on public.services
  referencing new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger services_track_update
  after update on public.services
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger services_track_delete
  after delete on public.services
  referencing old table as old_rows
  for each statement execute function private.track_catalog_change();

create trigger service_categories_track_insert
  after insert on public.service_categories
  referencing new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger service_categories_track_update
  after update on public.service_categories
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger service_categories_track_delete
  after delete on public.service_categories
  referencing old table as old_rows
  for each statement execute function private.track_catalog_change();

create trigger photos_track_insert
  after insert on public.photos
  referencing new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger photos_track_update
  after update on public.photos
  referencing old table as old_rows new table as new_rows
  for each statement execute function private.track_catalog_change();
create trigger photos_track_delete
  after delete on public.photos
  referencing old table as old_rows
  for each statement execute function private.track_catalog_change();
