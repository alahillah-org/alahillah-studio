# Plan: Developer A, Muhammad Basith (data and platform)

Working agreement: [README.md](README.md). Dates are estimates from 2026-09-30.

## Starting branch

`feat/p0-02-spike-supabase-security` (created from `main` at `866f9af`). Start coding on it only after P0-00 is ✅.

## Now: close P0-00 with May (Oct 1–2)

Open items from `docs/prompts/phase-0/P0-00-accounts-and-environments.md`:

- [ ] Invite May as GitHub org owner and as Owner of both Supabase organizations.
- [ ] Invite May as **Super Administrator** on `Al Ahillah` and `Al Ahillah Dev` (Cloudflare 6.3 steps 2 and 5).
- [ ] Criterion 3: `wrangler whoami` on both laptops; record account names and IDs.
- [ ] Criterion 6: open the P0-00 PR, May reviews it, merge with green CI, then mark P0-00 ✅.
- [ ] Walk May through the runbook and secrets inventory (30 min), so both know where every secret lives.

## Phase 0 (Oct 2–14)

| Order | Prompt                                         | Starts when      | Together with May                                                                                        |
| ----- | ---------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| 1     | **P0-02** Spike: Supabase security foundation  | P0-00 ✅         | Pair on the RLS policy design (owner/staff/aal2). Use May's `{ en, ar }` choice from P0-01. She reviews. |
| 2     | Pair on the end of **P0-03**                   | P0-02 done       | Learn the release layout P0-05 depends on.                                                               |
| 3     | **P0-05** Spike: owner change → live site loop | P0-02, P0-03 ✅  | Decide the dispatch-token approach (GitHub App or polling) together; it affects P1-05 and P1-11.         |
| 4     | **P0-06** Phase 0 findings (Oct 15–16)         | P0-01 … P0-05 ✅ | Joint: pair, one screen, swap driver.                                                                    |

**Review duty:** P0-01 (Puck + Arabic), P0-03 (release pipeline) and P0-04 (domains). Run each locally, in EN and AR.

## Phase 1 (after go/no-go)

Lead order: P1-01 CI and tests → P1-04 schema → P1-05 API Worker → P1-13 email → P1-11 release workflows → P1-12 router → P1-14 portal → **P1-16 together**.

- You draft: tables/RLS conventions (P1-04), `@alahillah/data` API (P1-04), forms/translate API shapes (P1-05).
- May waits on your P1-01, P1-04 and P1-05, so those go first and are reviewed quickly.
- You wait on May for P1-10 (before P1-11) and P1-08 (before P1-14). Pair on her prompt while waiting.

## Before each PR

`pnpm verify` green, RLS tests for every database change, security-reviewer run, prompt status updated.
