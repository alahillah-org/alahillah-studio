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

## Results (2026-10-01)

Done on branch `basith/p0-02`. P0-00 was still 🟨 (open human steps only); the user approved starting this local-only spike anyway. Evidence, conventions and findings: [research note](../../research/2026-09-30-P0-02-supabase-security.md) sections 9 and 10.

- `pnpm db:test`: 11 pgTAP files, 267 tests pass (AC 1, 3, 4).
- `pnpm db:test:concurrency`: 50 concurrent `submit_request` calls give exactly 1..50; with ~30% rolled back the committed numbers stay contiguous (AC 2; method: pgbench in the DB container).
- `pnpm db:test:e2e`: 15 HTTP tests with real tokens (TOTP aal2, Storage limits, RPC grants).
- security-reviewer: **Safe to merge** (no Critical/High/Medium). code-reviewer: no blockers; documentation fixes applied.
- Approved deviations: direct `requests` inserts, `request_events` update/delete, `staff_profiles` writes and the counter table are closed to aal2 staff too; photos are read-only for staff; the e2e tests were added.

## Follow-ups

Found during P0-02 and deliberately not done here (no spike migration needed; P0-06 decides whether these migrations are kept).

- **P1-04, schema:**
  - Status changes write their event in the database (an `after update of status` trigger or a `set_request_status` RPC) and enforce the §20.4 transitions; direct event inserts become note-only (research note convention 11).
  - `service_role` update on `requests` limited to the columns the purge/anonymise job needs, or a definer function (today it can rewrite `number` and `consent_at`).
  - Localized text: non-blank values and a maximum length (about 200 characters for names) on every localized column (today `{"en": "", "ar": ""}` and a 5,000,000-character name are accepted).
  - Soft delete: `deleted_at` set by the server (trigger or RPC), so owners can't backdate it past the 30-day purge window; decide who may restore.
  - `submit_request`: reject control, bidi and zero-width characters in the name, phone, email and consent version (newlines allowed only in `message`), trim with `\s`, and mirror it in the Worker's Zod schema (P1-05). Prevents email header injection and display spoofing.
  - Agency staff must not hold company memberships (block them in `memberships_insert` or a trigger), or a staff password without 2FA reaches any company a staff user joined.
  - Request numbers for test submissions: a separate counter (`is_test` in the key) or a counter reset at go-live, so a company's first real request isn't #7. Decision needed.
  - Index `request_events (actor_id)` and `(request_id, company_id)` exactly (advisor INFO).
  - Restrict photo keys to `jpe?g|png|webp|avif` extensions.
  - Tests: a company-staff member and `service_role` on every operation; owner renames a photo inside their own folder.
- **P1-07, staff accounts:** limit how long a staff aal2 session lasts (`is_agency_staff()` requires a TOTP entry in `amr` from the last ~12 hours, and/or a hosted session timebox); insert the `staff_profiles` row only after a supervised TOTP verification (enrolment bootstrap risk).
- **P1-14, owner sign-in:** decide hosted auth settings: password length ≥ 12, `secure_password_change`, email code expiry about 600 s (6-digit codes), custom SMTP. Read Storage errors from the response body (Storage v1.77 returns HTTP 400 with the real status in it).
- ✅ **Done in P1-01** (`db-tests` workflow). **P1-01, CI:** run `supabase start` (slim), `pnpm db:test`, `db:test:concurrency`, `db:test:e2e`, `db:lint` and `db:advisors`.
- ✅ **Done in P1-01.** **Secrets scanner** (joins the P0-00 scanner follow-up): add a JWK private-key pattern (`"kty"` with `"d"`). `supabase/signing_keys.json` is now git-ignored.
- **Hosted projects:** keep the Storage S3 protocol off unless needed; consider dropping `graphql_public` from exposed schemas; the `migrate` workflow must never seed (`seed.sql` creates `auth.users` and a staff profile); migrations must run as `postgres` (`supabase_admin` still has open default privileges, which the catalog test would catch).

## Handoff

- Research note + README status. Decide explicitly (in P0-06) whether these migrations are kept.
