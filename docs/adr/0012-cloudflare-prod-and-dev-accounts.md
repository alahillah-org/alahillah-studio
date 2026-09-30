# ADR-0012: Two Cloudflare accounts: production, and development with the preview zone

- **Status:** Accepted
- **Date:** 2026-09-29
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-09-29-p0-00-cloudflare.md`](../research/2026-09-29-p0-00-cloudflare.md) (sections 5 and 9), and the P0-00 security and code reviews

## Context

- Cloudflare KV and R2 permissions cannot be limited to one namespace or bucket for members or API tokens yet. A token that can write one KV namespace can write all of them in that account.
- Live customer sites are a pointer in KV (`hostname → release`). Whoever holds a token that can write that KV can repoint any customer's site.
- The `demo` workflow runs on pushes to **any branch** (plan §18.1). Until the launch gate (ADR-0011) GitHub Free has no environments, so any token stored in GitHub is readable from any branch by anyone with write access.
- Plan §19.3 puts demos on a separate preview domain.

If demos and live sites share one Cloudflare account, the token the demo workflow needs can also change live sites.

## Options considered

1. **One account, `-dev` names.** Simplest. The suffix is only a naming convention, so a demo token can still reach production KV and R2.
2. **Two accounts: production, and development with the preview zone and demos.** A second Free account costs nothing. Credentials for branch-triggered workflows can never touch live sites.
3. **Three accounts (production, preview, development).** Cleaner still, but more IDs and logins for two developers.

## Decision

Option 2. The existing Cloudflare account, where `alahillah.com` and `a-hillah.com` were registered, is the production account. `a-hillah.com` moves to the development account and becomes the preview domain.

| Account          | Holds                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Al Ahillah`     | The agency zone, customer zones and custom hostnames, `alahillah-router`, `alahillah-api`, `alahillah-portal`, KV `alahillah-routes`, R2 `alahillah-sites` and `alahillah-backups`          |
| `Al Ahillah Dev` | The **preview zone**, demo and spike resources with `-dev` names (`alahillah-router-dev`, `alahillah-api-dev`, `alahillah-routes-dev`, `alahillah-sites-dev`), the preview Turnstile widget |

Rules:

- Workflows that run on branches (`validate`, `demo`, spikes) only ever hold **development-account** tokens.
- Production-account tokens exist only at or after the GitHub launch gate (ADR-0011). P0-04 runs in the development account by default, so it needs no production-account token. A production-account credential for a spike needs a recorded approval and the limits in the runbook (section 7): one named zone, no DNS Edit on the agency zone, no account-level Workers permissions, at most 7 days, entered by a human in a terminal that does not run Claude Code, and revoked at the end.
- Laptops use a read-only Wrangler login (`account:read user:read`) and hold no token for either account, except an approved pre-gate spike credential (runbook section 7).
- Both accounts are created in P0-00, with 2FA and the same members.

## Consequences

- **The router is deployed twice from one codebase:** `alahillah-router` (production account, customer hostnames) and `alahillah-router-dev` (development account, `*.<preview-domain>` demos). Plan §19.2–19.3 say "the router" serves demos; this is the same code in a second deployment. P0-03, P0-04, P1-11 and P1-12 must plan for it.
- Demo forms post to `alahillah-api-dev` in test mode, not to the production API Worker.
- The preview zone's nameservers point at the development account. R2 needs a card in each account where it is enabled (both stay inside the free allowances).
- The runbook lists both accounts, their IDs and their tokens. Wrangler config carries `account_id` per environment so nothing is deployed to the wrong account.
- Open for P1-05 and P1-11: which Supabase project a demo reads its catalog from; how long test submissions are kept (they may hold real visitors' personal data); a cap on test-inbox notifications; and a separate Resend account or the Pro plan before demos reach prospects, because demo-form spam shares the daily email quota with production login codes.
- Going live with a demo is a normal publish (a production build into the production account), never a move of files between accounts.
