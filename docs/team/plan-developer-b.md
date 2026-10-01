# Plan: Developer B, May Phoo Wai (design and studio)

Working agreement: [README.md](README.md). Dates are estimates from 2026-09-30.

## Phase 0 split (changed 2026-10-01)

You own **P0-01 and P0-04**; Basith owns P0-03 and P0-05. P0-04 starts when his P0-03 is ✅.

## Now (Oct 1–2)

- [x] **Done 2026-10-01:** read-only `wrangler login` and `pnpm --filter @alahillah/api exec wrangler whoami` for both accounts (`docs/runbooks/environments.md` §6.3 step 11, P0-00 criterion 3). Send Basith the account names shown (not the full output: it prints your email).
- [x] Finish P0-01 (✅ 2026-10-01):
  - [x] Playwright smoke test: 7 passed on 2026-10-01 (`pnpm --filter @alahillah/studio e2e`).
  - [x] Hand checks: drag in the sidebar list and Outline, Cmd+C / Cmd+V of Arabic, a real Arabic keyboard layout, typing in Arabic rich text then switching language at once.
  - [x] ADR-0010 accepted with Basith; P0-01 ✅.

## Phase 0 (Oct 1–14)

| Order | Prompt                                    | Starts when      | Together with Basith                                                                                           |
| ----- | ----------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------- |
| 1     | **P0-01** Spike: Puck + Arabic editing    | now (no deps)    | He reviews ADR-0010 and `lib/bilingual`.                                                                       |
| 2     | Pair on **P0-03** while waiting           | P0-00 ✅         | Agree the site snapshot format with him: your renderer (P1-10) produces it, and P0-04 extends his router code. |
| 3     | **P0-04** Spike: domains, SSL, demo hosts | P0-03 ✅         | Runs in the dev Cloudflare account; builds on his router from P0-03. Review the domain runbook together.       |
| 4     | **P0-06** Phase 0 findings (Oct 15–16)    | P0-01 … P0-05 ✅ | Joint: pair, one screen, swap driver.                                                                          |

Branches: `may/p0-04`.

**P0-04 status (2026-10-01):** Part 1 merged (PR #13); Part 2 (live proofs on real domains) deferred, prompt ⏸ Blocked. Unblock: two test domains, a card on the dev account, a dev-account token. Do the demo-password CPU check first (see the prompt's "Part 2 deferred" section). Must be done before the first real customer domain.

**Review duty:** P0-02 (Supabase security), P0-03 (release pipeline) and P0-05 (owner change loop). Run the RLS tests locally and make sure you understand each policy.

## Phase 1 (after go/no-go)

Lead order: P1-02 engine → P1-03 i18n/UI kit → P1-06 sections → P1-07 studio shell → P1-08 catalog editors → P1-09 visual editor → P1-10 site renderer → P1-15 templates → **P1-16 together**.

- P1-02 needs only P0-06, so you start it while Basith does P1-01.
- You draft: design-file schema (P1-02), build output format (P1-10), shared catalog editors (P1-08).
- You wait on Basith for: P1-01 (before P1-03), P1-04 (before P1-07), P1-05 (before P1-08 and P1-10). Pair on his prompt while waiting.

## Before each PR

`pnpm verify` green, tried in EN and AR at mobile and desktop widths, review agents run, prompt status updated.
