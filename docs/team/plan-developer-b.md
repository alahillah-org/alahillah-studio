# Plan: Developer B, May Phoo Wai (design and studio)

Working agreement: [README.md](README.md). Dates are estimates from 2026-09-30.

## Starting branch

`feat/p0-01-spike-puck-arabic-editing` (created from `main` at `866f9af`).

## Now: finish P0-00 with Basith (Oct 1–2)

P0-00 can't be ✅ without your steps (`docs/runbooks/environments.md`):

- [ ] Record your name in section 2 (People).
- [ ] Install `gh` and sign in (6.1 step 1). Accept the GitHub org owner invite with 2FA on.
- [ ] Supabase: turn on MFA with a backup authenticator, pause any other free projects you own, accept Owner invites to both organizations (6.2 steps 1–3).
- [ ] Cloudflare: turn on 2FA, accept the **Super Administrator** invites to `Al Ahillah` and `Al Ahillah Dev` (6.3 steps 2 and 5).
- [ ] Read-only `wrangler login` and `pnpm --filter @alahillah/api exec wrangler whoami` for both accounts (6.3 step 11, criterion 3).
- [ ] Review and approve Basith's P0-00 pull request, so criterion 6 (first PR merged with green CI) is met.

## Phase 0 (Oct 1–14)

| Order | Prompt                                    | Starts when      | Together with Basith                                                                                     |
| ----- | ----------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| 1     | **P0-01** Spike: Puck + Arabic editing    | now (no deps)    | Share the `{ en, ar }` storage choice before writing ADR-0010: his schema stores it. He reviews the PR.  |
| 2     | **P0-03** Spike: static release pipeline  | P0-00 ✅         | Agree the snapshot and R2/KV layout with him early; he pairs on the last day because P0-05 builds on it. |
| 3     | **P0-04** Spike: domains, SSL, demo hosts | P0-03 ✅         | Runs in the dev Cloudflare account; review the domain runbook together.                                  |
| 4     | **P0-06** Phase 0 findings (Oct 15–16)    | P0-01 … P0-05 ✅ | Joint: pair, one screen, swap driver.                                                                    |

**Review duty:** P0-02 (Supabase security) and P0-05 (owner change loop). Run the RLS tests locally and make sure you understand each policy.

## Phase 1 (after go/no-go)

Lead order: P1-02 engine → P1-03 i18n/UI kit → P1-06 sections → P1-07 studio shell → P1-08 catalog editors → P1-09 visual editor → P1-10 site renderer → P1-15 templates → **P1-16 together**.

- P1-02 needs only P0-06, so you start it while Basith does P1-01.
- You draft: design-file schema (P1-02), build output format (P1-10), shared catalog editors (P1-08).
- You wait on Basith for: P1-01 (before P1-03), P1-04 (before P1-07), P1-05 (before P1-08 and P1-10). Pair on his prompt while waiting.

## Before each PR

`pnpm verify` green, tried in EN and AR at mobile and desktop widths, review agents run, prompt status updated.
