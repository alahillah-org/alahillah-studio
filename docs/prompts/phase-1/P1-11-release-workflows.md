# P1-11 · Release workflows: demo, publish, rollback, catalog update

| Field           | Value                                                     |
| --------------- | --------------------------------------------------------- |
| Phase           | 1                                                         |
| Depends on      | P1-10                                                     |
| Suggested model | Opus                                                      |
| Size            | L                                                         |
| Plan references | §12, §18                                                  |
| ADRs            | ADR-0003, ADR-0006                                        |
| Reviewers       | security-reviewer (CI tokens, permissions), code-reviewer |

## Goal

Production-grade GitHub Actions workflows turn design files and catalog data into immutable releases:

- demos on every branch push;
- one-click publish with approval notes;
- instant rollback;
- automatic catalog updates.

## Context

This builds on the P0-03 and P0-05 spikes (reuse their findings). Plan §18.1 lists the workflows, and §18.2 the build steps.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Reuse** `upload-release.sh`, `pointer.ts`, `wait-for-release.ts`, `catalog-update.ts` and the release id format (P0-03, P0-05). Replace and then remove the `spike-*` and `catalog-update` workflows.
- Build and publish in separate jobs (no secrets on the build runner); a KV-only token; prove a switch by what the router serves, not by a KV read-back; plan for up to ~1 minute to "served" everywhere (P0-03, P0-05).
- One hostname and concurrency group per site, then remove `--drop-gate` from `catalog-update`, with a test that a catalog update keeps a demo's password and expiry; KV expiration on demo pointers (P0-04, P0-05).
- R2 bucket-lock decision for `sites/` in production (the R2 token can delete releases); per-file SHA-256 in the completion marker; version the catalog file (P0-03, P0-05).
- No environment approvals before the launch gate (ADR-0011): `publish`, `rollback` and `rebuild` refuse the dispatch App's bot and require `refs/heads/main`; demos run in the dev account (P0-00, ADR-0012).

## Inherited from P1-05 (api Worker, 2026-10-05)

- Publish copies `sites.turnstile_group` from `site.json` with `mode` and `hostnames`, **in one update**: a site with hostnames still in `demo` mode stores real visitors as tests (purged after 7 days, owners never alerted). The api Worker caches a site for a minute.
- The real `catalog-update` workflow replaces the spike; then set `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_INSTALLATION_ID` in `apps/api/wrangler.jsonc` `env.dev` to turn the dispatch on (it is off until then), and read the token mint's CPU time in Workers Logs (`docs/runbooks/workers.md` section 3.2).
- **Blocker for demo forms (security review M1):** `docs/runbooks/workers.md` section 3.1, step 0 (dev secrets behind a `main`-only environment, or demo forms off).

## Research first

- [ ] Re-read the P0-03 and P0-05 research notes. Confirm the chosen upload method and GitHub token approach.
- [ ] GitHub Actions:
  - reusable workflows / composite actions for the shared build steps;
  - `paths` filters to detect changed `sites/<slug>/`;
  - environments with required reviewers for production publish;
  - `concurrency` per site;
  - job summaries;
  - PR comments with the demo link (`permissions: pull-requests: write` only where needed).
- [ ] Caching image variants and pnpm store for faster builds.
- [ ] Git tags from Actions (`site/<slug>/v<N>`): permissions and protection.

## Requirements

### Must

- A reusable build action: install (cached) → resolve the snapshot (design at the given commit + catalog from Supabase + photos) → render (P1-10) → image variants (cached in R2 by hash) → upload to `sites/<slug>/<release>/` (never overwrite) → write `site_releases` + update `sites`.
- `demo.yml`:
  - on push to non-`main` branches that change `sites/<slug>/**`;
  - builds each changed site with `kind = demo`;
  - KV host `<slug>.<preview-domain>` with expiry (default 14 days);
  - comments or updates the demo link on the PR.
- `publish.yml` (manual, from `main`, `production` environment approval):
  - inputs: site, approval note;
  - builds production;
  - screenshot-compares against the latest demo (warning threshold, human-visible report);
  - verifies domains are configured and verified;
  - switches KV for all production hostnames;
  - records the release;
  - tags the commit.
- `rollback.yml` (manual): inputs site and release (defaults to previous). Switches KV and records the event.
- `catalog-update.yml` (dispatched by the api Worker):
  - checks out the **live release's commit**;
  - builds with the latest catalog;
  - switches KV;
  - on failure: keeps the live release, records `failed`, and notifies staff (GitHub notification plus a status row the portal can show).
- A `validate` step fails any publish if `pnpm designs:validate` fails or Arabic isn't reviewed.
- `docs/runbooks/publishing.md`: how to demo, publish, roll back and investigate failures.

### Must not

- No secrets in logs (mask them). No `pull_request_target`. Least-privilege `permissions` per job.
- Never overwrite or delete a release folder referenced by any `site_releases` row.

## Deliverables

- `.github/actions/build-site/*`, `demo.yml`, `publish.yml`, `rollback.yml`, `catalog-update.yml`, scripts under `scripts/release/`, runbook.

## Acceptance criteria

1. Pushing a design change on a branch creates or updates a demo and posts the link on the PR.
2. Publishing requires environment approval. The live site switches, and `site_releases` has the approval note and actor.
3. Rollback serves the previous release byte-for-byte (hash check) within the KV propagation time measured in P0-03.
4. A catalog update uses the live commit, even when `main` has newer design changes (test from P0-05 repeated).
5. A forced build failure leaves the live release untouched and records the failure.
6. security-reviewer: "Safe to merge". The runbook is reviewed by a human.

## Tests to write

- Unit tests for the release scripts (snapshot resolution, release ID, upload manifest, KV payloads). A workflow dry-run mode tested in CI with mocks.

## Out of scope

- Visual regression across all live sites and security rebuilds (P2-07).
