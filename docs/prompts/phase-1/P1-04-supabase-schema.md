# P1-04 · Supabase schema (Phase 1) and data package

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P0-06, P1-01                     |
| Suggested model | Opus                             |
| Size            | L                                |
| Plan references | §10, §16, §17, §18.4, §20, §23   |
| ADRs            | ADR-0002, ADR-0006               |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

The complete Phase 1 database, with row-level security proven by tests, safe database functions for every multi-step write, a migration workflow, and a typed data package the apps use.

## Context

Build on the conventions from P0-02 (see its research note and the P0-06 decisions). Phase 1 covers companies, access, services and categories, photos, sites and releases, enquiries and quote requests, activity log and notification outbox. Products, bookings and orders come later in their own migrations.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Keep and extend** the P0-02 and P0-05 migrations (append-only; already applied to the dev project). Follow the conventions in the P0-02 note §9.
- Fold in `sites` and `private.site_releases`; column-level select on `sites` for owners; length caps on catalog text; `activity_log` rows for catalog edits (P0-05 follow-ups).
- The P0-02 follow-ups for P1-04 (status-change events, `service_role` limits, localized text checks, soft delete, `submit_request` input rules, staff without memberships, test request numbering, indexes, photo extensions).
- Production migrations wait for the launch gate (ADR-0011); apply to dev only until then (P0-00).

## Research first

- [ ] Re-read the P0-02 research note and P0-06 findings. Confirm the conventions still hold for the installed CLI version.
- [ ] Supabase: GitHub Actions deployment of migrations (`supabase db push` with a project ref and DB password from environment secrets, or the official action). Use protected environments for prod.
- [ ] `@supabase/supabase-js` (add to the catalog):
  - client creation for the browser (publishable key + session);
  - client creation for the server (secret key);
  - typed client with generated types;
  - auth helpers for Next.js if the studio needs them (`@supabase/ssr`, check whether it's needed for localhost use).
- [ ] Postgres triggers for `activity_log` and `changes_pending_since`, and their performance.

## Requirements

### Must

- New migrations (never edit merged ones) for the plan §20.2 Phase 1 tables:
  - `companies`, `memberships`, `staff_profiles`;
  - `service_categories`, `services`, `photos`;
  - `sites`, `site_releases`;
  - `requests` (types: `enquiry`, `quote`), `request_counters`, `request_events`;
  - `activity_log`, `notification_outbox`.
    Operational tables go in `private` if the portal doesn't read them directly.
- RLS on every table per `.claude/rules/database.md`, and storage policies for `photos`.
- Functions:
  - `submit_request` (service role only): enquiry and quote, validation, numbering, event, outbox, test mode flag;
  - `set_request_status(request_id, to_status, note)`: validates transitions from the module registry definitions, mirrored in SQL or a table; members only;
  - a soft-delete helper;
  - triggers: `activity_log` on catalog changes, `sites.changes_pending_since` on catalog changes;
  - `purge_deleted_catalog_items()` (> 30 days) for the cron job.
- Seed (local only): 2 companies with owners, 1 staff user, sample services in EN/AR.
- Workflow `.github/workflows/migrate.yml`:
  - on merge to `main`: apply to **dev**;
  - manual, with the `production` environment approval: apply to **prod**.
- `packages/data`:
  - generated types;
  - `createBrowserClient()` (publishable key) and a **separate entry** `@alahillah/data/server` with `createServerClient()` (secret key) that throws if imported in a browser bundle;
  - typed repository functions for services, categories and requests (list, create, update, soft-delete, reorder, set status);
  - Zod validation mirroring the DB constraints.

### Must not

- No `using (true)`, no RLS disabled, no secret key in browser code paths.
- Don't edit P0-02 migrations. Add new ones.

## Deliverables

- `supabase/migrations/*`, `supabase/tests/*`, `supabase/seed.sql`, `.github/workflows/migrate.yml`, `packages/data/**`, research note.

## Acceptance criteria

1. The pgTAP matrix passes for every table and operation: anon, owner A vs B, company staff, agency staff without and with `aal2`.
2. The `submit_request` concurrency test gives gap-free numbers. Invalid input is rejected with specific errors. Test mode requests are flagged and never queue real recipients.
3. `set_request_status` rejects invalid transitions and writes `request_events`.
4. Catalog changes write `activity_log` rows and set `changes_pending_since` **only** for the affected company's site.
5. The `migrate` workflow applies to dev on merge. Prod requires approval. Documented in `docs/runbooks/database.md`.
6. The data package's server entry can't be bundled into the portal or studio client (a test with the bundler, or a lint rule). `pnpm verify` passes.
7. security-reviewer verdict: "Safe to merge".

## Tests to write

- pgTAP (matrix, functions, triggers, storage). Unit tests for the repository functions against the local stack.

## Out of scope

- Products, bookings, orders (Phase 2/3). Portal UI.

## Stop and ask if

- A requirement needs the secret key outside `apps/api` or CI.
