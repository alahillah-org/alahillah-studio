# P1-12 · Router Worker: production domains and demos

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P1-11                            |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §19                              |
| ADRs            | ADR-0003                         |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

The router Worker serves every customer site and demo reliably and securely: correct files, fast caching, security headers, canonical redirects, demo protection and a clean suspended page. Domain onboarding is a documented, repeatable process.

## Context

This hardens the P0-03 and P0-04 spike code into production. It's read-only: it never writes KV or R2.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Do the P0-04 live domain proofs first** (paths A and B, certificate timing, `Host` on SaaS hostnames, wildcard route form): Phase 0 closed with them pending (P0-06 D1).
- **Reuse** the whole `apps/router/src` design and its tests (P0-03, P0-04 demo gate and redirect pointers).
- Version skew: keep the previous release's `_next/static` reachable briefly; finalise CSP, HSTS and COOP; decide `X-Release` on live sites; Workers Logs and PDPL (`invocation_logs`); 308 from `…/index.html` (P0-03).
- Rate-limit `/__demo/unlock` before real customer demos; the SaaS `*/*` route must exclude our own hostnames; the router is deployed twice (production and dev) (P0-04, P0-00).

## Research first

- [ ] Re-read the P0-03 and P0-04 notes and the domain runbook.
- [ ] Cache: the Workers Cache API vs fetch cache options for R2-backed responses, `ETag` and `If-None-Match`, `Cache-Control` for HTML vs hashed assets.
- [ ] A security headers baseline for static sites: CSP compatible with the Turnstile and map embeds, HSTS, Referrer-Policy, Permissions-Policy, X-Content-Type-Options, frame-ancestors.
- [ ] Observability: Workers logs and analytics, error alerting options.

## Requirements

### Must

- **Routing:** hostname → KV `{ slug, release, mode, canonicalHost, expiresAt?, passwordHash? }` → R2 `sites/<slug>/<release>/<path>`, with traversal-safe normalization, `index.html` for directories, and the `/` → default-locale redirect.
- **Modes:** `live`, `demo` (noindex header, preview banner injected or already in the build, expiry → 410, optional password), `suspended` (neutral bilingual page, 503 with `Retry-After`).
- **Canonical host:** 301 redirect to `canonicalHost` (apex ↔ `www`). HTTP → HTTPS is handled by Cloudflare settings (documented).
- **Caching:**
  - hashed assets immutable for 1 year;
  - HTML short-lived with revalidation;
  - cache keys include the release so rollback never serves stale content;
  - `ETag` support.
- **Security headers** on every response. A CSP tested against the renderer output.
- **Custom 404** per site and locale from the release.
- Structured logs (no personal data) and an error rate alert (documented).
- Domain onboarding scripts from P0-04, hardened:
  - `scripts/domains/add.mjs` (path A or B);
  - `status.mjs`;
  - `remove.mjs`;
  - all with dry-run by default.
    The runbook is updated.

### Must not

- No writes to KV or R2. No serving outside the release prefix. No secrets in code.

## Deliverables

- `apps/router/src/**`, tests, `wrangler.jsonc` bindings and routes, a deploy job (dev → prod with approval), updated runbook.

## Acceptance criteria

1. Tests cover:
   - traversal (including encoded and double-encoded);
   - unknown host;
   - missing file;
   - directory index;
   - locale redirect;
   - canonical redirect;
   - each mode;
   - expiry;
   - password cookie tampering;
   - header set.
2. The CSP doesn't block the renderer's forms, Turnstile or maps (E2E against a deployed dev site).
3. After rollback, the next request serves the old release (cache key test).
4. A production test domain passes securityheaders.com-style checks (document the result) and serves both locales.
5. security-reviewer: "Safe to merge". `pnpm verify` passes.

## Tests to write

- Unit and integration tests for all of the above, with mocked KV and R2 bindings.

## Out of scope

- Studio UI for domains (later), analytics dashboards.
