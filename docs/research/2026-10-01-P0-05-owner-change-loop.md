# P0-05 research: owner change → live site loop (cron, dispatch, status, portal)

Date: 2026-10-01 · Prompt: [P0-05](../prompts/phase-0/P0-05-spike-owner-change-loop.md) · Decisions it builds on: [ADR-0006](../adr/0006-owners-edit-data-not-design.md), [ADR-0011](../adr/0011-github-free-until-launch.md), [ADR-0012](../adr/0012-cloudflare-prod-and-dev-accounts.md) · Earlier evidence: [P0-02](2026-09-30-P0-02-supabase-security.md) (RLS conventions, OTP, keys), [P0-03](2026-10-01-P0-03-static-release-pipeline.md) (export, upload, KV pointer, Actions facts; not repeated here).

Installed: hono 4.13.11, wrangler 4.143.0 (workerd 1.20260926.1), TypeScript 6.0.3, vitest 5.0.2, supabase CLI 2.118.0, Node 24.21.0, `gh` 2.101.0.

Method: three parallel research passes (Workers cron and Supabase from a Worker; GitHub dispatch, credentials and Actions; Supabase portal and CI). Source tags: **[CF]** developers.cloudflare.com with the page's "Last updated" date; **[GH]** docs.github.com or github.blog, seen 2026-10-01; **[SB]** supabase.com/docs, seen 2026-10-01 (most pages show no date); **[W]** installed wrangler 4.143.0 (`wrangler-dist/cli.js`, `cli.d.ts`); **[CLI]** `supabase/cli` source at tag v2.118.0; **[AUTH]** `supabase/auth` source on `master`; **[T]** scratch experiments outside the repo (supabase-js 2.117.2 in workerd through `createTestHarness`, Vite builds, Node WebCrypto); **[live]** read-only `gh api`/`curl` calls against GitHub. Nothing hosted was written; no secret was read. Items marked **unverified** could not be confirmed in a primary source or by experiment.

## Summary

