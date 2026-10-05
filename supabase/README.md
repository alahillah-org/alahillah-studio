# Supabase

- `config.toml`: the local stack (`supabase init`, CLI pinned in the pnpm catalog). TOTP MFA is on and sign-up is off; `private` is not an exposed schema.
- `migrations/`: SQL migrations, **append-only**. Create with `pnpm exec supabase migration new <name>`; never edit an existing file. Every table ships with RLS, explicit grants and pgTAP tests. Conventions: `docs/research/2026-09-30-P0-02-supabase-security.md` section 9.
- `seed.sql`: local test data (companies A and B, their owners, a company-staff member, one agency staff user, categories and EN/AR services, a site per company, three test requests). Applied by `db reset` on the local stack only.
- `tests/database/`: pgTAP tests, one file per table plus catalog, helper, `submit_request` and storage checks, and (P0-05) sites, the catalog-change trigger and the catalog-update functions. P1-04 adds service categories, photos, the activity log, `set_request_status`, soft delete and the purge, reorder, the text rules, the private tables, the catalog snapshot (15–23) and company staff on every operation (24). `_helpers.psql` is included by every file (`tests.act_as(user, aal)`). The tests expect the untouched seed: run `pnpm db:reset` first after any manual change to the local data.
- `tests/concurrency/`: pgbench scripts for `pnpm db:test:concurrency`.
- `tests/e2e/`: HTTP tests with real tokens (TOTP, Storage limits, RPC grants) for `pnpm db:test:e2e`.
- The hosted **dev** project gets migrations only from the `migrate` workflow (after `db-tests` passes on `main`) and the P0-05 test data only from the `spike-dev-db` workflow (`scripts/db/p0-05-seed-dev.mjs`), never from a laptop.

## Local commands (Docker required)

| Command                    | What it does                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm db:start`            | Start the local stack. Add `-x studio,…` to `supabase start` to skip services                                  |
| `pnpm db:reset`            | Recreate the local database from the migrations and `seed.sql`                                                 |
| `pnpm db:test`             | pgTAP tests (`supabase test db`)                                                                               |
| `pnpm db:test:concurrency` | 50 concurrent `submit_request` calls through pgbench: numbers must be exactly 1..50                            |
| `pnpm db:test:e2e`         | End-to-end checks over HTTP against the running stack (creates and deletes its data)                           |
| `pnpm db:test:data`        | `@alahillah/data` repositories as real owners (creates and deletes its data)                                   |
| `pnpm db:test:api`         | The api Worker's forms and cron against the database, and its bundle in workerd (creates and deletes its data) |
| `pnpm db:types`            | Regenerate `packages/data/src/database.types.ts` (never edit it by hand)                                       |
| `pnpm db:lint`             | plpgsql_check, failing on errors                                                                               |
| `pnpm db:advisors`         | Supabase security advisors, failing on warnings                                                                |
| `pnpm db:stop`             | Stop the local stack                                                                                           |

CI runs the same commands on a slim stack (studio, imgproxy, realtime, edge runtime, logs, pooler and postgres-meta excluded) in the `db-tests` workflow whenever `supabase/` or `scripts/db/` change, and on every push to `main` (see [docs/testing.md](../docs/testing.md)).

These run only against the local stack. Remote projects receive migrations only through the `migrate` GitHub workflow ([docs/runbooks/database.md](../docs/runbooks/database.md)). See `.claude/rules/database.md`.
