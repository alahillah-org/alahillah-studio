# Publishing runbook: demo, publish, rollback, catalog update

Status: **from P1-11** (2026-10-11). Decisions: [ADR-0016](../adr/0016-release-workflows-before-the-launch-gate.md). Evidence: [P1-11 research note](../research/2026-10-11-P1-11-release-workflows.md). Plan §12, §18, §19. Secret names: [secrets-inventory.md](secrets-inventory.md).

Rules:

- **Everything goes through the workflows.** Nobody uploads a release, writes a KV pointer or edits `site_releases` from a laptop. Laptops hold no write token (ADR-0012).
- **Releases are write-once.** A release folder `sites/<slug>/<release>/` is never overwritten or deleted while a `site_releases` row names it. Rollback only moves a pointer.
- **A switch is proven by what the router serves**, not by a KV read-back. Allow up to about a minute before every Cloudflare location serves it (P0-03, P0-05).
- **Until the launch gate, use `target: dev`.** A `production` run stops at its first check: GitHub holds no production secret yet (ADR-0011).

## 1. How a release is built

Every workflow (except rollback) runs three jobs, so no secret ever reaches a runner that runs build code:

| Job       | Holds                    | Does                                                                                                                                                          |
| --------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `prepare` | Supabase key, R2 key     | Checks the actor and inputs, plans the hosts (`scripts/release/plan.ts`), reads the catalog, downloads the photos the site shows, pulls cached image variants |
| `build`   | nothing (no token)       | `.github/actions/build-site`: snapshot, image variants, static export, export gate, secrets scan; screenshots                                                 |
| `publish` | R2, KV and Supabase keys | Checks the build again, uploads (write-once, file manifest in the marker), pushes new image variants, switches KV, waits until served, records the release    |

The tools are in `scripts/release/` (one CLI per step, each with `--dry-run` where it writes). `pnpm --filter @alahillah/release test` runs their tests, including a full dry run of a demo.

## 2. Demo (automatic on a branch push)

1. Work on a branch (`site/<slug>`), edit in the studio, commit and push. Any push that changes `sites/<slug>/**` starts **Actions → demo**.
2. The demo is served at `https://<slug>.a-hillah.com/` for 14 days (the router answers 410 after that). A demo password set earlier is kept, and the run then checks only the `X-Release` header of the password page. Setting a password on a demo host is a P1-12 follow-up: `spike-demo-gate` still targets the old P0-03 test hostname.
3. Open a pull request. The next push (or a re-run of the latest demo run) posts the link as a comment on it and keeps updating that one comment.
4. Each demo run saves `demo-shots-<slug>` (EN and AR, 360 and 1280 px) for 14 days. Publish compares against them.

Each changed site is its own matrix leg, with its own release id. A failing `prepare` leg holds back every site's build in that push, because a job waits for all legs of the job before it. Push again once the failing site is fixed. Slugs `www`, `api`, `mail`, `admin`, `portal`, `studio` and the other names in `scripts/release/changed-sites.ts`, and any slug starting with `live-`, are refused: they are, or will be, our own hosts on the preview domain.

**Rebuild or renew a demo by hand.** Use this after a setting changes (for example demo forms turned on), or to start a fresh 14-day link without changing the design.

1. Open **Actions → demo → Run workflow**, or run `gh workflow run demo.yml --ref <branch> -f sites="demo-cleaning demo-services"`.
2. Choose the branch to build from: `main` for the merged design.
3. Enter the site slugs, separated by spaces.

Each name gets the same checks as a changed folder. A name that isn't a site folder with a `site.json` fails the run.

Forms on demos stay off (they render disabled) until [workers.md](workers.md) section 3.1 step 0 is recorded. Then set the repository variable: `gh variable set DEMO_FORMS_ENABLED --body true`, and record the preview widget's site key in `scripts/release/turnstile-site-keys.json` (`"preview"`).

**Since 2026-10-14, demo forms are on for internal test demos only** ([secrets-inventory.md](secrets-inventory.md) section 3b). The variable applies to every demo built after it is set, on any branch and for any site, so:

- **Inside the team only:** a demo built or renewed while `DEMO_FORMS_ENABLED=true` has working forms. Keep its link inside the team.
- **Before sending a demo link to a prospect or customer:** either meet the step 0 precondition properly (the environment move, P1-16), or remove the variable (`gh variable delete DEMO_FORMS_ENABLED`) and rebuild that demo so its forms are off.
- **Removing the variable also turns off alahillah.com's forms** at its next publish or catalog update: the site is served from dev until the launch gate ([ADR-0020](../adr/0020-alahillah-com-served-from-dev-before-the-gate.md)). Turn it back on and republish, or accept a site without forms.

