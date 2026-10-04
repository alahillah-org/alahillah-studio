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

## Results (2026-10-03)

Done on branch `basith/p0-05` ([pull request #14](https://github.com/alahillah-org/alahillah-studio/pull/14)). Details and evidence: [research note](../../research/2026-10-01-P0-05-owner-change-loop.md) section 8. Decision: [ADR-0013](../../adr/0013-catalog-update-dispatch-github-app.md) (GitHub App).

- **AC 1:** 5 portal edits went live on the test site (EN and AR). Save → visible: **median 3 min 29 s, max 4 min 8 s**. Breakdown: about 2.4 min debounce plus cron tick, about 8 s dispatch and queue, about 45 s build and upload, under 1.3 s switch.
- **AC 2:** three saves within 24 s produced exactly one rebuild (catalog version 11, nothing left pending).
- **AC 3:**
  - `P0_05_FORCE_FAIL=after-upload` failed the run after the upload; the previous release kept serving (`X-Release` unchanged);
  - the portal showed "The last website update failed…";
  - no retry until the next edit, which then recovered the site.
- **AC 4:** with a newer design commit at the branch head ("DESIGN V2…"), the rebuild built live commit `4bb7628`. The new design did not appear in EN or AR, and the test commit was reverted.
- **AC 5:** the portal bundle is clean (`check:bundle`, no `api.github.com`); the logs of all 16 spike runs are clean (scanner, no secret values, no emails).
- **AC 6:** `pnpm verify` passes; pgTAP 380 tests; `db:lint`, `db:advisors` clean.
- **Actions minutes:** 1.7 billed minutes per rebuild on average. For 30 sites that is about 510 catalog minutes a month at typical use (about 800 of the 2,000 free minutes with the developers' `validate` runs), and about 1,600–1,700 in total at heavy use.
- **Stop-and-ask:** not triggered (median 3.5 min under 5; minutes within the free tier).
- **Reviews:**
  - code-reviewer: 3 Major (hidden pipe failures, a failure after the switch recorded as "failed", retry loops), all fixed;
  - security-reviewer: no Critical or High; Medium fixed: actor and branch guards, a KV-only token for the switch, the build-loop guard, the owner email kept out of logs. M1 (secrets on the build runner) is accepted for the spike and goes to P1-11;
  - rtl-i18n-reviewer: 2 Major (Arabic line height, number grammar), fixed.
  - Final re-review of the changes after the runs (2026-10-04):
    - code-reviewer: 2 Major, fixed. A read-back that never matched after a successful write still recorded a live release as "failed" (now `--allow-unconfirmed`), and run 8's slow switch was the router's location, not the read-back (research note corrected);
    - security-reviewer: no Critical, High or Medium. Fixed: a pasted link is accepted only for the typed email (checked on a throwaway client), fake values in tests, runbook key handling. P1 items are in Follow-ups;
    - rtl-i18n-reviewer: no Major; error and hint wording for links fixed in EN and AR.
- **Incidents found by the runs, fixed:**
  - a demo password left on the shared test hostname (`--drop-gate`);
  - a KV REST read-back lagging up to about 60 s after a successful write (it now waits up to 60 s, and a read-back that never matches no longer fails the switch);
  - the hosted email template is editable only with custom SMTP, so the portal accepts the pasted sign-in link until codes exist.
- **Approved deviations:**
  - branch `basith/p0-05` instead of `spike/p0-05-owner-change-loop`;
  - a GitHub App instead of the spike-only personal token;
  - AC 4 tested on the spike branch instead of `main`;
  - repository secrets instead of environment secrets (ADR-0011);
  - sign-in by pasted link instead of a code (no custom SMTP);
  - the shared hostname's demo gate dropped;
  - the temporary `pull_request` registration triggers are removed (the workflows stay registered).
- **Not done here:** `activity_log` rows for portal edits (the table is P1-04's).

## Follow-ups

Found during P0-05 and deliberately not done here.

- **P1-11 (release workflows):**
  - prove a switch by what the router serves and drop the KV read-back from the job (it took about 60 s in run 2; P0-05's `catalog-update` already treats it as a warning);
  - plan for up to about a minute from a switch to "served" at any location: the router's 30 s pointer cache plus KV propagation (52 s at the runner's location in run 8);
  - a test that a catalog update keeps a demo's password and expiry (P0-05 drops them with `--drop-gate`; security re-review);
  - record whether the switch was confirmed (`"confirmed"` from `pointer.ts`) in the release metrics, so an unconfirmed switch that was also never served stands out (security re-review L2);
  - build in a job without secrets and publish from a second job (security M1);
  - one hostname and concurrency group per site, and remove `--drop-gate`;
  - version the catalog file (`catalogFormat`) for every reader;
  - require the dispatch App's bot in `catalog-update` on `main`, and refuse it in `publish`, `rollback` and `rebuild`;
  - consider caching the live commit's `node_modules`.
- **P1-05 (api Worker):**
  - adopt `apps/api/src/{github,catalog-updates,config}.ts` with `GITHUB_REF` = `main` and a production App or key at the launch gate;
  - a per-site build cap and an alert on repeated failures (security M4);
  - move the PostgREST RPC helper into the server-only factory of `@alahillah/data` (it exists in the Worker, the CI script and the seed script);
  - read the token mint's CPU time in Workers Logs.
- **P1-04 (schema):**
  - fold `sites` and `private.site_releases` into the full schema;
  - column-level select on `sites` for owners (security L3);
  - length caps on catalog text (L7);
  - `activity_log` rows for catalog edits.
- **P1-13 / P1-14 (email, portal):**
  - custom SMTP (Resend) for both projects before owners sign in with codes; the hosted template cannot be edited without it;
  - then remove the pasted-link fallback, restore `inputMode="numeric"` on the code field, and record the exception in `.claude/rules/portal.md` until then (it says "not a magic link");
  - until then: the default email is English only, and the dev project's Site URL is still `http://localhost:3000`, so an owner who opens the link instead of pasting it sends the session to that address (security re-review L5). Set the Site URL to the portal's address, or pass `emailRedirectTo` to a page that clears the URL fragment;
  - check that `VITE_API_URL` is a URL in the portal's build guard once something uses it;
  - Playwright in EN and AR at 360 and 1280 px;
  - a company switcher;
  - a warning when the Arabic field has no Arabic characters;
  - the approved fonts;
  - the brand's Arabic name in the title.
- **P1-01 (CI):** build the portal and run `pnpm --filter @alahillah/portal check:bundle` in `validate`.
- **P0-04 (May):**
  - the dev test hostname no longer has a demo password (P0-05 dropped it);
  - re-add it with `spike-demo-gate` (protect) when Part 2 resumes, but first stop the `alahillah-api-dev` cron or use another hostname: the next owner edit runs `catalog-update`, whose `--drop-gate` removes the password again;
  - `pointer.ts` now waits up to about 60 s for its read-back.
- **When P0-05 is closed:**
  - decide whether `alahillah-api-dev` keeps its cron (it keeps the free dev project awake) or blank its `GITHUB_APP_*` vars;
  - delete the App's private key if P1-05 will use a new App.
