-- M1-01 latency spike probe. NOT A MIGRATION: never put this in supabase/migrations/, and never
-- run it in market-dev or any studio project. Run it once, by hand, in the SQL editor of each
-- throwaway spike project (Frankfurt and Mumbai), then delete those projects after the spike
-- (apps/market/latency/README.md). It holds one row of fixed text and no personal data.

-- Refuse to run in a real project: a throwaway spike project has no tables in public and no
-- migration history. Nothing below runs if this raises.
do $$
begin
  if exists (
    select 1 from pg_catalog.pg_tables where schemaname = 'public'
  ) then
    raise exception 'latency-spike.sql: public already has tables. Run this only in an empty throwaway spike project.';
  end if;
  -- The local dry run (apps/market/latency/README.md) opts in with `set latency_spike.local = on`;
  -- its database has the marketplace migrations but still no tables.
  if pg_catalog.to_regclass('supabase_migrations.schema_migrations') is not null
    and coalesce(pg_catalog.current_setting('latency_spike.local', true), '') <> 'on'
    and exists (select 1 from supabase_migrations.schema_migrations) then
    raise exception 'latency-spike.sql: this project has migrations. Run this only in an empty throwaway spike project.';
  end if;
end;
$$;

create table public.latency_probe (
  id integer primary key,
  label text not null
);

alter table public.latency_probe enable row level security;

-- The page reads this row with the publishable key (anon), like a public directory read.
grant select on public.latency_probe to anon;
create policy "anyone reads the probe row"
  on public.latency_probe
  for select
  to anon
  using (true);

insert into public.latency_probe (id, label) values (1, 'latency probe');

-- The RPC probe: a round trip through PostgREST into a function and back.
create function public.latency_ping()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select pg_catalog.now();
$$;

revoke execute on function public.latency_ping() from public;
grant execute on function public.latency_ping() to anon;

-- The Realtime probe subscribes to changes on this table, like an order-status screen.
alter publication supabase_realtime add table public.latency_probe;