## 3. Publish (by hand, from main)

Before you start:

- The pull request is merged to `main`. `site.json` has `status` `approved` (or `live`), a `companyId`, and Arabic `ready` with `reviewed: true` (plan §18.3).
- Production only: `domains.production` and `domains.canonical` are set, the domains are onboarded ([domain-onboarding.md](domain-onboarding.md)), and `domains.turnstileGroup` names a widget group whose site key is in `scripts/release/turnstile-site-keys.json`.

Steps:

1. GitHub → **Actions** → **publish** → **Run workflow**.
2. **Use workflow from:** `main`. **site:** the slug. **note:** who approved what and when, for example `Approved by Ahmed (owner) by email 2026-10-11, demo 20261010T…`. **target:** `dev` until the launch gate.
3. **Run workflow.** Open the run. It fails early, with the reason in red, when:
   - the design doesn't validate;
   - Arabic isn't reviewed, or the site isn't approved;
   - the company in `site.json` isn't the site's company in the database;
   - a domain isn't set up;
   - forms have no Turnstile group.
4. Read the summary of the **publish** job:
   - the hosts that were switched;
   - "Switch → served" in seconds;
   - the files checked byte for byte;
   - the publish number.

   If the **build** job shows a "pages differ from the latest demo" warning, download **screenshot-report**, open `index.html` and look at each difference. The publish has already gone ahead: roll back (section 4) if the difference is wrong.

5. The **tag** job tags the commit `site/<slug>/v<N>` (dev rehearsals: `site/<slug>-dev/v<N>`).
6. In dev the site is served at `https://live-<slug>.a-hillah.com/`. A site with `domains.servedFromDev: true` (only `sites/alahillah`, [ADR-0020](../adr/0020-alahillah-com-served-from-dev-before-the-gate.md)) is also switched on its own domains; see [alahillah-go-live.md](alahillah-go-live.md).

## 4. Rollback (by hand, from main)

1. **Actions** → **rollback** → **Run workflow** from `main`. **site:** the slug. **release:** empty for the release before the live one, or a release id from the history (an earlier publish's summary, or the `release_history` RPC). **note:** why. **target:** as for publish.
2. The run reads the release's completion marker. A release without one never finished uploading and is refused. So are releases uploaded before P1-11, which have no file manifest.
3. It switches every site hostname (redirect hosts stay as they are) and waits until the router serves the release. Then it fetches every file and compares its SHA-256 with the marker, and records the rollback.
4. The live design commit moves with the rollback, so the next catalog update rebuilds the design that is now live. If the release you went back to was built from an older catalog, the site is marked pending again: about 2 minutes later the cron rebuilds that design with the owner's current services, so no owner edit is lost. To keep the old catalog on screen (a bad catalog change), fix or undo the services first.

## 5. Catalog update (automatic)

The api Worker's cron starts it about 2 minutes after an owner's last change (plan §18.4) with the site's live commit. To run one by hand: **Actions** → **catalog-update** → **Run workflow** from `main`, with **site**, **commit** (the site's `live_commit_sha`, 40 characters) and **reason** `manual`.

- It refuses any commit that is not the site's live commit or not on `main`, and it builds that commit's design and renderer. Newer design work on `main` is never published this way.
- **Before the first catalog update of a site, publish it once with this workflow.** Live commits published before P1-11 can't be built by it.

## 6. When something fails

| What you see                                                     | What it means                                                                        | What to do                                                                                                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A run fails before **Switch**                                    | Nothing changed for visitors. Catalog updates mark the site `failed` (portal banner) | Read the red error, fix, run again. A catalog update retries by itself after the owner's next edit                                                        |
| `the switch happened but a later step failed: <release> IS LIVE` | Visitors see the new release, but it may not be recorded                             | Open the site. If it is right, re-run only the failed job. If it is wrong, roll back                                                                      |
| `not served after 180s`                                          | The router didn't answer with the release within 3 minutes                           | Check `https://<host>/<locale>/` and its `X-Release` header. Check the dev router's route and DNS (section 7). A catalog update still records the release |
| `content differs` from verify-release                            | The router serves different bytes than the release marker lists                      | Stop. Roll back to the previous release, then investigate R2 (the R2 token can write; the bucket lock limits that)                                        |
| `<release> already has objects; refusing to overwrite`           | A re-run tried to reuse a release id                                                 | Re-run the whole workflow (a new attempt gets a new release id), not a single job                                                                         |
| `the design references photos the company doesn't have`          | A section shows a removed photo, or one of another company                           | Pick another photo in the studio and push again                                                                                                           |
| `site.json companyId is not the company of <slug>`               | The design names another company than the database                                   | Fix `companyId` in `site.json` (studio site settings), never the database                                                                                 |
| Failures in a row                                                | The api Worker's daily job logs an `alert_catalog_update` per site failing 3 times   | Look at the latest catalog-update run for the site                                                                                                        |

