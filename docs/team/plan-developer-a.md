# Plan: Developer A, Muhammad Basith (data and platform)

Working agreement: [README.md](README.md). Dates are estimates from 2026-09-30.

## Phase 0 split (changed 2026-10-01)

May owns P0-01 and P0-04; you own **P0-03 and P0-05**. P0-03 is the critical path: your P0-05 and May's P0-04 both depend on it.

## Done

- [x] P0-02 Spike: Supabase security foundation (#9, merged 2026-10-01).

## Now: close P0-00 with May (Oct 1)

- [x] May ran the read-only `wrangler whoami` check (criterion 3) on 2026-10-01; her result and name are recorded in `docs/runbooks/environments.md` (§2 and §6.3).
- [x] Criterion 6 evidence recorded (PR #2 merged with `validate` passing).
- [x] P0-00 marked ✅ on 2026-10-03 (all evidence in runbook §11; criterion 2 deferred to the launch gate by ADR-0011).
- [ ] Review ADR-0010 and `apps/studio/lib/bilingual` from P0-01 with May (PR #5 merged without your review), and decide on approach B together.

## Phase 0 (Oct 1–14)

| Order | Prompt                                         | Starts when      | Together with May                                                                                                  |
| ----- | ---------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1     | **P0-03** Spike: static release pipeline       | P0-00 ✅         | Agree the site snapshot format with May early: she builds the renderer on it (P1-10) and P0-04 extends the router. |
| 2     | **P0-05** Spike: owner change → live site loop | P0-02, P0-03 ✅  | Decide the dispatch-token approach (GitHub App or polling) together; it affects P1-05 and P1-11.                   |
| 3     | **P0-06** Phase 0 findings (Oct 15–16)         | P0-01 … P0-05 ✅ | Joint: pair, one screen, swap driver.                                                                              |

Branches: `basith/p0-03`, `basith/p0-05`.

**Review duty:** P0-01 (Puck + Arabic) and P0-04 (domains). Run each locally, in EN and AR.

## Phase 1 (after go/no-go)

Lead order: P1-01 CI and tests → P1-04 schema → P1-05 API Worker → P1-13 email → P1-11 release workflows → P1-12 router → P1-14 portal → **P1-16 together**.

- You draft: tables/RLS conventions (P1-04), `@alahillah/data` API (P1-04), forms/translate API shapes (P1-05).
- May waits on your P1-01, P1-04 and P1-05, so those go first and are reviewed quickly.
- You wait on May for P1-10 (before P1-11) and P1-08 (before P1-14). Pair on her prompt while waiting.

## Before each PR

`pnpm verify` green, RLS tests for every database change, security-reviewer run, prompt status updated.
