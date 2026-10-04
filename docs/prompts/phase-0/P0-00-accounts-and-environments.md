# P0-00 · Accounts and environments

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 0                                                   |
| Depends on      | —                                                   |
| Suggested model | Sonnet                                              |
| Size            | S                                                   |
| Plan references | §5, §8, §12, §19, §23                               |
| ADRs            | ADR-0002, ADR-0005, ADR-0011, ADR-0012              |
| Reviewers       | security-reviewer (for the runbook and CI settings) |

## Goal

Every external account and environment the project needs exists, is secured, and is documented. Secrets live only in the right secret stores, and the first pull request runs green CI.

## Context

This prompt is mostly **human work guided by Claude**. Claude never sees or handles secret values: humans paste keys straight into GitHub, Cloudflare and Supabase dashboards, or into local `.env.local` / `.dev.vars` files. Claude writes the checklist and runbook, verifies non-secret configuration with CLIs (`gh`, `wrangler whoami`), and records non-secret identifiers.

## Research first

- [x] Current GitHub branch protection or rulesets for a 2-person team: require PR, require the `validate` check, block force-push, no bypass. Can `gh` configure them?
- [x] Supabase: create **two** projects (dev, prod) in eu-central-1 (Frankfurt), the Pro plan for prod, new API key types (publishable / secret), enforcing MFA for staff, and email OTP settings and templates.
- [x] Cloudflare: account setup, 2FA, adding the agency domain and a separate preview domain as zones, the Workers Paid plan, and API token scopes needed later (Workers Scripts edit, KV edit, R2 edit, SSL and Certificates / Custom Hostnames edit). Least privilege: separate tokens for CI vs local.
- [x] Resend: domain verification (SPF, DKIM, DMARC) for the agency sending domain.
- [x] Cloudflare Turnstile: widget creation and hostname limits (plan on 10 hostnames per widget). Result: 10 hostnames and 20 widgets per account on Free.
- [x] DeepL API: free-tier limits and Arabic support. Result: API Free is no longer sold; Arabic is supported.
- [x] GitHub Actions: environments (`dev`, `production`) with required reviewers for production secrets. Result: not available for a private repository on Free or Team (see Decisions).

## Requirements

### Must

- Write `docs/runbooks/environments.md` containing:
  - a table of every service (owner, plan, region, purpose, who has access, 2FA confirmed);
  - **non-secret** identifiers only: Supabase project refs, Cloudflare account ID, zone names, R2 bucket names, KV namespace names;
  - where each secret lives (for example "GitHub environment `production` → `SUPABASE_SECRET_KEY`"), by name only;
  - a key rotation procedure;
  - an offboarding checklist.
- Write `docs/runbooks/secrets-inventory.md` listing every secret name, where it's stored, its scope, its rotation period and who can rotate it. No values.
- GitHub:
  - repository created under the Al Ahillah organization;
  - both developers use 2FA;
  - `main` protected (PR required, `validate` check required, no force-push, linear history optional);
  - Dependabot enabled.
- Supabase:
  - dev and prod projects in Frankfurt;
  - prod on Pro;
  - staff MFA enabled.
- Cloudflare:
  - account with 2FA;
  - agency zone plus preview zone;
  - Workers Paid (or a note that the free tier is used until launch);
  - R2 enabled.
- First PR (this runbook) passes the `validate` workflow.

### Must not

- Claude must never ask for, read, print or store secret values. If a secret is pasted in chat, tell the user to rotate it.
- No production data or keys on developer laptops. The only exception is an approved, time-boxed spike credential (`docs/runbooks/environments.md` section 7).

## Deliverables

- `docs/runbooks/environments.md`, `docs/runbooks/secrets-inventory.md`
- Branch protection configured (document the `gh` commands used or the screenshots)

## Acceptance criteria

