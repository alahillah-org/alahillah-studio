# P0-05 · Spike: owner change → live site loop

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 0                                |
| Depends on      | P0-02, P0-03                     |
| Suggested model | Opus                             |
| Size            | M                                |
| Plan references | §16, §18.4, §20.5                |
| ADRs            | ADR-0006                         |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Prove that when an owner changes a service, the live website updates automatically within minutes, using the **live design version**. Measure how long it takes and what it costs in GitHub Actions minutes.

## Context

ADR-0006 describes the flow:

1. The owner saves in the portal.
2. `sites.changes_pending_since` is set.
3. The api Worker cron (every minute) finds sites idle for 2 minutes and triggers the `catalog-update` workflow.
4. The workflow checks out the live release's design commit, reads the catalog from Supabase, builds and uploads a new release, and switches KV.
5. The portal shows "Website updated".

Work on the branch `spike/p0-05-owner-change-loop`, using the dev Supabase project and the P0-03 pipeline.

## Research first

- [ ] Cloudflare Workers Cron Triggers: syntax, minimum interval, local testing, limits.
- [ ] Triggering GitHub Actions from a Worker. Compare `repository_dispatch` with `workflow_dispatch` via the REST API, and a **GitHub App installation token** with a fine-grained PAT (security, expiry, scopes). Recommend one.
- [ ] Calling Supabase from a Worker: `@supabase/supabase-js` in Workers (compatibility flags?) vs plain PostgREST fetch, and secret-key handling via Worker secrets.
- [ ] GitHub Actions: checking out a specific commit, concurrency per site (`cancel-in-progress` semantics for rapid edits), minutes accounting.
- [ ] How the workflow reports status back (update `sites`/`site_releases` rows via Supabase with the secret key stored in the GitHub environment).

## Requirements

### Must

- Extend the P0-02 slice with a `sites` row (`live_release_id`, `live_commit_sha`, `changes_pending_since`, `last_build_status`) and a trigger on `services` that sets `changes_pending_since`.
- A minimal owner page in `apps/portal`, just for the spike: sign in with email OTP (dev project), list services for the owner's company, edit a name (EN/AR), and show build status.
- The api Worker scheduled handler:
  - finds sites with `changes_pending_since` older than 2 minutes and no build running;
  - marks them `queued`;
  - dispatches the workflow with `site`, `commit` and `reason`.
- Workflow `catalog-update` (spike version):
  1. checks out `live_commit_sha`;
  2. fetches the catalog;
  3. builds a snapshot;
  4. builds and uploads (P0-03);
  5. switches KV;
  6. writes the release row and clears pending;
  7. on failure, keeps the old release live and records `failed`.
- Measure end-to-end latency (save → new content served) over at least 5 runs.

### Must not

- The portal never calls GitHub or holds the secret key. Only the Worker and CI do.
- A failed build never takes the site down.

## Deliverables

- Spike code (migration additions, Worker cron, workflow, portal page).
- `docs/research/YYYY-MM-DD-P0-05-owner-change-loop.md`: latency median and max, minutes per rebuild, a monthly minute estimate for 30 sites, failure behavior, the recommended token approach.

## Acceptance criteria

1. Editing a service name in the portal shows the new name on the live test site. Latency is recorded for 5+ runs.
2. Three edits within 2 minutes result in **one** rebuild.
3. A forced build failure leaves the previous release serving. The portal shows the failure state.
4. The rebuild uses `live_commit_sha`. A newer design commit on `main` is **not** published (test by changing a design file on main before editing).
5. No secret appears in the portal bundle (grep the built assets) or in logs.
6. `pnpm verify` passes.

## Tests to write

- Unit: cron selection logic (debounce, skip running builds). Workflow input validation.
- pgTAP: the trigger sets pending only for the edited company's site.

## Out of scope

- Production-quality portal UI (P1-14), full workflows (P1-11).

## Stop and ask if

- Median latency exceeds 5 minutes, or the minute estimate exceeds the free GitHub tier by a lot. Propose alternatives, such as building in a Worker or partial builds.

## Handoff

- Research note, README status, and inputs for P1-05, P1-11 and P1-14.