Every failure is also an event in `private.site_release_events` (`kind = 'failed'`). GitHub e-mails the person who started a run. Cron runs are started by the dispatch App's bot, which has no inbox, so a failed catalog update also opens an issue "Website update failing: `<slug>`", or adds a comment to the open one. Everyone watching the repository is notified. Close the issue once updates succeed again.

## 7. Setup and rehearsal in the development account (before the launch gate)

Done once by a developer. Steps 1 and 2 are in the Cloudflare dashboard, account **Al Ahillah Dev**.

1. **Wildcard DNS for demos (P0-04).** **Websites** → `a-hillah.com` → **DNS** → **Records** → **Add record**:
   - **Type** `A`, **Name** `*`, **IPv4 address** `192.0.2.1`, **Proxy status** Proxied (orange cloud), **TTL** Auto;
   - **Save**.

   Never add a record for a single demo name: an exact record switches the wildcard off for that name.

2. **Bucket lock on the dev bucket (ADR-0016).** **R2 Object Storage** → `alahillah-sites-dev` → **Settings** → **Bucket lock rules** → **Add rule**:
   - **Rule name** `sites-7-days`, **Prefix** `sites/`, **Retention** Age, 7 days;
   - **Save**.
3. **Deploy the dev router with its route.** **Actions** → **spike-deploy-router** → **Run workflow** (replaced by **deploy-router** in P1-12, which deploys the dev router after every `validate` on `main`; docs/runbooks/workers.md section 9.3). The deploy token needs **Workers Routes Edit** on `a-hillah.com` besides its Workers permission. If the deploy says the route can't be created, add that permission to the token (**My Profile** → **API Tokens**), then run it again.
4. **Rehearse.** These steps cover acceptance criteria 1–5:
   1. Push a change to `sites/p0-05-test/` on a branch with a pull request. Check the comment, `https://p0-05-test.a-hillah.com/en/` and `/ar/`.
   2. Merge. Set `status` to `approved` and `companyId` to the dev company's id; the demo run's "Read the catalog" step prints it.
   3. Publish with `target: dev` and a note.
   4. Roll back.
   5. Push a newer design to `main` without publishing it, edit a service in the portal, and check that the catalog update built the live commit.
   6. Run `gh variable set RELEASE_FORCE_FAIL --body after-upload`, edit a service, and check that the live site is unchanged and shows `failed`.
   7. Run `gh variable delete RELEASE_FORCE_FAIL`.

## 8. At the launch gate (production)

In order, after the GitHub steps in [environments.md](environments.md) section 7:

1. Create `alahillah-sites` (location hint `weur`) with an Age bucket lock of **90 days** on `sites/`.
2. Create the KV namespace `alahillah-routes` and put its id in `scripts/release/targets.ts`.
3. Create the tokens named in [secrets-inventory.md](secrets-inventory.md) (`CF_TOKEN_PUBLISH_KV`, `R2_SITES_*`, `CF_TOKEN_DOMAINS_READ`, `SUPABASE_SECRET_KEY`) and store them in the `production` environment.
4. Add `environment: production` to every job that reads a production secret:
   - `publish.yml`: `prepare` and `publish`;
   - `catalog-update.yml`: `prepare`, `publish` and `failed`;
   - `rollback.yml`: `rollback`.

   **Never store a production secret as a repository secret.** Any branch push can change a workflow and read repository secrets. Only an environment limited to `main` keeps them out of reach.

5. Record each production widget's site key in `scripts/release/turnstile-site-keys.json`.
6. Rehearse one publish and one rollback on a test domain, then record the result here.

## 9. Trust boundaries to keep in mind

- **Dev outputs are not trusted inputs.** The dev bucket's image cache and release markers can be written by branch code, because `demo.yml` runs branch code. A dev publish or rollback is a rehearsal and never feeds production. Production has its own bucket, which only `main` writes (ADR-0016).
- **The screenshot baseline is the newest demo of the site from any branch, not necessarily the approved one.** The control is the approval note: name the demo that was approved in it.
- **`queue: max` is documented by GitHub but not yet known to actionlint (1.7.12).** At job level, as in the `demo.yml` matrix, it is proven only by the first demo run. If GitHub rejects it there, remove that one line: the group still serializes the runs.
