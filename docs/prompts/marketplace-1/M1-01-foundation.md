# M1-01 · Marketplace foundation: workspaces, Supabase project, latency spike

| Field           | Value                                     |
| --------------- | ----------------------------------------- |
| Phase           | Marketplace 1                             |
| Depends on      | —                                         |
| Suggested model | Opus                                      |
| Size            | M (2–3 days)                              |
| Plan references | docs/plan/marketplace-plan.md §2, §3, §11 |
| ADRs            | ADR-0021, ADR-0022                        |
| Reviewers       | code-reviewer, security-reviewer          |

## Goal

The marketplace has its own empty but working home in the monorepo. `apps/market` and `apps/partners` start locally and pass `pnpm verify`. A separate `market-dev` Supabase project exists with its migrations folder and test harness, and the team knows the real database latency from Jubail.

## Context

ADR-0021 makes the marketplace a separate product in this repo; ADR-0022 gives it its own Supabase project, with Frankfurt for development only. This prompt builds the skeleton every later M1 prompt plugs into. It adds no marketplace features.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-01-foundation.md`.

- [ ] **`apps/market` framework.** Choose between a Vite + React SPA like `apps/portal` with pre-rendered SEO pages, and Next.js deployed to Cloudflare. Compare SEO for shop and directory pages, live data, hosting on Cloudflare and reuse of portal code. Recommend one, giving versions.
- [ ] **`apps/partners`:** confirm it follows the `apps/portal` stack (Vite, React, PWA). List which portal modules can move into shared packages without changing the portal.
- [ ] **Two Supabase projects in one repo.** Check Supabase CLI support for multiple projects in one repository (separate `config.toml`, `supabase-market/` working directory, local ports that don't clash), and how `pnpm db:test` can run both suites.
- [ ] **Hosting:** the Cloudflare hosting pattern for the two apps (Workers static assets or Pages; the same approach as the portal).
- [ ] **Latency spike** (_measurement moved to M1-12 on 2026-10-31; the spike page and runbook shipped here_): measure round-trip time from Jubail (or the Eastern Province) to a Frankfurt and a Mumbai test project: REST read, RPC and Realtime subscribe, as p50/p95 over at least 50 requests from a phone on STC or Mobily.

## Requirements

### Must

- Create `apps/market`, `apps/partners` and `packages/market-domain` (types, Zod schemas; empty exports to start) wired into Turborepo, lint, typecheck and tests.
- Create `supabase-market/` with its own `config.toml`, an initial migration that enables PostGIS, pg_trgm and pg_cron in the `extensions` schema, and a pgTAP harness with one passing test.
- Add `pnpm market:db:start`, `market:db:test` and `market:dev` scripts. `pnpm verify` covers the new workspaces.
- Both apps render an EN/AR placeholder page with RTL by default (Arabic), using `@alahillah/i18n` (the locale profile arrives in M1-02; use a TODO-free temporary config that M1-02 replaces).
- Document the environment variables the apps need (publishable key and URL only) in each app's README.

### Must not

- Change `apps/portal`, `apps/studio`, `apps/router`, `apps/site-renderer`, `sites/` or `templates/` behaviour.
- Use the studio's Supabase project or put any secret key in browser code.
- Add dependencies beyond the chosen framework's minimum (ADR-0008).

## Deliverables

- `apps/market/`, `apps/partners/`, `packages/market-domain/`, `supabase-market/`
- Root scripts, Turborepo pipeline entries, CI job for the market database tests
- Research note including latency results and the framework recommendation

## Acceptance criteria

1. `pnpm market:dev` serves both apps locally. Each shows a placeholder in Arabic (RTL) and English (LTR).
2. `pnpm market:db:test` runs the marketplace pgTAP suite against a local stack, separate from the studio suite.
3. `pnpm verify` passes, and the studio suites are unchanged.
4. ~~The research note contains measured p50/p95 latency for Frankfurt and Mumbai and a recommendation.~~ Moved to M1-12 on 2026-10-31 (Muhammad Basith): it needs a phone in Jubail and feeds M1-12's production-region ADR. M1-01 delivers the spike page and runbook (`apps/market/latency/`).
5. No secret is committed (secrets scan passes).

## Tests to write

- Unit: a smoke test per new workspace.
- Database (pgTAP): extensions present; `public` has no tables without RLS (a reusable guard test).
- E2E: placeholder page in EN and AR at 360 and 1280 px.

## Out of scope

- Any marketplace tables (M1-04 onwards), auth (M1-03) or the locale profile (M1-02).

## Stop and ask if

- The framework research favours something not already in the repo.
- Two Supabase projects can't run locally side by side.
- Latency from Jubail to Frankfurt p95 is above 400 ms for reads. (Moved to M1-12 with the measurement.)

## Handoff

- Update `docs/prompts/README.md` (status ✅, research note link, follow-ups)
- Add a dated note to ADR-0022 with the latency results (moved to M1-12)