1. **Cron.** `* * * * *` under `env.dev.triggers.crons` only (top-level `triggers` would be inherited by every environment). Workers Free: 5 cron triggers per account, **10 ms CPU** and 50 subrequests per invocation; waiting on `fetch` is not CPU. Overlap, skipped and duplicate ticks are **not documented**, so the claim of due sites is atomic in SQL and a missed tick heals on the next one.
2. **Supabase from the Worker: plain `fetch`**, `apikey: sb_secret_…` only, an explicit non-browser `User-Agent`, and `POST /rest/v1/rpc/<fn>`. supabase-js works in Workers but adds about 740 KiB and nothing the cron needs.
3. **Trigger: `workflow_dispatch`** through REST with `X-GitHub-Api-Version: 2026-03-10`, which always returns 200 with the run id. `repository_dispatch` needs Contents write (push rights, and no rulesets on Free) and runs only on `main`.
4. **Credential: a GitHub App** (org-owned, `Actions: write` on this repository only), with an installation token minted in the Worker per tick and down-scoped to one repository and `{"actions":"write"}`. A fine-grained PAT has the same powers but belongs to a person and cannot be told apart from them. Polling from a scheduled workflow instead costs at least 8,640 billed minutes a month at the 5-minute minimum: rejected.
5. **Workflow.** Validate inputs, check that `commit` equals `sites.live_commit_sha` **and** is reachable from the dispatched ref (compare API), then build the design and renderer **at that commit** while the release tooling comes from the workflow's own ref. `concurrency` with `cancel-in-progress: false`: a newer pending run replaces an older pending one, which then never starts.
6. **Status.** A monotonically increasing `catalog_version` bumped by the trigger, read in the same statement as the catalog, decides whether pending can be cleared after a build. Timestamps alone can lose an edit that commits during a build (section 5).
7. **Portal.** `@supabase/supabase-js` 2.117.2 (MIT, 56.5 kB gzip in a Vite build), email code sign-in, `signOut({ scope: 'local' })`, poll the `sites` row every few seconds (no Realtime).
8. **Dev project from CI.** `supabase db push --db-url` against the **session pooler** (port 5432) with `PGPASSWORD`; never `--include-seed`; never `supabase link` (it reads the project's secret key). Create the owner once with the Admin API (`email_confirm: true`).
9. **Results (section 8).** Save → served: **median 3 min 29 s, max 4 min 8 s** over 5 runs, about 60–70 % of it the deliberate 2-minute debounce plus the cron tick. **1.7 billed minutes per rebuild** on average: about 510 catalog minutes a month for 30 sites at typical use, about 800 of the 2,000 free minutes with the developers' `validate` runs. Three quick edits gave one rebuild; a forced failure kept the old release; a newer design commit was not published; no secret in the bundle or logs. Two production lessons: a KV switch can take up to about a minute to show, both in the REST read-back (about 60 s, run 2) and in what the router serves at one location (52 s, run 8), so P1-11 should prove a switch by what the router serves and plan for that minute; and hosted Supabase sends only a sign-in link until custom SMTP exists (codes need Resend first).

## 1. Cloudflare Workers Cron Triggers

- **Syntax and limits.** Five fields, UTC; minimum interval one minute (`* * * * *`; the docs show `*/3` and `*/30` but never `*/1`, so don't rely on it). Free: **5 cron triggers per account** (Paid 250). Adding or changing a trigger "may take several minutes (up to 15 minutes)" to propagate; the Cron Events history can lag 30 minutes for a new Worker. [CF `workers/configuration/cron-triggers/`, Sep 4 2026; `workers/platform/limits/`, Sep 5 2026]
- **Per invocation on Free:** CPU 10 ms ("waiting on fetch, KV or database calls does not count"), wall time 15 minutes, 50 subrequests (each redirect counts), startup 1 s. The runtime waits for the promise `scheduled()` returns; `ctx.waitUntil` only matters for side tasks. [CF limits; `workers/runtime-apis/handlers/scheduled/`, Sep 4 2026] Budget per tick: 1 claim RPC, 1 App token mint, then 2 calls per due site (dispatch, record), so up to about 20 sites per tick with margin.
- **Semantics: not documented.** Neither page says whether invocations can overlap, are retried, or can be skipped. Secondary sources report dropped firings and no retries (runhooks.app, Jul 13 2026; dev.to/aulvem, Jul 25 2026; weaker, older: a 2023 Discord archive reports double firing). `ScheduledController.noRetry()` exists in the generated types but its retry behaviour is undocumented. **Design consequence:** claim with `for update skip locked` and a status guard, so two overlapping ticks never dispatch the same site, and keep everything pull-based so a skipped tick costs one minute.
- **Logs.** Workers Logs on Free: 200,000 events/day, 3-day retention; a per-minute cron is 1,440 invocation logs a day. Every `console.log` is persisted while `observability.enabled` is on. [CF `workers/observability/logs/workers-logs/`, Sep 30 2026] Whether cron invocations count against the 100,000 requests/day cap: **unverified**.
- **Export shape.** `export default { fetch: app.fetch, async scheduled(controller, env, ctx) {…} } satisfies ExportedHandler<Env>` typechecks with Hono 4.13.11 and the generated types (`ScheduledController = { scheduledTime; cron; noRetry() }`) [T]. Hono documents the same shape (hono.dev, Cloudflare Workers guide).
- **Config and deploy.** `triggers` is an inheritable key ([W] `cli.js` `inheritable(…"triggers"…)`; [CF] `workers/wrangler/configuration/`, Sep 30 2026), so it goes under `env.dev` only and the future production `alahillah-api` gets no schedule by accident. `wrangler deploy` replaces all schedules with `PUT …/workers/scripts/{name}/schedules` ([W]); that endpoint needs "Workers Scripts Write", which the permissions page lists as the new name of the legacy "Workers Scripts Edit" that `CF_DEV_API_TOKEN` holds (same description; equivalence **inferred**, confirmed on the first deploy). [CF `fundamentals/api/reference/permissions/`, Oct 1 2026]
- **Secrets survive deploys**: "Secrets are never deleted by a deployment" [CF `workers/wrangler/commands/workers/`, Sep 22 2026]. Plain vars set in the dashboard are deleted unless `keep_vars`, so non-secret values (`SUPABASE_URL`, repository, workflow, ref) live in `env.dev.vars` in git. `secrets.required` makes a first deploy fail before a human can set the secrets ([W] `addRequiredSecretsInheritBindings`), so the code declares the secret names in a type instead.
- **Local testing.** `wrangler dev` always enables trigger handlers; fire one with `GET /cdn-cgi/local/scheduled?cron=*+*+*+*+*` (`/cdn-cgi/handler/scheduled` is rewritten to it; `--test-scheduled` only adds the legacy `/__scheduled`). `createTestHarness` exposes `getWorker().scheduled({ cron, scheduledTime })` → `{ outcome, noRetry }` [W `cli.d.ts`; CF `workers/wrangler/api/`, Sep 28 2026] but cannot inject `fetch`, so the tick logic is a pure function with injected `fetch` and clock, tested with plain Vitest (P0-03 section 3: the Cloudflare Vitest plugin does not support Vitest 5).

## 2. Calling Supabase from the Worker

- **supabase-js 2.117.2** (MIT, published 2026-09-25, five sub-packages pinned at the same version, no advisories) runs in workerd without flags (`nodejs_compat` is on by default from compatibility date 2026-08-04 anyway) [T; CF `workers/configuration/compatibility-flags/`, Sep 18 2026]. A 10-line Worker bundles to 741.53 KiB (145.42 KiB gzip) versus 0.35 KiB with plain `fetch` [T]. It sends the secret key as both `apikey` and `Authorization: Bearer` [T].
- **Plain fetch** (chosen): `POST {SUPABASE_URL}/rest/v1/rpc/<fn>` with `apikey: <sb_secret_…>`, `Content-Type: application/json`, a JSON object of named arguments. Secret keys go "on the `apikey` header, not on `Authorization: Bearer`" because they are not JWTs; a key in `Authorization` is accepted only when it equals `apikey` (discussion #29260). The key maps to `service_role` (BYPASSRLS), but **grants still apply**, so each RPC needs `grant execute … to service_role`. [SB `guides/api/api-keys`]
- **Browser check.** "A secret key doesn't work in a browser. Supabase matches on the `User-Agent` header and returns HTTP 401." The exact rule is undocumented, and a Worker's default User-Agent in production is **unverified**, so the Worker sends `User-Agent: alahillah-api` explicitly and never forwards a visitor's.
- **Errors** are JSON `{code, message, details, hint}`: `42501` → 403, `P0001` → 400, `PGRST202` function not in the schema cache, `PGRST106` schema not exposed, `PGRST000`–`003` → 503/504; gateway rejections have their own shape (`{"message":"Invalid API key"}`). [docs.postgrest.org errors] **No retries:** postgrest-js retries only GET/HEAD/OPTIONS, despite the Supabase page saying RPCs are retried (code read [T]; code wins).
- **Secret handling.** One named key per backend component (`api-worker-dev` for this Worker, `ci` for GitHub Actions). Never log the key, headers, `env` or a request's init; log status, PostgREST code and duration only.

## 3. Starting `catalog-update` from the Worker

### 3.1 `workflow_dispatch` vs `repository_dispatch`

|                         | `workflow_dispatch` (chosen)                                                                                              | `repository_dispatch`                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Permission              | **Actions: write**                                                                                                        | **Contents: write** (can push code; no rulesets on Free, ADR-0011) |
| Which ref runs          | Any branch or tag in `ref` (not a SHA: "The reference can be a branch or tag name"); file must exist at that ref          | Default branch only                                                |
| Inputs                  | Typed, at most 25 properties, 65,535 characters                                                                           | `client_payload`: 10 top-level properties, < 64 KB                 |
| Response                | API version `2026-03-10`: always 200 `{workflow_run_id, run_url, html_url}` (2022-11-28: 204 unless `return_run_details`) | 204, no run id                                                     |
| Usable before the merge | Yes, with the temporary `pull_request` registration trick from P0-03                                                      | No                                                                 |

Sources: [GH] `rest/actions/workflows` and the OpenAPI description; `rest/about-the-rest-api/breaking-changes`; changelog 2026-02-19 "workflow dispatch API now returns run ids"; `rest/repos/repos`; `actions/reference/workflows-and-actions/events-that-trigger-workflows`. `gh api /versions` → `["2026-03-10","2022-11-28"]`; an unsupported version is refused with 400 [live]. **`User-Agent` is mandatory**: a request without it got 403 [live]. 401 = bad or expired token, 404 = no access or no such workflow at that ref (private repositories answer 404, not 403), 422 = validation (bad ref, missing `workflow_dispatch` trigger, bad input). Treat 401/404/422 as "alert a human", not "retry forever". The commit to build is an **input**, never the `ref`.

### 3.2 Fine-grained PAT vs GitHub App installation token

|                            | Fine-grained PAT                                                                                                                                                                    | GitHub App installation token (recommended)                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Owner                      | A person; "will become inactive if the user loses access"                                                                                                                           | The organization; no personal owner                                                                                                       |
| Lifetime                   | Up to the org's maximum (default 366 days); runbook caps the spike token at 30 days                                                                                                 | Token 1 hour; JWT at most 10 minutes; **private keys never expire** (up to 25 per App, so rotation has no downtime)                       |
| Scope                      | One repository, Actions: write                                                                                                                                                      | App granted Actions: write on one repository; each token can be down-scoped further (`repositories`, `permissions`) at mint time          |
| What Actions: write allows | Dispatch any `workflow_dispatch` workflow on any ref; cancel, re-run, delete runs and logs; enable/disable workflows; delete artifacts and caches; set the OIDC `sub` customisation | Same powers                                                                                                                               |
| Actor in runs              | The person: indistinguishable from them                                                                                                                                             | `<app-slug>[bot]` in `github.actor` and `github.triggering_actor` (bot user id ≠ App id; read it with `gh api /users/<slug>%5Bbot%5D`)    |
| Rate limit                 | Shares the owner's 5,000/hour                                                                                                                                                       | At least 5,000/hour per installation                                                                                                      |
| Leak blast radius          | Until revoked or expired; usable from anywhere                                                                                                                                      | The token for 1 hour; the private key until removed ("grants access to every account that the app is installed on": keep the App private) |

Sources: [GH] `authentication/…/managing-your-personal-access-tokens`; `organizations/managing-programmatic-access-to-your-organization/*`; `rest/authentication/permissions-required-for-github-apps` (Actions table); `apps/creating-github-apps/authenticating-with-a-github-app/*`; `best-practices-for-creating-a-github-app`; `actions/reference/workflows-and-actions/contexts`. Live evidence of the bot actor: `microsoft/vscode` run 36828829584 (`workflow_dispatch`, actor and triggering actor `vs-code-engineering[bot]`) [live].

**Guards this enables:** `catalog-update` can require `github.actor_id` to be the bot; `publish`, `rollback` and `rebuild` can refuse it and require `github.ref == 'refs/heads/main'`. These bind the credential, not people: until the launch gate any writer can edit a workflow on a branch and dispatch it themselves, so the real boundary for production secrets stays the `production` environment's branch policy (ADR-0011).

### 3.3 Minting an installation token in a Worker

- JWT: header `{"alg":"RS256","typ":"JWT"}`; claims `iat` = now − 60 s, `exp` ≤ now + 10 min, `iss` = the App's **client ID** ("use of the client ID is recommended"; the App ID also works). [GH `…/generating-a-json-web-token-jwt-for-a-github-app`]
- GitHub issues **PKCS#1** keys (`BEGIN RSA PRIVATE KEY`); `crypto.subtle.importKey("pkcs8", …, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" })` rejects them (`DataError: Invalid keyData` in Node 24 [T]). Convert once: `openssl pkcs8 -topk8 -inform PEM -in key.pem -outform PEM -nocrypt -out key-pkcs8.pem`. A JWT signed that way verified with Node's `crypto.verify` [T]. Cloudflare's WebCrypto page lists RSASSA-PKCS1-v1_5 import and sign [CF `workers/runtime-apis/web-crypto/`, Sep 30 2026]; workerd itself was not exercised (esbuild crashed in the sandbox): **unverified until the dev Worker runs it**.
- `POST /app/installations/{installation_id}/access_tokens` (Bearer JWT), body `{"repositories":["alahillah-studio"],"permissions":{"actions":"write"}}` → 201 with the token, its `permissions` and `repositories` (check both). The installation id and client ID are plain vars (no lookup per tick). Revoke early with `DELETE /installation/token`.
- **Token format changes:** since 2026-04-27 installation tokens are rolling out as stateless `ghs_<APPID>_<JWT>` strings of about 520 characters; never check their length. [GH changelog 2026-04-24, 2026-05-15]
- **CPU:** the RSA-2048 signature's CPU cost against the 10 ms Free limit is **unmeasured**; the Worker mints a token only on ticks with a due site, and the spike measures it. A Worker variable is at most 5 KB; a PKCS#8 PEM is about 1.7 KB.
- Runs started with an App token or a PAT start normally (only `GITHUB_TOKEN`-triggered events are suppressed). [GH `actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow`]

### 3.4 Rejected: a scheduled workflow that polls Supabase

It needs no GitHub credential in the Worker (`GITHUB_TOKEN` can dispatch), but the minimum `schedule` interval is 5 minutes, runs "may be delayed" and "some queued jobs may be dropped" under load, and it only runs on `main`. Each run bills at least one minute: every 5 minutes = **8,640 billed minutes a month** (4.3× the 2,000 free), every 30 minutes = 1,440. Viable only at 30 minutes or slower, which contradicts "within minutes". [GH events-that-trigger-workflows; billing docs]

## 4. GitHub Actions mechanics

- **Checkout a commit.** `actions/checkout` v7.0.1 accepts a SHA in `ref` and fetches just that commit with the default `fetch-depth: 1`, so checkout proves nothing about where the commit came from. **Verify before running anything from that tree** (its scripts would run with secrets): `^[0-9a-f]{40}$`, equality with `sites.live_commit_sha`, then `gh api repos/{repo}/compare/{commit}...{head} --jq .status` ∈ {`ahead`, `identical`} (needs only `contents: read`; tested live: an older `main` commit → `ahead`, `main...main` → `identical`, reversed → `behind`, unknown SHA → 404). Production compares against `main`, the spike against the dispatched branch head. [GH checkout `action.yml`, `src/ref-helper.ts` at v7.0.1; OpenAPI compare statuses; live]
- **Concurrency.** With the default queue, "any existing pending job or workflow run in the same group is canceled and replaced": one running, at most one pending; a cancelled pending run never starts, so no step records anything (the database must recover a stale "queued"). Group names are repository-wide and case-insensitive; **unverified** whether a pending run of another workflow in the same group (P0-03's `spike-release`/`spike-rollback` share `spike-test-hostname`) is replaced the same way (inferred: yes). `queue: max` (changelog 2026-05-07) allows up to 100 pending runs FIFO; not needed when the database already allows one dispatch per site at a time. [GH `…/control-workflow-concurrency`, workflow syntax, limits]
- **`cancel-in-progress: true`** re-evaluates `if:` so `always()`/`cancelled()` steps still run; SIGINT, SIGTERM after 7.5 s, kill 2.5 s later. A cancel mid-upload leaves a partial prefix (safe: the marker and KV switch come last). Keep `false` and record `cancelled()` as a failure. [GH `…/workflow-cancellation`]
- **Billing** unchanged: 2,000 minutes/month for a Free organization's private repositories, each job rounded up to the whole minute, blocked at the quota without a payment method ($0.006/min Linux 2-core beyond). [GH billing docs]
- **Queue time:** no official figure. Measured on this repository today: job `created_at` → `started_at` median 3 s, maximum 6 s over 13 jobs; 1–4 s for the 4 `workflow_dispatch` runs [live]. P0-05 records it per run.
- **Repository variables** work on this Free private repository (`GET …/actions/variables` → 200, `total_count: 0` [live]); `gh variable set NAME --body value`, read as `${{ vars.NAME }}`; plaintext, never secrets. Used as the spike's forced-failure switch.

## 5. Status model: why a version counter

Goal: never lose an owner's edit, never publish twice for one burst of edits, never take the site down on failure.

- The trigger on `services` bumps `sites.catalog_version`, sets `last_change_at = now()` and sets `changes_pending_since` if it is empty, **in the owner's transaction**.
- The workflow reads the catalog **and** `catalog_version` in **one SQL statement** (one snapshot), so it sees either the edit and its version bump, or neither.
- After the switch, `finish` stores `live_catalog_version` and clears `changes_pending_since` **only if `catalog_version` still equals the version it built**. An edit committed during the build leaves the site pending, and the next tick rebuilds it after the debounce.
- A timestamp marker fails here: `now()` is the transaction **start** time, so an edit whose transaction began before the build's read but committed after it carries an older timestamp than the last change the build saw, and clearing "pending where last change ≤ what I read" would drop it.
- Debounce uses `last_change_at` (idle for 2 minutes, plan §18.4). A **10-minute maximum wait** from `changes_pending_since` stops a long editing session from postponing the update forever.
- A failed build is retried only when a newer version exists (`catalog_version > build_catalog_version`), so a broken build does not burn a run every two minutes. A `queued` or `building` row untouched for 20 minutes (a cancelled pending run, a dead runner) is claimable again.

## 6. Portal (spike page)

- `@supabase/supabase-js` **2.117.2**: MIT, `engines.node >=22`, published 2026-09-25 (older than pnpm's 1-day limit), auth in `@supabase/auth-js` 2.117.2, `npm audit` clean, no advisories. Publishable keys (`sb_publishable_…`) are sent in `apikey` and documented as "safe to expose online". Vite 8.3.1 build with createClient + OTP + one update: **216.8 kB minified, 56.5 kB gzip** (Realtime, Storage and Functions are instantiated, so not tree-shaken). [npm; T; SB `guides/api/api-keys`, `guides/auth/auth-email-passwordless`]
- API (compiled against the 2.117.2 types [T]): `signInWithOtp({ email, options: { shouldCreateUser: false } })`; `verifyOtp({ email, token, type: 'email' })` (`EmailOtpType` ends in `(string & {})`, so a typo compiles: use a constant); `onAuthStateChange` returns a subscription to unsubscribe (StrictMode double-mounts; first event `INITIAL_SESSION`); **`signOut()` defaults to `global`**: use `{ scope: 'local' }`; `.update(...).eq('id', id).select()` returns the changed rows, and zero rows means RLS hid the row.
- OTP errors (`AuthApiError.code`) [AUTH `internal/api/{otp,verify,mail,errors}.go`; SB `guides/auth/debugging/error-codes`, `guides/auth/rate-limits`]:

  | Step   | Code                                                                         | UI                                                                                                        |
  | ------ | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
  | send   | 422 `otp_disabled` (unknown email, `shouldCreateUser: false`)                | Same "enter your code" screen (don't reveal registration)                                                 |
  | send   | 429 `over_email_send_rate_limit` (60 s per user, or the built-in 2 per hour) | "Wait before asking for a new code"; 60 s resend cooldown                                                 |
  | send   | 400 `email_address_not_authorized`, `email_address_invalid`                  | Generic "could not send"; hosted built-in SMTP sends only to org members and refuses example/test domains |
  | verify | 403 `otp_expired` (wrong, expired or unknown all look alike)                 | One message plus "send a new code"                                                                        |
  | any    | 429 `over_request_rate_limit`                                                | "Too many attempts, try again shortly"                                                                    |

  Don't hard-code 6 digits (6–10 allowed); trim and use `inputMode="numeric"`.

- **Status display: polling** `sites` every 5 s while the page is visible. Realtime would need the table in the `supabase_realtime` publication, a socket per owner and its own tests; nothing here needs push latency. [SB `guides/realtime/postgres-changes`, `guides/realtime/limits`]

## 7. Dev project setup from CI

- **Migrations:** `pnpm exec supabase db push --db-url "postgresql://postgres.<ref>@<pooler-host>:5432/postgres" --yes` with `PGPASSWORD` from a secret (the parser falls back to `PGPASSWORD`, so no percent-encoding). The direct host `db.<ref>.supabase.co` is IPv6-only without the IPv4 add-on, and GitHub-hosted runners have no IPv6 (community evidence only: actions/runner-images#668, supabase discussion #20955). The pooler host cannot be derived from the region ("Copy the host from the Connect dialog"), so a human records it once. `--dry-run` connects and lists what it would push. **Never `--include-seed`** (`supabase/seed.sql` inserts local-only fake users). [CLI `apps/cli/src/commands/db/push/*`, `command-internal/db-config.{layer,parse}.ts`; SB `guides/database/connecting-to-postgres`]
- **Not `supabase link` in CI:** it calls `GET /v1/projects/{ref}/api-keys?reveal=true`, which reads the project's secret key, and writes `supabase/.temp/*` [CLI `commands/link/SIDE_EFFECTS.md`]. That is why runbook §6.2 keeps the CLI logged out on laptops; `--db-url` needs no access token at all.
- **Owner user:** `POST /auth/v1/admin/users` with `{"email": …, "email_confirm": true}` and the secret key in `apikey` (422 `email_exists` = already there). A confirmed user receives the **Magic Link** template, which must print `{{ .Token }}` (Authentication → Email Templates → "Magic link or OTP"); an unconfirmed one would get "Confirm signup". **Correction from the runs (8.4):** the hosted dashboard allows editing templates only with custom SMTP, so until then the email holds a link and no code. The dashboard's "Send invitation" sends an `invite` code that `verifyOtp({ type: 'email' })` does not accept. [AUTH `admin.go`, `magic_link.go`; SB `guides/auth/auth-email-templates`]
- **Seeding** other rows with the secret key through PostgREST (`service_role` has the grants) avoids needing `psql` on the runner.

## 8. Spike results

Runs on 2026-10-02 and 2026-10-03 on branch `basith/p0-05` ([PR #14](https://github.com/alahillah-org/alahillah-studio/pull/14)), development resources only:

- Supabase `alahillah-dev`, with the 7 migrations applied by `spike-dev-db` (session pooler, `PGPASSWORD`). The test company, owner, site and 3 services were seeded with the site's `live_commit_sha` = `4bb7628`.
- `alahillah-api-dev`, deployed by `spike-deploy-api`, cron `* * * * *`.
- GitHub App `alahillah-catalog-dispatch` (App ID 5166466, installation 167293185, `actions: write` + `metadata: read` on this repository only).
- Test hostname `alahillah-router-dev.alahillah-dev.workers.dev`.
- Edits were made in the portal (`127.0.0.1:3300`, dev project, publishable key) in the built-in browser. "Visible" is when a laptop in the UAE first fetched the new name from the live site (polled every 3 s).

### 8.1 Latency: save in the portal → new name served

| Run | What                                 | Saved (UTC) | Visible (laptop) | Save → visible | Workflow's own measure¹                            |
| --- | ------------------------------------ | ----------- | ---------------- | -------------- | -------------------------------------------------- |
| 1   | Haircut → Haircut 1                  | 07:40:28    | 07:43:54         | **3 min 26 s** | (run recorded failed, see 8.3)                     |
| 2   | → Haircut 2                          | 07:46:23    | 07:50:31         | **4 min 8 s**  | 293 s (switch stage inflated by the KV read-back)  |
| 3   | → Haircut 3                          | 07:51:52    | 07:56:00         | **4 min 8 s**  | 236.5 s                                            |
| 4   | → Haircut 4                          | 07:56:22    | 07:59:42         | **3 min 20 s** | 196.3 s                                            |
| 5   | → Haircut 5                          | 08:00:03    | 08:03:32         | **3 min 29 s** | 198.1 s                                            |
| 6   | 3 services within 24 s               | 08:04:25²   | 08:08:00         | 3 min 35 s     | 193.1 s; **one** rebuild (catalog version 11)      |
| 8   | Beard trim 8, newer design on branch | 08:17:01    | 08:21:16         | 4 min 15 s     | 279.5 s (the runner's router location lagged, 8.3) |

¹ From the last saved change to the release being served at the runner's location, both locales (`site_releases.metrics`). ² Last of the three saves.

**Runs 1–5: median 3 min 29 s, maximum 4 min 8 s.** That is below the prompt's 5-minute stop-and-ask threshold.

Stage breakdown (workflow metrics, runs 2–6 and 8):

| Stage                                                  | Typical      | Range              | Notes                                                                                                                                      |
| ------------------------------------------------------ | ------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Last edit → claimed by the cron                        | **~2.4 min** | 131–183 s          | 2 minutes of debounce plus up to one cron tick. Claims came 11–63 s after the site became due; the tick's second within the minute varies. |
| Claim → first step of the job (dispatch, queue, setup) | **~8 s**     | 7–10 s (once 44 s) | The GitHub-hosted runner queue was 1–6 s                                                                                                   |
| Checkout ×2, install ×2, snapshot, build, upload       | **~45 s**    | 43–57 s            | Two installs (tooling + live commit) from the pnpm store cache                                                                             |
| KV write → served at the runner's location             | **<1.3 s**   | 0.7–1.3 s (4 of 6) | Run 2: 61 s, all of it the REST read-back. Run 8: 52 s, the router at the runner's location still served the old pointer (8.3)             |

**Where the time goes:** about 60–70 % is the deliberate 2-minute debounce plus the cron tick. Lowering the debounce to 60 s would cut the median to about 2.5 minutes, at the cost of more rebuilds when an owner edits slowly (a product decision; ADR-0006 says 2 minutes).

### 8.2 GitHub Actions minutes

| Run                         | Result                               | Job   | Billed |
| --------------------------- | ------------------------------------ | ----- | ------ |
| 37048410392                 | failure (password page, see 8.3)     | 360 s | 6 min  |
| 37050754970 (first release) | success                              | 66 s  | 2 min  |
| 37107251259 (run 1)         | failure recorded, release live (8.3) | 52 s  | 1 min  |
| 37107586672 (run 2)         | success                              | 147 s | 3 min  |
| 37107933327 (run 3)         | success                              | 53 s  | 1 min  |
| 37108141208 (run 4)         | success                              | 50 s  | 1 min  |
| 37108344646 (run 5)         | success                              | 65 s  | 2 min  |
| 37108597005 (run 6)         | success                              | 48 s  | 1 min  |
| 37109003904 (run 7)         | forced failure                       | 50 s  | 1 min  |
| 37109334629 (run 8)         | success                              | 107 s | 2 min  |

- **Per rebuild:** 1–2 billed minutes (job 48–66 s), or 2–3 when the switch waits on KV (8.3). Mean over the successful runs: **1.7 billed minutes**.
- **Monthly estimate for 30 sites**, assuming the debounce turns each editing session into about one rebuild:

  | Owner activity      | Rebuilds/site/month | Catalog minutes |
  | ------------------- | ------------------- | --------------- |
  | Low (weekly update) | 4                   | ~200            |
  | Typical             | 10                  | ~510            |
  | Heavy               | 25                  | ~1,280          |

- Add `validate` for both developers (about 2 billed minutes per run; around 150 runs a month is about 300 minutes) and the occasional publish or rollback.
- **Typical total: about 800 of the 2,000 free minutes. Heavy: about 1,600–1,700, close to the limit.** Beyond 2,000, usage stops without a payment method; with a card it is $0.006 per minute (2,000 extra minutes cost $12). GitHub Team (launch gate, ADR-0011) raises the allowance to 3,000.
- This does not trigger the stop-and-ask ("by a lot"). Levers if needed, cheapest first:
  - avoid the KV read-back lag inside the job (8.3);
  - cache the live commit's `node_modules` by lockfile hash;
  - a longer debounce or a per-site cap (security review M4);
  - building inside a Worker is not needed.

### 8.3 Failure behaviour and incidents

- **Forced failure (acceptance criterion 3).** `P0_05_FORCE_FAIL=after-upload` (run 37109003904):
  - the release uploaded, the job failed before the switch, and the switch, wait and finish steps were skipped;
  - `catalog_update_fail` recorded `failed`;
  - the live site kept serving the previous release (`X-Release` 20261003T080709Z-…-37108597005-1, "Beard trim 6");
  - the portal showed "The last website update failed. Your changes are saved, and the website still shows the previous version.";
  - there was no retry without a new edit (none in the following 4+ minutes; also pgTAP 14);
  - the next edit (run 8) rebuilt the site and cleared the failure.
- **Demo password left on the shared hostname (first run, 2026-10-02).**
  - P0-04 had set a demo password on the dev hostname. `pointer.ts` keeps a demo gate across switches by design, so the new release served the password page and `wait-for-release` timed out.
  - The finish step then failed on an empty timings file. That was a workflow bug, fixed: no latency is recorded when the wait times out.
  - Fix: `catalog-update` switches with `--drop-gate` (the spike site is public). P1-11 needs one hostname per site, which avoids this.
- **KV lag after a switch: two separate effects.**
  - **REST read-back (runs 1 and 2).** In run 1 the pointer write succeeded and the router served the new release within seconds, but the REST read-back still returned the old value after 5 one-second retries. The switch step failed and the run recorded a live release as `failed`. The read-back then waited up to about 60 s (1, 2, 4, 8, 15, 15, 15 s). Run 2 needed all of it: only the 8th and last read matched, while the laptop already saw the new name 18 s after the write.
  - **What the router serves at one location (run 8).** The read-back matched after about 7 s, but the router at the runner's location kept serving the old pointer until 52 s after the write (the laptop in Dubai saw the new name after about 30 s). The router reads pointers with `cacheTtl: 30`, and Cloudflare says a write "can take up to 60 seconds (or the value of the `cacheTtl` parameter)" to be visible in other locations.
  - **Fixed after the final code review:** `catalog-update` switches with `pointer.ts --allow-unconfirmed`. Once KV accepts the write, a read-back that never matches is a warning (`"confirmed": false`), and the wait step (router serving the release) is the proof. A live release can no longer be recorded as `failed` that way. Without the flag (`spike-release`, `spike-rollback`, `spike-demo-gate`) `pointer.ts` still fails.
  - **P1-11:** treat "served by the router" as the proof of a switch and drop the read-back from the job; plan for up to about a minute between a switch and "Website updated" at any location.
- **Stale-claim recovery.** After the first run failed post-switch, the site stayed `building`. The cron claimed it again by itself 20 min 23 s later and the rebuild succeeded (run 37050754970).
- **Overlapping or duplicate ticks:** none observed. Every dispatch matched exactly one claim.

### 8.4 Platform facts confirmed by the runs (previously unverified)

- **GitHub App minting in workerd:**
  - `createAppJwt` (PKCS#8 import, RS256) signs and verifies in workerd (local harness).
  - The deployed Worker on Workers Free minted tokens and dispatched 9 times without a CPU-limit error.
  - The exact CPU milliseconds are not read: the laptop's Wrangler login is read-only. Workers Logs in the dashboard shows them.
- **Actor and scope:**
  - Dispatched runs show `actor` and `triggering_actor` `alahillah-catalog-dispatch[bot]`, id 337060757.
  - The installation's permissions are `actions: write`, `metadata: read`, with selected repositories only.
- **KV visibility at the edge:** a pointer write reached the router at one location after 52 s (run 8) while others saw it within 1–30 s. This matches the documented "up to 60 seconds" for other locations and the router's 30 s `cacheTtl` (minimum 30 s since January 2026; default 60 s). Source: Cloudflare `kv/api/write-key-value-pairs/` and `kv/api/read-key-value-pairs/` (`cacheTtl`), changelog 2026-01-30.
- **Legacy token permission:** "Workers Scripts Edit" (`CF_DEV_API_TOKEN`) can set cron schedules (`wrangler deploy` printed `schedule: * * * * *`).
- **Migrations:** `supabase db push --db-url` through the session pooler (`aws-1-eu-central-1`, port 5432) with `PGPASSWORD` works from GitHub runners. `--dry-run` lists the migrations.
- **Admin API:** the hosted Admin API accepts the new `sb_secret_` key in `apikey` (owner created with `email_confirm: true`).
- **Email templates need custom SMTP (new, contradicts section 7):**
  - The dashboard says "Set up custom SMTP to edit templates. Emails will be sent using the default templates." So without custom SMTP the owner gets a sign-in **link**, never a code.
  - The spike portal therefore also accepts the pasted link: its `token` is a one-time token hash for `verifyOtp({ token_hash, type: 'email' })`. This was proven on the local stack (a second use is refused) and used on hosted.
  - Opening the link instead uses it up. The link was also opened once after sign-in, landing on `#error=…otp_expired`; whether Outlook's link scanning did it is unknown.
  - **Codes need custom SMTP (Resend) first: a P1-13/P1-14 prerequisite.**

### 8.5 Acceptance criteria

| #   | Criterion                                             | Evidence                                                                                                                                                                                                                                                                                                                     |
| --- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Portal edit shows on the live site; 5+ latencies      | Section 8.1: 5 single-edit runs, median 3 min 29 s, max 4 min 8 s. EN and AR pages checked with `curl`                                                                                                                                                                                                                       |
| 2   | Three edits within 2 minutes → one rebuild            | Run 6: saves at 08:04:01, :13 and :25 → exactly one run (37108597005, catalog version 11, `stillPending: false`), and no run in the following 2½ minutes. Also pgTAP 13 ("not claimed twice", debounce)                                                                                                                      |
| 3   | Forced failure keeps the old release; portal shows it | Section 8.3, run 37109003904, plus the portal banner (screenshot in the session). pgTAP 13/14                                                                                                                                                                                                                                |
| 4   | Rebuild uses `live_commit_sha`, not newer main        | Run 37109334629 started from branch head `3246c6a` (hero title "DESIGN V2 MUST NOT BE PUBLISHED") and built `4bb7628`: `X-Release` 20261003T082021Z-**4bb7628**-…, original hero served, "DESIGN V2" absent in EN and AR. The test commit was reverted (`406d52e`). Tested on the spike branch, as approved                  |
| 5   | No secret in the portal bundle or logs                | Portal built with the dev URL and publishable key: `check:bundle` clean, no secret values, no `api.github.com`. The only `sb_secret_` string is supabase-js's own prefix check. Logs of all 16 spike runs: scanner clean, 0 secret values or emails, secrets shown as `***`. Worker logs: unit test "never logs credentials" |
| 6   | `pnpm verify` passes                                  | 19/19 tasks; pgTAP 380 tests; `db:lint`, `db:advisors` clean                                                                                                                                                                                                                                                                 |

**Stop-and-ask conditions:**

- The median latency of 3.5 minutes is under 5.
- The minute estimate is within the free tier at typical use and close to it at heavy use (see 8.2). Neither condition is triggered.

## Conflicts and unverified items

- **Environments:** the prompt says the workflow's Supabase secret key is "stored in the GitHub environment"; ADR-0011 rules environments out before the launch gate, so it is the repository secret `SUPABASE_DEV_SECRET_KEY` (as P0-03 did for Cloudflare).
- Supabase's retry page says `.rpc()` retries; postgrest-js 2.117.2 code retries only GET/HEAD/OPTIONS.
- A secondary source claims 3 cron triggers per Worker on Free; the official limits page says 5 per account.
- The CLI calls pooler port 5432 the "transaction pooler"; Supabase docs call it session mode (5432) versus transaction mode (6543).
- **Confirmed by the runs (8.4):** WebCrypto PKCS#8 RS256 in workerd and within Workers Free limits; "Workers Scripts Edit" sets schedules; `db push` through the session pooler from runners; the hosted Admin API with `sb_secret_` keys.
- **Still unverified:** cron overlap/retry/skip semantics (none observed); whether cron runs count toward the 100k requests/day cap; a Worker's default production User-Agent (the code sets one); the exact CPU milliseconds of a token mint; GitHub runners lacking IPv6 (the pooler made it moot); cross-workflow replacement of pending runs in one concurrency group.
- **Conflict found by the runs:** section 7 says to edit the Magic Link template; the hosted dashboard requires custom SMTP for that (8.4).

## Sources

Cloudflare (Last updated dates in brackets): `workers/configuration/cron-triggers/` (Sep 4 2026); `workers/runtime-apis/handlers/scheduled/` (Sep 4 2026); `workers/platform/limits/` (Sep 5 2026); `workers/wrangler/configuration/` (Sep 30 2026); `workers/wrangler/commands/workers/` (Sep 22 2026); `workers/wrangler/api/` (Sep 28 2026); `workers/configuration/compatibility-flags/` (Sep 18 2026); `workers/configuration/secrets/` (Jul 3 2026); `workers/observability/logs/workers-logs/` (Sep 30 2026); `workers/runtime-apis/web-crypto/` (Sep 30 2026); `fundamentals/api/reference/permissions/` (Oct 1 2026); `api/resources/workers/subresources/scripts/subresources/schedules/methods/update/`; `workers/databases/third-party-integrations/supabase/` (Apr 23 2026). Secondary: runhooks.app/blog/cloudflare-workers-cron-triggers-limits (Jul 13 2026); dev.to/aulvem (Jul 25 2026).

GitHub (seen 2026-10-01): `rest/actions/workflows`; `rest/repos/repos`; `rest/about-the-rest-api/{breaking-changes,api-versions}`; `rest/using-the-rest-api/{troubleshooting-the-rest-api,rate-limits-for-the-rest-api}`; `rest/authentication/permissions-required-for-github-apps`; `apps/creating-github-apps/authenticating-with-a-github-app/{generating-a-json-web-token-jwt-for-a-github-app,generating-an-installation-access-token-for-a-github-app,managing-private-keys-for-github-apps}`; `apps/creating-github-apps/about-creating-github-apps/best-practices-for-creating-a-github-app`; `authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens`; `organizations/managing-programmatic-access-to-your-organization/*`; `actions/reference/workflows-and-actions/{events-that-trigger-workflows,contexts,workflow-syntax,workflow-cancellation,variables}`; `actions/how-tos/write-workflows/choose-when-workflows-run/{trigger-a-workflow,control-workflow-concurrency}`; `actions/reference/limits`; `billing/concepts/product-billing/github-actions`; `billing/reference/actions-runner-pricing`; changelog 2026-02-19 (dispatch returns run ids), 2026-04-24 and 2026-05-15 (installation token format), 2026-05-07 (concurrency queues); `actions/checkout` v7.0.1 `action.yml` and `src/ref-helper.ts`; github/rest-api-description; actions/runner-images#668.

Supabase (seen 2026-10-01): `guides/api/api-keys`; `guides/getting-started/migrating-to-new-api-keys`; `guides/auth/{auth-email-passwordless,auth-email-templates,auth-smtp,rate-limits,users}`; `guides/auth/debugging/error-codes`; `guides/database/connecting-to-postgres`; `guides/deployment/managing-environments`; `guides/realtime/{postgres-changes,limits}`; `reference/api/v1-run-a-query`; discussions #29260, #20955; `supabase/cli` at v2.118.0 (`apps/cli/src/commands/db/{push,query}/*`, `command-internal/*`, `commands/link/SIDE_EFFECTS.md`); `supabase/auth` master (`internal/api/{otp,magic_link,verify,mail,errors,admin}.go`, `internal/models/user.go`); docs.postgrest.org (errors, schemas, preferences); npm registry (`@supabase/supabase-js`).
