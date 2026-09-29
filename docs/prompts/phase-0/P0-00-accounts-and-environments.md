# P0-00 · Accounts and environments

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 0                                                   |
| Depends on      | —                                                   |
| Suggested model | Sonnet                                              |
| Size            | S                                                   |
| Plan references | §5, §8, §12, §19, §23                               |
| ADRs            | ADR-0002, ADR-0005                                  |
| Reviewers       | security-reviewer (for the runbook and CI settings) |

## Goal

Every external account and environment the project needs exists, is secured, and is documented. Secrets live only in the right secret stores, and the first pull request runs green CI.

## Context

This prompt is mostly **human work guided by Claude**. Claude never sees or handles secret values: humans paste keys straight into GitHub, Cloudflare and Supabase dashboards, or into local `.env.local` / `.dev.vars` files. Claude writes the checklist and runbook, verifies non-secret configuration with CLIs (`gh`, `wrangler whoami`), and records non-secret identifiers.

## Research first

- [ ] Current GitHub branch protection or rulesets for a 2-person team: require PR, require the `validate` check, block force-push, no bypass. Can `gh` configure them?
- [ ] Supabase: create **two** projects (dev, prod) in eu-central-1 (Frankfurt), the Pro plan for prod, new API key types (publishable / secret), enforcing MFA for staff, and email OTP settings and templates.
- [ ] Cloudflare: account setup, 2FA, adding the agency domain and a separate preview domain as zones, the Workers Paid plan, and API token scopes needed later (Workers Scripts edit, KV edit, R2 edit, SSL and Certificates / Custom Hostnames edit). Least privilege: separate tokens for CI vs local.
- [ ] Resend: domain verification (SPF, DKIM, DMARC) for the agency sending domain.
- [ ] Cloudflare Turnstile: widget creation and hostname limits (plan on 10 hostnames per widget).
- [ ] DeepL API: free-tier limits and Arabic support.
- [ ] GitHub Actions: environments (`dev`, `production`) with required reviewers for production secrets.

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
- No production data or keys on developer laptops.

## Deliverables

- `docs/runbooks/environments.md`, `docs/runbooks/secrets-inventory.md`
- Branch protection configured (document the `gh` commands used or the screenshots)

## Acceptance criteria

1. The runbook lists every service in plan §8 with owner, plan, region and 2FA status.
2. `gh api repos/{owner}/{repo}/branches/main/protection` (or rulesets) shows the required PR and `validate` check.
3. `pnpm exec wrangler whoami` succeeds locally for each developer (human-run). Account ID recorded.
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

## Handoff

- Mark ✅ in `docs/prompts/README.md`. Share the runbook with both developers.