1. The runbook lists every service in plan §8 with owner, plan, region and 2FA status.
2. `gh api repos/{owner}/{repo}/rules/branches/main` (rulesets; the classic `.../branches/main/protection` endpoint is expected to answer 404 when only rulesets exist, which the docs do not state) shows the required PR and `validate` check. **Deferred to the launch gate** (see Decisions).
3. `pnpm --filter @alahillah/api exec wrangler whoami` succeeds locally for each developer (human-run). Account IDs recorded (production and development accounts). (`pnpm exec wrangler` at the repository root fails: Wrangler is installed only in `apps/api` and `apps/router`.)
4. Supabase dev and prod project refs are recorded. Both projects show region eu-central-1.
5. The secrets inventory has no values, only names and locations. `pnpm check:secrets` passes.
6. The first PR is merged with green CI.

## Tests to write

- None (documentation and configuration). CI must pass.

## Out of scope

- Creating Workers, KV, R2 buckets or database schema (later prompts).
- Customer domains.

## Stop and ask if

- A service requires a paid plan earlier than the plan says.
- Any step would put a secret in git or chat.

## Decisions (2026-09-29)

Research found that some Musts cost money earlier than the plan says. Muhammad Basith decided:

- **GitHub stays on Free until the launch gate**: the first production deploy from CI (P1-05 or P1-11) or a customer going live, whichever comes first ([ADR-0011](../../adr/0011-github-free-until-launch.md)). On Free, a private repository has no branch protection, rulesets, required checks or environments. `main` is protected by convention until the launch gate, and **no production secret is stored in GitHub** before then. The ruleset and commands are prepared in `docs/runbooks/`. The "`main` protected" Must and acceptance criterion 2 are deferred to that gate.
- **Supabase:** two organizations (production and development). Production is created on **Free** and upgraded to Pro before the first live site (plan §8). Both are in `eu-central-1`.
- **DeepL:** the API Free plan is discontinued. The account is deferred to P1-05, which chooses Developer or Growth (plan §8).
- **Cloudflare:** two accounts, both free plans ([ADR-0012](../../adr/0012-cloudflare-prod-and-dev-accounts.md)). The production account `Al Ahillah` owns the agency zone. The development account `Al Ahillah Dev` owns the **preview zone** and demos, so branch-triggered demo workflows never hold a token that can repoint a live customer site. The existing Cloudflare account, where `alahillah.com` and `a-hillah.com` were registered on 2026-07-04, is production; `a-hillah.com` moves to the dev account as the preview domain. Developer B becomes a second Super Administrator. Laptops use a read-only Wrangler login, and a card goes on file for R2. P0-04 runs in the dev account by default, so it needs no production credential. Laptops never log in to the Supabase CLI (a token that can link a project can read its secret key); hosted dev work runs in CI. Workers stays on the free plan until the first customer hostname.
- **Domains and email:** agency `alahillah.com` (Zoho Mail already runs on it, and its DMARC record already exists), preview `a-hillah.com`. Shared credentials live in an Apple Passwords shared group.
- **Staff MFA** is partly deferred: Supabase's organization-wide "Require MFA" needs Pro, so until then each developer's MFA is checked by hand. The staff `aal2` policy is the P0-02 spike.
- The `validate` workflow job is now named `validate`, so the required check reads exactly that.
- **Done means:** criteria 1 and 3–6 have evidence and criterion 2 is tracked by the launch gate in `docs/runbooks/environments.md` section 7. Only then is P0-00 ✅, and later prompts may start.

Research: [GitHub](../../research/2026-09-29-p0-00-github.md), [Supabase, Resend, DeepL](../../research/2026-09-29-p0-00-supabase-resend-deepl.md), [Cloudflare](../../research/2026-09-29-p0-00-cloudflare.md).

## Follow-ups

Found during P0-00 and deliberately not done here. Each needs its own prompt or a note in the prompt named.

