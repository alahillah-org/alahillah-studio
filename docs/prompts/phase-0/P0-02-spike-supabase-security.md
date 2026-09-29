# P0-02 · Spike: Supabase security foundation

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 0                                |
| Depends on      | P0-00                            |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §10, §16, §20, §23               |
| ADRs            | ADR-0002, ADR-0006               |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Prove the multi-company security model works end to end in a local Supabase stack:

- every table protected by RLS;
- owners limited to their own company;
- staff with 2FA able to access all companies;
- a gap-free, atomic form submission function;
- per-company photo storage.

Everything is proven by automated tests.

## Context

Tenant isolation is the most important security property of the platform (§23). This spike establishes the patterns that P1-04 builds on. Work on the branch `spike/p0-02-supabase-security`. Migrations are append-only once merged, so **only merge this branch if the findings are accepted**. Otherwise P1-04 starts fresh.

Prerequisite: Docker (Docker Desktop or OrbStack) for the local Supabase stack. If it's missing, stop and ask the user to install it.

## Research first

- [ ] Supabase CLI (add `supabase` to the catalog, exact version): `supabase init`, `start`, `migration new`, `db reset` (local), `test db` (pgTAP), `gen types typescript --local`. Check the installed version's docs.
- [ ] RLS docs:
  - policies per operation;
  - `auth.uid()`, `auth.jwt()`;
  - performance advice (wrap `auth.uid()` in `select`, index the policy columns);
  - `security definer` helper functions for membership checks, with `set search_path = ''`.
- [ ] MFA: `aal` claim, enforcing `aal2` in RLS for staff, TOTP enrollment flow.
- [ ] Email OTP (6-digit code) sign-in: local Mailpit/Inbucket for testing, and templates.
- [ ] Storage access control: bucket policies using `storage.foldername(name)`, and upload size and MIME limits per bucket.
- [ ] New API keys (publishable / secret), and how PostgREST roles map (`anon`, `authenticated`, `service_role`).
- [ ] Data API exposed schemas. Put operational tables in a non-exposed `private` schema.
- [ ] Gap-free counters: `update … returning` in the same transaction. Check concurrency behavior.

## Requirements

### Must

- Supabase initialized in `supabase/` (`config.toml` committed).
- Migrations for a minimal slice:
  - `companies`, `memberships` (`owner`/`staff`), `staff_profiles`;
  - `services` (`company_id`, `name jsonb {en, ar}`, `deleted_at`);
  - `requests`, `private.request_counters`, `request_events`.
- Helper functions (security definer, fixed `search_path`): `is_company_member(company_id)` and `is_agency_staff()`, where the latter requires the `aal2` claim.
- RLS policies for **every** operation on every table:
  - owners and company staff: their company only;
  - agency staff: all companies only with `aal2`;
  - anon: nothing.
- `public.submit_request(...)`:
  - security definer, callable only by `service_role` (the api Worker);
  - validates input;
  - assigns the next per-company number from the counter row;
  - inserts the request and its first event;
  - one transaction.
- A storage bucket `photos`, private, with policies: company members read and write only `companies/<their company_id>/…`; staff (`aal2`) read all. Size and MIME limits.
- Generate `packages/data/src/database.types.ts` via the CLI.
- Seed data for tests: 2 companies, 2 owners, 1 staff user (with and without an `aal2` session simulated via JWT claims in tests).

### Must not

- No `using (true)` on tenant tables. No policies that depend on client-provided company IDs without a membership check.
- Never connect to or change remote projects in this spike. Local stack only.

## Deliverables

- `supabase/config.toml`, `supabase/migrations/*`, `supabase/tests/*.sql`, `supabase/seed.sql`
- `packages/data/src/database.types.ts` (generated)
- `docs/research/YYYY-MM-DD-P0-02-supabase-security.md`: patterns, pitfalls, performance notes, final policy conventions for P1-04

## Acceptance criteria

1. `pnpm exec supabase test db` passes with tests proving, for `select`/`insert`/`update`/`delete` on each table:
   - anon is denied;
   - owner A cannot see or change company B;
   - staff without `aal2` are denied cross-company access;
   - staff with `aal2` are allowed.
2. `submit_request` called 50 times concurrently for one company produces numbers 1..50 with no gaps or duplicates (test via a script or pgTAP with parallel sessions; document the method).
3. `submit_request` is not executable by `anon` or `authenticated` (test).
4. Storage policy tests: owner A cannot upload to or read `companies/<B>/`.
5. The security-reviewer verdict is "Safe to merge", or its findings are documented as follow-ups for P1-04.
6. The research note defines the conventions P1-04 must follow.

## Tests to write

- pgTAP for every policy and function, as listed above.

## Out of scope

- Full Phase 1 schema, portal UI, the api Worker.

## Stop and ask if

- MFA/`aal2` can't be enforced in RLS as expected.
- Docker isn't available.

## Handoff

- Research note + README status. Decide explicitly (in P0-06) whether these migrations are kept.
