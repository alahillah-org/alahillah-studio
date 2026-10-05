# P1-05 · API Worker: forms and translate

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P1-04                            |
| Suggested model | Opus                             |
| Size            | L                                |
| Plan references | §6, §20.1, §20.5, §21, §23       |
| ADRs            | ADR-0002, ADR-0006               |
| Reviewers       | security-reviewer, code-reviewer |

> **Scope change (2026-10-05, Muhammad Basith):** the translate endpoint (`POST /v1/translate`, the DeepL plan choice and acceptance criterion 3) is **deferred**: Arabic is written by people in Phase 1. [ADR-0015](../../adr/0015-arabic-written-by-people-translate-deferred.md) records it, and a later prompt adds a translate helper. See the [research note](../../research/2026-10-05-P1-05-api-worker.md), "Decisions".

## Goal

A secure, production-ready `api` Worker that accepts enquiry and quote submissions from customer sites, offers a staff/owner-only translate endpoint, and runs the scheduled jobs (rebuild trigger, outbox retry, purges).

## Context

Customer sites are static. Their forms post here (plan §20.1). This Worker is the **only** place (besides CI) that holds the Supabase secret key. Reuse the cron and dispatch approach proven in P0-05.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Adopt** `apps/api/src/{github,catalog-updates,config}.ts` (P0-05) with `GITHUB_REF` = `main`; a production GitHub App or key at the launch gate (ADR-0013). The dev cron is stopped until this prompt (P0-06 D3).
- Per-site build cap and an alert on repeated failures; move the PostgREST RPC helper into the server-only factory of `@alahillah/data`; read the token mint CPU time in Workers Logs (P0-05).
- DeepL: API Free no longer exists, choose Developer or Growth; the Translate button sends catalog text only (P0-00). Turnstile: one secret per widget group, and check `hostname` and `action` (P0-00).
- Mirror `submit_request`'s input rules in the Zod schema (P0-02). The production deploy is the likely first trigger of the launch gate (ADR-0011).

## Research first

- [ ] Hono (installed version):
  - routing;
  - validators with Zod (`@hono/zod-validator` or the current recommendation: check maintenance);
  - CORS middleware (per-origin, not `*`);
  - error handling;
  - testing.
- [ ] Workers:
  - Cron Triggers;
  - the Rate Limiting binding (current status and limits) vs a D1/KV counter;
  - secrets;
  - `ctx.waitUntil`;
  - request size limits.
- [ ] Cloudflare Turnstile server-side validation (siteverify endpoint, idempotency, hostname check, 300 s token lifetime) and widget/hostname limits (plan on 10 per widget).
- [ ] DeepL API: Arabic, formality, glossary support, free-tier limits, error codes.
- [ ] Supabase from Workers: supabase-js compatibility or direct PostgREST RPC calls, and verifying a user JWT (for the translate endpoint).
- [ ] Workers testing setup (Vitest + the Cloudflare pool, or plain unit tests with mocked bindings; follow current docs).

## Requirements

### Must

- `POST /v1/forms/:type` (enquiry, quote). The pipeline in plan §20.1:
  1. Origin → site lookup (hostnames from Supabase, cached briefly in memory or KV);
  2. honeypot + minimum fill time;
  3. Turnstile verification (with an expected hostname);
  4. rate limits per IP and per site;
  5. Zod validation using the module registry schemas;
  6. `submit_request` RPC;
  7. bilingual JSON response `{ number }`.
     Demo hostnames force `is_test`.
- `POST /v1/translate`:
  - requires a valid Supabase user JWT (staff or owner);
  - EN→AR and AR→EN;
  - max length;
  - DeepL call with a per-company glossary hook (a stub for now);
  - rate-limited;
  - never logs content.
- Scheduled handler (every minute):
  - trigger catalog rebuilds for idle pending sites (debounce 2 min; skip sites already building);
  - retry notification outbox (the sender itself comes in P1-13; define the interface);
  - daily: purge deleted catalog items and expired demo records.
- Structured logging without personal data. Generic error responses (no stack traces). Security headers.
- `wrangler.jsonc` bindings and cron, `.dev.vars.example` updated, `worker-configuration.d.ts` regenerated.
- A CI deploy job (dev on merge, prod with approval) documented in `docs/runbooks/workers.md`.

### Must not

- No `Access-Control-Allow-Origin: *`. No secret values in code or config files.
- Never trust `company_id` or `site_id` from the request body. Derive them from the Origin/hostname.

## Deliverables

- `apps/api/src/**` (routes, middleware, cron, adapters), tests, wrangler config, workflow, runbook, research note.

## Acceptance criteria

1. A valid enquiry from a registered production hostname creates a request with the next number. The same from a demo hostname creates `is_test = true`.
2. Rejected, with tests for each:
   - unknown origin;
   - missing or invalid Turnstile token;
   - honeypot filled;
   - too-fast submit;
   - rate limit exceeded;
   - invalid payload.
3. `translate` rejects anonymous calls and returns Arabic for an English input (DeepL mocked in tests; one manual real call documented).
4. The cron handler triggers exactly one rebuild per idle pending site, and none while a build is running.
5. No personal data in logs (a test asserts the logger redacts). No `*` CORS.
6. security-reviewer: "Safe to merge". `pnpm verify` passes.

## Tests to write

- Unit and integration tests for every middleware step, the routes, the cron logic and the redaction. Supabase, Turnstile and DeepL are mocked in unit tests; an integration test runs against the local Supabase.

## Out of scope

- Email sending (P1-13), bookings and orders (later).
