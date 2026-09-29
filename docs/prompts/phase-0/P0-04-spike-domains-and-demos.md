# P0-04 · Spike: domains, SSL and demo hosts

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 0                                |
| Depends on      | P0-03                            |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §19                              |
| ADRs            | ADR-0003                         |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Prove both customer-domain paths and the demo preview domain work with automatic HTTPS, and write the domain onboarding runbook that staff and customers will follow.

## Context

Plan §19.1:

- **Path A:** the customer domain's DNS moves to our Cloudflare account, and the Worker gets a Custom Domain for the apex and `www`. Preferred.
- **Path B:** the customer keeps their DNS. We use a Cloudflare for SaaS custom hostname (CNAME `www` + TXT verification). The apex redirects at their registrar, because apex proxying is Enterprise-only.

Demos live on a separate preview domain with a wildcard (`<slug>.<preview-domain>`). Work on the branch `spike/p0-04-domains`.

## Research first

- [ ] Workers Custom Domains: requirements (the zone must be in the same account?), apex support, certificate issuance time.
- [ ] Cloudflare for SaaS:
  - custom hostnames API;
  - fallback origin;
  - **using a Worker as the origin for custom hostnames**;
  - hostname verification methods (TXT vs HTTP);
  - SSL validation;
  - free-tier limits (100 hostnames);
  - pricing after that.
- [ ] Wildcard DNS + Universal SSL coverage for `*.preview-domain` (first-level wildcard). Worker route patterns for wildcards.
- [ ] UAE `.ae` domains: can the registrar used by Al Ahillah change nameservers to Cloudflare, and does it offer URL forwarding (apex → www)? This is a human check with the registrar. Record the answer.
- [ ] Demo protection options at the edge: expiry (KV TTL), password (a cookie after form submit vs HTTP Basic), and a noindex strategy. Google needs pages to be crawlable to see noindex, so don't block demos in robots.txt.

## Requirements

### Must

- Path A proven on a test domain the agency owns (apex + `www`, HTTPS, canonical redirect to the chosen host).
- Path B proven on a test hostname (a `www.` subdomain on a second test domain acting as "customer DNS").
- Preview domain wildcard: `anything.<preview-domain>` resolves to the router. KV entries for demos include `expiresAt` and an optional `passwordHash`:
  - expired → 410 page (EN/AR);
  - password → a simple bilingual password form that sets a signed cookie.
- A small CLI or script (`scripts/domains/`) using the Cloudflare API with a least-privilege token from the local environment (never printed) that can:
  - create a custom hostname (path B);
  - show verification status;
  - list domains.
- Runbook `docs/runbooks/domain-onboarding.md`:
  - decision tree (A or B);
  - exact DNS records;
  - verification steps;
  - troubleshooting;
  - a **customer-facing instruction template in English and Arabic**.

### Must not

- Never modify real customer domains in this spike.
- No tokens in code, logs or git.

## Deliverables

- Router additions (expiry, password gate, canonical host redirect) with tests.
- `scripts/domains/*`, `docs/runbooks/domain-onboarding.md`.
- `docs/research/YYYY-MM-DD-P0-04-domains.md` with timings (certificate issuance), limits and the registrar findings.

## Acceptance criteria

1. The path A test domain serves the sample release on apex and `www` over HTTPS. The non-canonical host redirects (301) to the canonical one.
2. The path B test hostname serves over HTTPS after CNAME + TXT verification. Verification status is visible via the script.
3. A demo host returns `X-Robots-Tag: noindex, nofollow`. An expired demo returns 410. A password-protected demo requires the password, and the cookie is signed and expires.
4. The runbook contains the EN/AR customer instructions and is reviewed by a human.
5. Router tests cover the redirect, expiry, password and noindex behavior. `pnpm verify` passes.

## Tests to write

- Unit (router): canonical redirects, expiry, password cookie validation, noindex headers.

## Out of scope

- Automating domain onboarding from the studio (later), production customers.

## Stop and ask if

- Path B with a Worker origin isn't supported as expected, or costs differ from the plan.

## Handoff

- Research note, runbook, README status. Note any plan §19 corrections for P0-06.