- ✅ **Done in P1-01** (generic formats are matched only in an assignment; see `docs/runbooks/secrets-inventory.md` section 9). **Secrets scanner** (`scripts/check-no-secrets.mjs`): also cover encrypted, DSA and PGP private keys, AWS secret keys, and scan staged content rather than the working tree; add patterns, with tests, for `github_pat_`, `cfat_`/`cfut_`/`cfk_`, `sbp_`, `whsec_`, Postgres URLs with a password, R2 keys, DeepL `:fx` and Turnstile secrets, and fix the `service_role` JWT pattern, which matches only one of three base64 alignments and misses a realistic legacy key. See `docs/runbooks/secrets-inventory.md` section 9.
- **Later prompts still assume things ADR-0011/0012 rule out.** Add an "Inherited from P0-00" note to each:
  - P0-03: environment secrets → repository-level `*_DEV_*` secrets and the development Cloudflare account; enable R2 in the dev account first (P0-00 enabled it in production only).
  - P0-04: the Cloudflare write token from the local environment → the pre-gate exception in the runbook; the preview zone is in the dev account.
  - P0-05: secret key in a GitHub environment → dev project and a repository-level `SUPABASE_DEV_*` secret.
  - P1-04: production migrations wait for the launch gate; apply to dev only until then.
  - P1-05: the production API Worker deploy ("prod with approval") is the likely first trigger of the launch gate; demo forms go to `alahillah-api-dev`; DeepL API Free no longer exists (choose Developer or Growth); `GITHUB_DISPATCH_TOKEN` can dispatch any workflow on any ref; Turnstile needs one secret per widget group, and the Worker must check `hostname` and `action`.
  - P1-11: environment approval for publish is unavailable on Team for a private repository; demos run in the dev account; `publish`, `rollback` and `rebuild` must refuse the dispatch actor and require `refs/heads/main`.
  - P1-12: the router is deployed twice (production and development), and "dev → prod with approval" is unavailable before the gate.
  - P1-14: "prod with approval" deploy has the same limit.
  - P1-16: check the launch gate, and test restoring the nightly dump into a throwaway project (never on a laptop).
- **Decide in P0-05 (before P1-05 stores any dispatch credential):** a GitHub App, or a scheduled workflow that polls Supabase, instead of a personal `GITHUB_DISPATCH_TOKEN`. A personal token cannot be told apart from its owner, so the "refuse that actor" control cannot work with it.
- **Demo hygiene (P1-05, P1-11):** before any demo form stores a real submission, keep real data out of the dev project or move the dev secrets behind a `main`-only environment (secrets-inventory section 3b); which Supabase project a demo reads; how long test submissions are kept (they may hold real visitors' personal data, UAE PDPL); a cap on test-inbox notifications; a separate Resend account or the Pro plan before demos reach prospects.
- **Hardening before the gate (optional):** a lefthook pre-push job that rejects pushes to `refs/heads/main`, and a Claude guard for `gh api` calls that merge or change settings.
- **At the gate:** `CODEOWNERS` for `/.github/`, `packages/*` and `supabase/*`; a tag ruleset for release tags (P1-11).
- **Wrangler:** pin `account_id` per environment in `apps/api/wrangler.jsonc` and `apps/router/wrangler.jsonc` once the accounts exist (a non-secret failsafe against deploying to the wrong account).
- **Plan wording:** §20.1 could say about 8 sites per Turnstile widget (one hostname each) with one secret per group. §8 could add that R2 needs a payment method even within the free allowance.
- **Agency site on `alahillah.com`:** the apex serves a small placeholder page today. Developer A wants it to become the agency's own site; write a prompt for it (`/write-prompt`) rather than changing it ad hoc.
- **Cloudflare tokens:** revisit the token split when granular Workers roles (announced 2026-09-15) reach KV and R2.
- **Human steps still open:** criteria 3 (`wrangler whoami`), 4 (Supabase refs) and 6 (first pull request merged), plus the account setup in `docs/runbooks/environments.md` section 6.

## Status (2026-10-03)

✅ Done. Criteria 1 and 3–6 have evidence in `docs/runbooks/environments.md` section 11 (criterion 3 for both developers, criterion 6 with #2 merged and `validate` passing). Criterion 2 is tracked by the launch gate (ADR-0011).

## Handoff

- Mark ✅ in `docs/prompts/README.md`. Share the runbook with both developers.
