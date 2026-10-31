# Marketplace database (`supabase-market/`)

The marketplace's own Supabase project (ADR-0021, ADR-0022), separate from the studio's [`supabase/`](../supabase/README.md). It never uses the studio's projects or keys.

- `supabase/config.toml`: the local stack. `project_id = "alahillah-market"` and ports 553xx (the studio uses 543xx), so both stacks run side by side. Sign-up is off until M1-03 configures phone sign-in (ADR-0024).
- `supabase/migrations/`: SQL migrations, **append-only** (CLAUDE.md rule 6). Create one with `pnpm exec supabase migration new <name> --workdir supabase-market`; never edit an existing file. Every table ships with RLS, explicit grants and pgTAP tests (`.claude/rules/database.md`).
- `supabase/seed.sql`: local test data, applied by `pnpm market:db:reset` only. Empty until M1-04.
- `supabase/tests/database/`: pgTAP tests. `_helpers.psql` is included by every file that needs the helpers. `00-guards` is catalog-wide and lists no table by name: every table in `public` must have RLS and grant nothing to anon, every function must revoke execute from anon (or be an allowlisted public RPC) and set `search_path = ''`, and the default privileges grant nothing to the API roles. `01-extensions` checks PostGIS, pg_trgm and pg_cron.
- `latency-spike.sql`: **not a migration.** The probe for the M1-01 latency spike, run by hand in two throwaway projects only ([apps/market/latency/README.md](../apps/market/latency/README.md)).

The CLI looks for a `supabase/` folder inside the directory `--workdir` names, which is why the files sit one level down (docs/research/2026-10-31-M1-01-foundation.md section 3).

## Local commands (Docker required)

Every script passes `--workdir supabase-market`. A bare `supabase …` command acts on the studio's stack.

| Command                   | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm market:db:start`    | Start the marketplace stack. Add `-x studio,…` to skip services, as CI does                  |
| `pnpm market:db:status`   | URLs and keys of the local stack (the publishable key for `apps/market` and `apps/partners`) |
| `pnpm market:db:reset`    | Recreate the local database from the migrations and `seed.sql`                               |
| `pnpm market:db:test`     | pgTAP tests                                                                                  |
| `pnpm market:db:advisors` | Supabase security advisors, failing on warnings                                              |
| `pnpm market:db:stop`     | Stop the marketplace stack                                                                   |

CI runs pgTAP and the advisors on a slim stack in the `market-db-tests` workflow whenever `supabase-market/` changes, and on every push to `main`.

## Hosted projects

| Project       | Region                     | Status                                                                                                    |
| ------------- | -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `market-dev`  | Frankfurt (`eu-central-1`) | To create (below). Synthetic or imported business data only, never real consumer personal data (ADR-0022) |
| `market-prod` | Open                       | Decided by the production-region ADR before the first real customer signs up (ADR-0022, M1-12)            |

Creating `market-dev` (by hand, in the Supabase dashboard):

1. New project in the Al Ahillah organization: name `market-dev`, region **Frankfurt (eu-central-1)**, a generated database password stored in the team's password manager (never in the repo).
2. Copy the project URL and the **publishable** key into the apps' local env files (see each app's README). The secret key is not needed by anything in M1-01; when the `api` Worker needs it, it goes into the Worker's secrets and CI secrets only (CLAUDE.md rule 5).
3. Migrations reach hosted projects only through a workflow, never from a laptop, as for the studio. The marketplace's migrate workflow is a follow-up (it needs the project ref and a deploy token as CI secrets).
