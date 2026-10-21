# Workers runbook: the api and router Workers

Status: **from P1-05** (2026-10-05). Evidence and decisions: [P1-05 research note](../research/2026-10-05-P1-05-api-worker.md). Code: `apps/api`. Secret names: [secrets-inventory.md](secrets-inventory.md). Account and zone ids: [environments.md](environments.md) section 4. The router Worker is section 9 (P1-12).

The api Worker takes website form submissions (plan §20.1) and runs the scheduled jobs (plan §20.5). It is the only place, besides CI, that holds the Supabase secret key. The translate endpoint is deferred (decision 2026-10-05): Arabic is written by people in Phase 1.

## 1. Deployments

One codebase, two deployments (ADR-0012), both from `apps/api/wrangler.jsonc`:

| Deployment          | Account          | Address                                               | Supabase project | Takes forms from                                                                     | Deployed                                               |
| ------------------- | ---------------- | ----------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `alahillah-api-dev` | `Al Ahillah Dev` | `https://alahillah-api-dev.alahillah-dev.workers.dev` | `alahillah-dev`  | Demo hosts `<slug>.a-hillah.com` (always test submissions), and dev sites' hostnames | After `validate` passes on `main`, by `deploy-api`     |
| `alahillah-api`     | `Al Ahillah`     | `https://api.alahillah.com` (Custom Domain)           | `alahillah-prod` | Registered production hostnames (`sites.hostnames`) only                             | By hand, from the launch gate on (ADR-0011): section 5 |

Endpoints: `GET /health`, `OPTIONS` and `POST /v1/forms/enquiry` and `/v1/forms/quote`, and `POST /v1/webhooks/resend` (section 10). Everything else answers a JSON 404.

## 2. Configuration

**Vars** (in `wrangler.jsonc`, not secrets):

| Var                                                  | Production                                    | Dev                                        | Meaning                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `API_ENV`                                            | `production`                                  | `development`                              | `local` on a laptop only (http origins, Turnstile test mode)                                                 |
| `SUPABASE_URL`                                       | `https://ulzacfzmhlvfbuttirsu.supabase.co`    | `https://mrsjqgslrndoyxflrnkq.supabase.co` |                                                                                                              |
| `DEMO_HOST_SUFFIX`                                   | empty                                         | `a-hillah.com`                             | A form from `<slug>.<suffix>` belongs to the site with that slug and is always a test. Refused in production |
| `TURNSTILE_TEST_MODE`                                | `false`                                       | `false`                                    | `true` only on a laptop against the local stack (the Worker refuses it anywhere else)                        |
| `GITHUB_REPOSITORY`, `GITHUB_WORKFLOW`, `GITHUB_REF` | this repository, `catalog-update.yml`, `main` | same                                       | The catalog-update dispatch (ADR-0013)                                                                       |
| `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_INSTALLATION_ID` | empty (launch gate)                           | set since P1-11 (2026-10-11)               | Both empty = the catalog-update dispatch is off on purpose (logged once a day as `catalog_updates_disabled`) |

**Bindings:** `FORMS_IP_LIMIT` (10 requests a minute per IP or IPv6 /64) and `FORMS_SITE_LIMIT` (20 verified submissions a minute per site), Cloudflare's Rate Limiting binding. Counters are per Cloudflare location and approximate: a brake behind Turnstile, not an accounting system. If the binding fails, forms keep working and the Worker logs `rate_limit_error`.

**Secrets** (set by a human in the dashboard, never in git; they survive deploys):

| Secret                                    | Production                          | Dev                                                    |
| ----------------------------------------- | ----------------------------------- | ------------------------------------------------------ |
| `SUPABASE_SECRET_KEY`                     | key `api-worker` (launch gate)      | key `api-worker-dev` (exists since P0-05)              |
| `TURNSTILE_SECRET_<GROUP>`                | one per production widget group     | `TURNSTILE_SECRET_PREVIEW` (section 3.1)               |
| `GITHUB_APP_PRIVATE_KEY`                  | production App or key (launch gate) | exists since P0-05; unused while the App ids are empty |
| `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | launch gate (section 10.4)          | section 10.3                                           |

**Cron triggers** (UTC; 3 of the 5 a Free account allows):

| Schedule      | Job                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `* * * * *`   | Catalog updates: dispatch a rebuild for each idle pending site (2-minute debounce, none while a build runs, at most 20 per site a day)     |
| `*/5 * * * *` | Notification outbox: send what is due, retry what failed (section 10)                                                                      |
| `0 23 * * *`  | 03:00 in Dubai: purge removed catalog items and their photo files, delete test submissions older than 7 days, log build alerts (section 6) |

`test/wrangler-config.test.ts` fails if the schedules and `CRONS` in `src/scheduled.ts` differ, if `env.dev` would inherit production's Custom Domain, or if a secret appears among the vars.

## 3. Manual setup

### 3.1 The preview Turnstile widget (before the first demo form)

Demo forms need real bot protection. One widget covers every demo host. Setting its secret is what turns demo forms on, so step 0 comes first.

0. **Precondition (security review M1; [secrets-inventory.md](secrets-inventory.md) section 3b):** demo forms may receive real visitors' details, and the dev project's secret key and deploy token are repository secrets that any branch workflow can read. The dev Worker stores every submission as a test (deleted after 7 days, never mailed to a real owner), but before demos go to prospects either keep demo forms off (no `TURNSTILE_SECRET_PREVIEW`) or move `SUPABASE_DEV_SECRET_KEY`, `CF_DEV_API_TOKEN` and the dev Worker's deploy into a GitHub environment limited to `main` (possible from the launch gate, ADR-0011). Record which, with the date, in secrets-inventory section 3b. Until then, skip the rest of this section: the Worker answers demo forms with 503. **Recorded 2026-10-14:** forms on for internal test demos only, risk accepted until the environment move (secrets-inventory section 3b); the widget and secret below are set. **2026-10-22 ([ADR-0020](../adr/0020-alahillah-com-served-from-dev-before-the-gate.md)):** alahillah.com is public and its forms post to the dev Worker, so real visitors' enquiries now reach the dev project; accepted by the user until the launch gate (secrets-inventory section 3b).
1. Sign in to the Cloudflare dashboard and pick the account **Al Ahillah Dev**.
2. In the left sidebar, open **Turnstile**, then click **Add widget**.
3. **Widget name:** `alahillah-forms-preview`.
4. **Hostname management:** click **Add hostnames**, choose `a-hillah.com` from the list (adding the domain covers every `<slug>.a-hillah.com`), and click **Add**.
5. **Widget mode:** **Managed**. Leave "pre-clearance" off.
6. Click **Create**. The next page shows the **Site Key** and the **Secret Key**.
7. Copy the **Site Key** into [environments.md](environments.md) section 4 (Turnstile row). It is public; P1-10 puts it in demo builds.
8. Keep that page open. In a second tab, open **Workers & Pages** → **alahillah-api-dev** → **Settings** → **Variables and Secrets** → **Add**.
9. **Type:** Secret. **Variable name:** `TURNSTILE_SECRET_PREVIEW`. **Value:** paste the **Secret Key** from step 6. Click **Deploy** (or **Save**).
10. Close the widget page without saving the secret anywhere else (no file, no chat, no password manager entry is needed: Cloudflare can rotate it).
11. Check: the Worker's **Variables and Secrets** list shows `TURNSTILE_SECRET_PREVIEW` as an encrypted secret, and `SUPABASE_SECRET_KEY` is listed too.

### 3.2 Checks after the first dev deploy

The first merge to `main` after P1-05 deploys `alahillah-api-dev` (Actions → **deploy-api** shows the run).

1. In GitHub, open **Actions** → **deploy-api** → the run → job **dev**. The **Smoke test** step must end with `smoke test passed`.
2. **Rate Limiting on Workers Free (unverified until now):** if the deploy step failed with an error about `ratelimits`, the binding isn't available on the Free plan. Record the error in the research note and stop: forms can't run without a limiter (the Worker answers 503 `forms_not_configured`).
3. In the Cloudflare dashboard (**Al Ahillah Dev**) open **Workers & Pages** → **alahillah-api-dev** → **Settings** → **Trigger events**: three cron triggers are listed.
4. Same Worker → **Observability** (Logs) → filter `event = "daily_catalog_purge"` the next morning (after 03:00 Dubai): one line a day. Also look for `"level":"error"` lines.
5. **CPU of a token mint (P0-05 open item):** only once the dispatch is turned on (P1-11). In the same Logs view, open a `catalog_update_dispatched` invocation and read its CPU time; record it in the P1-11 research note.

### 3.3 A production Turnstile widget (at the launch gate, then one per group of sites)

Free accounts get 20 widgets of 10 hostnames each. Put about 8 sites in a widget.

1. Cloudflare dashboard, account **Al Ahillah** → **Turnstile** → **Add widget**.
2. **Widget name:** `alahillah-forms-prod-01` (then `-02`, …). **Hostnames:** add each site's domain (one entry per site covers its subdomains, for example `example.ae` covers `www.example.ae`). **Mode:** Managed. **Create**.
3. Copy the **Site Key** into [environments.md](environments.md) section 4.
4. **Workers & Pages** → **alahillah-api** → **Settings** → **Variables and Secrets** → **Add** → **Secret** → name `TURNSTILE_SECRET_PROD_01` (the group name in upper case) → paste the **Secret Key** → **Deploy**.
5. Tell the Worker which widget each site uses. P1-11's publish will copy it from `site.json`; until then a developer sets it by hand:
   1. Supabase dashboard → organization **Al Ahillah Production** → project `alahillah-prod` → **SQL Editor** → **New query**.
   2. Paste `update public.sites set turnstile_group = 'prod_01' where slug = '<site slug>' returning slug, turnstile_group;` with the site's slug.
   3. Click **Run**. The result shows one row with the slug and `prod_01`. A site without a group answers its forms with 503 (`forms_not_configured`).
6. Adding a site to an existing widget later: **Turnstile** → the widget → **Settings** → **Hostname management** → **Add hostnames** → the site's domain → **Save**. No Worker change.

### 3.4 Rotating a Turnstile secret

1. **Turnstile** → the widget → **Settings** → **Rotate Secret Key** → confirm. The old secret keeps working for 2 hours.
2. Within those 2 hours: **Workers & Pages** → the Worker → **Settings** → **Variables and Secrets** → the `TURNSTILE_SECRET_<GROUP>` row → **Edit** → paste the new secret → **Deploy**.

## 4. Local development

1. `pnpm db:start` (the local Supabase stack).
2. Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` and fill in the local stack's `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (from `pnpm exec supabase status`) and Cloudflare's always-pass test secret for `TURNSTILE_SECRET_PREVIEW` (from developers.cloudflare.com/turnstile/troubleshooting/testing/). Never a hosted project's key and never a real widget secret.
3. `pnpm --filter @alahillah/api dev` starts the Worker (local mode: http origins, demo hosts `<slug>.localhost`, Turnstile test mode). A page served at `http://company-b.localhost:3000` can post to it as the seed's demo site `company-b`.
4. Run a scheduled job: `curl "http://127.0.0.1:8787/cdn-cgi/local/scheduled?cron=0+23+*+*+*"` (the cron string URL-encoded; without `cron=` the Worker logs `scheduled_unknown_cron`).
5. Tests: `pnpm --filter @alahillah/api test` (no network); `pnpm db:test:api` (against the local stack, including the real bundle in workerd).

## 5. Deploying

- **Dev:** automatic after `validate` passes on `main`. By hand: **Actions** → **deploy-api** → **Run workflow** → branch `main`, target `dev`, untick **dry run** → **Run workflow**. Uses the repository secret `CF_DEV_API_TOKEN`.
- **Order with migrations:** a Worker change that needs a new database function can reach dev a few minutes before `migrate` applies the function; the new feature answers 503 meanwhile. In production, always run `migrate` (production) first.
- **Production, before the launch gate:** the job fails at **Check the credentials** on purpose: GitHub may hold no production token yet (ADR-0011).
- **Production, at the launch gate** (with the steps in [environments.md](environments.md) section 7):
  1. Create the Account API token `gha-prod-deploy-workers` on the **Al Ahillah** account: **Manage Account** → **Account API tokens** → **Create token** → custom token with **Workers Scripts: Edit**, **Account Settings: Read**, and **Zone → Workers Routes: Edit** on `alahillah.com` only; expiry 12 months → **Create** → copy the token once.
  2. In GitHub: **Settings** → **Environments** → `production` → **Add environment secret** → name `CF_TOKEN_DEPLOY_WORKERS` → paste. Add `environment: production` to the `production` job in `deploy-api.yml` in a reviewed pull request.
  3. Create the production Worker's secrets in the dashboard first (the Worker is created by the first deploy; secrets can be added right after it, before any site posts to it).
  4. **Actions** → **deploy-api** → **Run workflow** → branch `main`, target `production`, untick **dry run**, confirm `deploy alahillah-api` → **Run workflow**. The smoke test checks `https://api.alahillah.com/health`.
  5. The deploy token needs **Workers Routes: Edit** on every deploy with wrangler 4.143.0 (workers-sdk #15863); keep it, or bump wrangler to 4.143.1 or later first.

## 6. Logs and alerts

Workers Logs keep only the Worker's own JSON lines: the invocation log (request URL, client IP) is off, and so are traces. A line is `{"level", "event", …fields}` with ids, slugs, codes and counts, never a visitor's details (`src/log.ts` redacts emails, phone-like numbers, keys and tokens as a safety net).

Find them: Cloudflare dashboard → the account → **Workers & Pages** → the Worker → **Observability** → **Logs**; filter on `level = "error"` or an `event`.

| Event                                                   | Level | Meaning and action                                                                                                                                                        |
| ------------------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form_submitted`                                        | info  | A request was stored (`site`, `type`, `test`)                                                                                                                             |
| `form_refused`                                          | warn  | A refusal (`reason`: `unknown_origin`, `honeypot`, `too_fast`, `invalid-input-response`, `ip_limit`, `schema`, …). A burst for one site may be an attack or a broken page |
| `form_refused` with status 503, `turnstile_unavailable` | error | Turnstile refused our secret (`invalid-input-secret`), a test key's answer outside test mode, or Cloudflare unreachable. Check the widget secret (section 3.4)            |
| `forms_not_configured`                                  | error | A setting is missing; `problems` names it (`SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_PROD_01`, `turnstile_group`, …). Forms answer 503 until fixed                         |
| `rate_limit_error`                                      | error | The Rate Limiting binding failed; forms keep working                                                                                                                      |
| `alert_catalog_update`                                  | error | Daily. `reason: failing`: the site's catalog builds failed 3 times in a row (open its last `catalog-update` runs). `reason: capped`: 20 builds in 24 hours; changes wait  |
| `catalog_update_not_configured`                         | error | Every minute: the dispatch is half configured (one App id set, or a bad key)                                                                                              |
| `catalog_updates_disabled`                              | warn  | Daily: the dispatch is off on purpose (empty App ids)                                                                                                                     |
| `daily_step_failed`                                     | error | A daily step failed (`step`); the next day retries it. Photo keys stay queued until their files are gone                                                                  |
| `form_site_lookup_failed`                               | error | The origin lookup failed (database unreachable, or the Worker deployed before `migrate` applied `form_site`): forms answer 503 meanwhile                                  |
| `scheduled_failed`                                      | error | A scheduled job failed outside the daily steps (`cron`, `error` class name), for example the catalog claim with the database down                                         |
| `unhandled_error`                                       | error | A bug (`error` is the class name only). Reproduce locally                                                                                                                 |

Dead notifications and bounced addresses are emailed to `STAFF_ALERT_EMAIL` (section 10). Everything else: check the error filter after each deploy and weekly.

## 7. The forms API (for the site renderer, P1-10)

`POST https://api.alahillah.com/v1/forms/{enquiry|quote}` (demos: the dev Worker's address), `Content-Type: application/json`. The browser sends `Origin`, which must be the page's own registered hostname (demo: `<slug>.a-hillah.com`), over https, with no port. The body is at most 16 KiB:

| Field                  | Required | Rules                                                                                                                                                                                                                                                                     |
| ---------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `locale`               | yes      | `en` or `ar`                                                                                                                                                                                                                                                              |
| `customer_name`        | yes      | 1–120 characters, no control, direction or zero-width characters                                                                                                                                                                                                          |
| `phone`, `email`       | one of   | phone `+?[0-9][0-9 ()-]{5,19}` (convert Arabic-Indic digits to 0–9 before posting); email up to 254 characters                                                                                                                                                            |
| `message`              | no       | up to 2000 characters, line breaks allowed                                                                                                                                                                                                                                |
| `consent_text_version` | yes      | the privacy notice version shown (`[A-Za-z0-9][A-Za-z0-9._-]{0,31}`)                                                                                                                                                                                                      |
| `marketing_opt_in`     | no       | boolean, unticked by default                                                                                                                                                                                                                                              |
| `service_id`           | no       | quotes only (P1-10): the id of the service the visitor chose. `submit_request` accepts only a visible, not removed service of the site's own company, and stores it with a copy of its name in `quote_details`; otherwise `invalid_request` with `fields: ["service_id"]` |
| `turnstile_token`      | yes      | from the Turnstile widget rendered with the site's site key and `data-action` = the form type                                                                                                                                                                             |
| `website`              | no       | the honeypot, which must stay empty: a text input hidden from people with CSS (not `type="hidden"`), with `autocomplete="off"`, `tabindex="-1"` and `aria-hidden="true"` so autofill and keyboards skip it                                                                |
| `elapsed_ms`           | yes      | how long the form was open, measured by the page (`performance.now()` when submitting minus when the form was shown), in milliseconds (fractions are rounded down). Under 3,000 is refused. A duration, never a time of day: clocks differ                                |

No other field is accepted: the site, the company and test mode come from the Origin. The Worker checks, in order: origin, honeypot and fill time, the fields, Turnstile, the site's rate limit, the database.

Answers:

- `201 {"number": 42, "reference": "QT-0042", "message": {"en": "…", "ar": "…"}}`. The reference is `EQ-` (enquiry) or `QT-` (quote) and at least four digits, `TEST-…` for a test submission (every demo and dev submission). It is the same string in both languages (`requestReference` in `@alahillah/data`); the owner sees the same one.
- Otherwise `{"error": {"code", "message": {"en", "ar"}, "fields"?: [names]}}` with 400 (`invalid_request`, `rejected`), 403 (`verification_failed`, `origin_not_allowed`, `form_unavailable`), 413, 415, 429 (`rate_limited`, `Retry-After: 60`) or 503 (`unavailable`).
- **The Turnstile token:** after `invalid_request` or `rejected` the token was almost always not used (both are checked before Turnstile; only a rare database-level `invalid_request`, logged as an error, comes after it): keep it and let the visitor fix the form. After any other non-201 answer, reset the widget (`turnstile.reset()`) before the next try. A `verification_failed` on a kept token means it expired (300 s), or, rarely, that a database-level `invalid_request` came after Turnstile had spent it: reset and try again.

Showing the answers (EN and AR):

- Show `message[locale]` for the form's language, in an element with that language's `lang` and `dir` (the page's own are enough; a toast or dialog outside the page's flow must set them). Never show `message.en` on an Arabic page, and never fall back from `ar` to `en`: if `message.ar` were missing, show the renderer's own Arabic text for the `error.code`.
- The site renderer's forms (P1-10) show their own thank-you and the reference in a box, not `message`: the api's thank-you repeats both. Other clients may show `message[locale]`.
- The thank-you already contains the reference, wrapped in a left-to-right isolate inside the Arabic text. Don't print it again through a number formatter. Where the reference appears on its own (a WhatsApp follow-up link, a "your reference" box), put it in `<bdi dir="ltr">`: a hyphen between Latin letters and digits is reordered in Arabic text otherwise.
- `fields` holds the schema's field names (`customer_name`, `phone`), never text for visitors: map each one to the form's own localized label.

The page's CSP must allow `connect-src` to the api address and `script-src`/`frame-src https://challenges.cloudflare.com` (router headers, P1-12).

## 8. Troubleshooting

| Symptom                                                  | Check                                                                                                                                                                            |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every form on one site answers 403 `verification_failed` | The site's domain is missing from its widget's hostnames (section 3.3, step 6), or the page uses another group's site key                                                        |
| A new hostname answers 403 `origin_not_allowed`          | `sites.hostnames` doesn't list it yet (publish mirrors `site.json`), or the company is suspended. Answers are cached for a minute per Worker instance                            |
| All forms answer 503                                     | Logs: `forms_not_configured` names the missing setting; `form_refused` with `database_…` means Supabase is unreachable                                                           |
| Owner edits never reach the live site                    | `catalog_updates_disabled` (expected until the launch gate in production), or an `alert_catalog_update`; then the catalog-update runs ([publishing.md](publishing.md) section 6) |

## 9. The router Worker (P1-12)

Evidence and decisions: [P1-12 research note](../research/2026-10-11-P1-12-router-worker.md). Code: `apps/router`. It serves every customer site and demo, read-only: hostname → KV pointer → that release's files in R2 (plan §19.2).

### 9.1 Deployments

| Deployment             | Account          | Serves                                                                                            | Storage                                             | Deployed                                              |
| ---------------------- | ---------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| `alahillah-router-dev` | `Al Ahillah Dev` | Demos `<slug>.a-hillah.com`, dev live sites `live-<slug>.a-hillah.com` (route `*.a-hillah.com/*`) | KV `alahillah-routes-dev`, R2 `alahillah-sites-dev` | After `validate` passes on `main`, by `deploy-router` |
| `alahillah-router`     | `Al Ahillah`     | Customer domains (path A Custom Domains, path B SaaS hostnames; domain-onboarding.md)             | Created at the launch gate (ADR-0011)               | By hand, from the launch gate on: section 9.3         |

Customer hostnames are **never** listed in `apps/router/wrangler.jsonc`: `wrangler deploy` replaces the Worker's routes and, in CI, takes over Custom Domains. They are added with `scripts/domains/add.mjs` (domain-onboarding.md). A test (`test/wrangler-config.test.ts`) fails if a customer hostname appears there.

### 9.2 Configuration

- **Vars:** `FORMS_API_ORIGIN`, the api Worker the deployment's sites post their forms to; the CSP allows only it in `connect-src`. It must equal the target's `formsApiUrl` in `scripts/release/targets.ts` (a test checks both deployments). `FORCE_NOINDEX` (dev only): every response is `noindex`.
- **Secret:** `DEMO_COOKIE_SECRET` (dev; [secrets-inventory.md](secrets-inventory.md) section 3b), set in the dashboard. Without it, password-protected demos answer 503 (fail closed).
- **Rate limits:** `UNLOCK_LIMIT`, 5 password attempts per minute per demo host and client (an IPv6 client by its /64; namespace `1003`), and `UNLOCK_HOST_LIMIT`, 30 per minute per demo host whatever the address (namespace `1004`), so rotating addresses cannot multiply the guessing rate. The api Worker uses `1001` and `1002`. Past either limit the attempt answers 429 with the bilingual password page. Trade-off: anyone can keep one demo's form at 429 by sending 30 attempts a minute; acceptable for previews (the visitor retries a minute later, or we send a new link). If a binding fails, attempts are allowed and `rate_limit_failed` is logged.
- **Headers:** every response carries the security headers. Site files get the site CSP (Turnstile, the OpenStreetMap embed, the forms api); the router's own pages and redirects get a strict CSP that allows only their stylesheet. HSTS is one year on sites and one day on demos and on everything the dev deployment serves; the zone HSTS setting stays **off** (research §3). `X-Release` names the release that answered; `X-Release-Fallback` names the previous release when a build file came from it.
- **Modes** (the KV pointer's `mode`): `live`; `demo` (noindex, optional expiry → 410, optional password); `suspended` (the neutral bilingual page, 503 with `Retry-After: 3600`, on every path). A pointer may name the release it replaced (`previous`): browsers still showing an old page get its `_next/static/` files from there (version skew).

### 9.3 Deploying

- **Dev:** automatic after `validate` passes on `main`. By hand: **Actions** → **deploy-router** → **Run workflow** → branch `main`, target `dev`, untick **dry run** → **Run workflow**. It uses the repository secret `CF_DEV_API_TOKEN` (Workers Scripts Edit and Workers Routes Edit on `a-hillah.com`). The smoke test checks that `https://alahillah-router-dev.alahillah-dev.workers.dev/en/` answers the router's own 404 page with its headers.
- **Production, before the launch gate:** the job fails at **Check the credentials** on purpose.
- **Production, at the launch gate** (with [environments.md](environments.md) section 7):
  1. Create the KV namespace and R2 bucket: Cloudflare dashboard → **Al Ahillah** → **Storage & databases** → **Workers KV** → **Create instance** → name `alahillah-routes` → **Create**; copy its ID. Then **R2 Object Storage** → **Create bucket** → name `alahillah-sites`, location hint **Western Europe** → **Create bucket**; **Settings** → **Public access**: leave **r2.dev** disabled.
  2. In a reviewed pull request, add to the top level of `apps/router/wrangler.jsonc`: `"kv_namespaces": [{ "binding": "ROUTES", "id": "<the ID>" }]` and `"r2_buckets": [{ "binding": "SITES", "bucket_name": "alahillah-sites" }]`, and add `environment: production` to the `production` job of `deploy-router.yml`.
  3. Extend the deploy token `gha-prod-deploy-workers` (section 5, step 1): **Manage Account** → **Account API tokens** → the token → **Edit** → add **Zone → Workers Routes: Edit** on each zone the router has routes on (the SaaS zone once path B is proven) → **Update token**.
  4. In GitHub: **Settings** → **Environments** → `production` → **Required reviewers**: add the other developer, tick **Prevent self-review** → **Save protection rules** (a private repository needs GitHub Team for this; research P1-12 §7). Then **Settings** → **Secrets and variables** → **Actions** → **Variables** → **New repository variable** → name `ROUTER_PRODUCTION_SMOKE_HOST`, value a hostname routed to the router that has no site (for example `router-check.alahillah.com` once it exists) → **Add variable**.
  5. **Actions** → **deploy-router** → **Run workflow** → branch `main`, target `production`, untick **dry run**, confirm `deploy alahillah-router` → **Run workflow**. A reviewer approves the run in the run's page (**Review deployments** → tick `production` → **Approve and deploy**).

### 9.4 Logs

Invocation logs are off (they would record every visitor's URL), query strings are redacted, and traces are off. The router prints one JSON line per event with only `hostname`, `slug`, `release`, `key` (a path inside a release) or `error`, never a visitor's address, cookie or query (`src/log.ts`).

Find them: Cloudflare dashboard → the account → **Workers & Pages** → the router → **Observability** → **Logs**; filter on an `event`.

| Event                  | Level | Meaning and action                                                                                                                                                                                      |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `router_error`         | error | An unexpected error; the visitor saw the 503 page. Reproduce with the logged `error`                                                                                                                    |
| `invalid_route`        | error | The hostname's KV pointer is malformed (503). Rewrite it with a publish or rollback                                                                                                                     |
| `demo_secret_missing`  | error | `DEMO_COOKIE_SECRET` is missing or shorter than 32 characters; protected demos answer 503. Set it in the dashboard (secrets-inventory.md section 3b). Production serves no demos and has no such secret |
| `unlock_rate_limited`  | warn  | A visitor passed 5 password attempts in a minute on that demo. Many in a row: someone is guessing; consider a new password                                                                              |
| `rate_limit_failed`    | error | The Rate Limiting binding failed; attempts are allowed meanwhile                                                                                                                                        |
| `skew_fallback`        | info  | A build file came from the previous release (a browser kept an old page open across a publish). Expected after publishes                                                                                |
| `forms_origin_invalid` | error | `FORMS_API_ORIGIN` is missing or malformed: every form is blocked by the CSP. Fix `wrangler.jsonc` and redeploy                                                                                         |

### 9.5 Alerts

Two checks, because the router answers its own errors with a 503 page and Cloudflare counts those invocations as successful (P1-12 code review):

- **Workers Issues** (Cloudflare, open beta, free; `observability.issues` in `wrangler.jsonc`) records every 5xx answer and every error line (`router_error`, `invalid_route`, `demo_secret_missing`, …) and groups them into issues. An **automation** sends an issue to a destination when it crosses a threshold. Issues keep occurrence details, including request details, for 7 days (the same kind of data the invocation logs would hold; recorded under PDPL in the research note, section 11).
- **`router-health.yml`** runs every hour (at :17): it reads the last hour of the router's invocations from the GraphQL Analytics API and **fails when more than 2 % failed** (uncaught exceptions or exceeded resources such as CPU; at least 50 requests). GitHub emails the failure to whoever last changed the workflow's schedule. Without its token a deployment is skipped with a warning.

Set up the Issues automation (once per deployment, after its first deploy with P1-12). **Dev: done 2026-10-11** (Slack destination `router-alerts`, posting to the private channel `#router-alerts` through the Slack app "Cloudflare alerts"; Cloudflare's test message arrived).

1. Cloudflare dashboard → the account → **Workers & Pages** → the router (`alahillah-router-dev`, later `alahillah-router`) → **Issues**. If it shows **Enable issues**, the deploy has not run yet: run `deploy-router` first.
2. **Automations** → **Add automation** → trigger **Occurrence threshold**, value `10` → **Destination** → **Create destination**: choose **Chat** → **Slack** and paste the channel's incoming-webhook URL (or **Generic webhook** with an HTTPS URL and a webhook secret) → name `router-alerts` → **Create destination**. The Slack webhook URL: [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **Blank app** → name `Cloudflare alerts`, workspace **Al Ahillah** → **Incoming Webhooks** → **On** → **Add New Webhook** → channel `#router-alerts` → **Allow** → copy the URL. It is a credential: it goes only into Cloudflare, never into git or chat.
3. Turn on **Enabled** → **Create**.
4. Add a second automation on the same destination: trigger **Recurrence after inactivity**, `24` hours (the unit is fixed to hours), so a fixed issue that comes back is reported again.
5. Test it: creating a Slack destination sends a test message ("Hello World! This is a test message sent from https://cloudflare.com…"); check it arrives. Once an issue exists, it can also be sent by hand from its actions.
6. **Suspended sites answer 503 on purpose** (section 9.2), so Issues records them too. When a site is suspended, open its issue (the neutral "site unavailable" 503 on that hostname) and check its status options: ignore it if the dashboard offers that, otherwise expect the recurrence automation to report it once a day while the site stays suspended; note the hostname in the suspension record.

**Cost:** Issues is free during its open beta; the price after the beta is not published (if it becomes paid, set `observability.issues.enabled` to `false` and rely on `router-health`). The Slack workspace started on a trial of a paid plan that ends 2026-11-09: **add no card**. It then falls back to the Free plan, which allows 10 app integrations (we use one) and shows 90 days of messages (third-party pricing guides, not Slack's own page).

Create the dev token now (**done 2026-10-11**; first run healthy, see the research note section 12):

1. Cloudflare dashboard → **Al Ahillah Dev** → **Manage Account** → **Account API tokens** → **Create token** → **Create Custom Token**.
2. Name `gha-dev-analytics-read`; **Permissions**: **Account** → **Account Analytics** → **Read**; nothing else. **TTL**: 12 months → **Continue to summary** → **Create token** → copy it once.
3. GitHub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** → name `CF_DEV_ANALYTICS_TOKEN` → paste → **Add secret**.
4. **Actions** → **router-health** → **Run workflow** → **Run workflow**. The "Development router" step prints the counts.

At the launch gate, repeat on **Al Ahillah** with the name `gha-prod-analytics-read` and store it as the `production` **environment** secret `CF_TOKEN_ANALYTICS_READ`, then add `environment: production` to the job.

If the check fails: open the router's **Observability** → **Logs** for the hour, then **Metrics** for the status breakdown; `exceededResources` usually means CPU (a large password hash or file).

### 9.6 Checks after the first dev deploy of P1-12

1. **Unlock rate limit on Free:** on a password-protected demo, enter a wrong password 6 times within a minute. The 6th answer must be "Too many attempts" (HTTP 429). If it is a normal "wrong password" page, the binding does not enforce on Free: record it in the research note and add the WAF rule instead (**Security** → **WAF** → **Rate limiting rules** → **Create rule** on `a-hillah.com`: URI Path equals `/__demo/unlock`, 5 requests per 10 seconds per IP, action Block).
2. **Headers:** `curl -sI https://<demo host>/en/` shows one `strict-transport-security: max-age=86400`, the site CSP with the dev api in `connect-src`, and `x-robots-tag: noindex, nofollow`.
3. **ETag under compression:** `curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip, br' https://<demo host>/en/` and repeat with `-H 'If-None-Match: <the ETag>'`: the second answers 304.

### 9.7 Suspending a site

Write the site's pointer with `mode: suspended` (it keeps the release, so resuming is a publish or rollback of the same release). Only the release workflows hold a KV write token, and none of them suspends yet: a suspend/resume workflow (or the portal's company suspension) is a follow-up. Until then, in an emergency, a developer with dashboard access edits the value in **Storage & databases** → **Workers KV** → the namespace → the `host:<hostname>` key: change `"mode"` to `"suspended"` → **Save**, and back to `"live"` to resume.

## 10. Email notifications (P1-13)

Evidence and decisions: [ADR-0017](../adr/0017-email-templates-as-typescript-functions.md), research notes [Resend](../research/2026-10-11-P1-13-resend.md) and [React Email and RTL](../research/2026-10-11-P1-13-react-email.md). Code: `apps/api/src/outbox.ts` (dispatcher), `email.ts` (recipient, Reply-To, alerts), `resend.ts`, `webhook.ts`; templates in `packages/notifications`; preview at the studio's `/dev/emails`.

### 10.1 How it works

- `submit_request` queues one row per email in `private.notification_outbox`, in the same transaction as the request: the owner's alert, in the company's language, to each confirmed and unbanned owner; and the visitor's confirmation, in the visitor's page language, when the site has `notifications.visitorConfirmation` on and the visitor left an address (at most one per address and site, and 20 per site, a day, so a form can't mail strangers in bulk; the confirmation carries nothing the visitor typed). A test or demo request's rows hold no address. Each row keeps the company name and reply-to address it was queued with, so a retry sends the same bytes.
- The api Worker sends a batch of 5 right after answering the form (`waitUntil`), and a batch of 15 every 5 minutes (the `*/5` cron). Each row is claimed with a 2-minute lease, owners' alerts first; its id is Resend's `Idempotency-Key`, so a resend after a lost answer never delivers twice. A run stops sending after 60 seconds and hands the rest back.
- **Who receives it is decided when sending:** a test row, and every row outside production (`API_ENV` not `production`), goes to `TEST_INBOX`. The row's own address is never used for those.
- Reply-To: the visitor's address on the owner's alert; the business's `profile.email` on the visitor's confirmation; none on anything sent to the test inbox (a reply from there must not reach a real visitor). From: `EMAIL_FROM`, the agency's sending domain only.
- Outcomes: sent; a passing failure (5xx, 429, network) is retried after 1, 5, 15, 60 and 240 minutes, then the row is `dead`; a refusal of the email itself (400, 422) is `dead` at once. Our own key or domain refused (401, 403) or the sending quota used up: the attempt is given back to every row in the batch, and they wait (5 minutes; the daily quota until 00:05 UTC).
- A `dead` row is logged (`alert_notification_dead`) and emailed to `STAFF_ALERT_EMAIL`.
- Resend's webhook (`POST /v1/webhooks/resend`, Svix signature) records hard bounces and spam complaints against the row (`private.email_bounces`) and alerts staff. Resend stops sending to that address by itself.

### 10.2 Settings

| Setting                 | Kind   | Production                                      | Dev                                            | Meaning                                                                                              |
| ----------------------- | ------ | ----------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `RESEND_API_KEY`        | secret | `api-worker-prod` (launch gate)                 | `api-worker-dev`                               | Empty: email is **off on purpose**; rows wait as `pending` (logged once a day as `email_disabled`)   |
| `RESEND_WEBHOOK_SECRET` | secret | at the launch gate (10.4)                       | the webhook's signing secret (`whsec_…`)       | Empty: the webhook answers 503                                                                       |
| `EMAIL_FROM`            | var    | `Al Ahillah <notifications@mail.alahillah.com>` | `Al Ahillah <notifications@mail.a-hillah.com>` | A verified Resend domain's address                                                                   |
| `TEST_INBOX`            | var    | `test-inbox@alahillah.com`                      | `test-inbox@alahillah.com`                     | An agency mailbox; every test and demo email, and everything the dev Worker sends                    |
| `STAFF_ALERT_EMAIL`     | var    | `alerts@alahillah.com`                          | `alerts@alahillah.com`                         | An agency mailbox both developers read                                                               |
| `PORTAL_URL`            | var    | `https://portal.alahillah.com`                  | empty (no dev portal yet)                      | The owner's button: `<PORTAL_URL>/requests/<request id>` (P1-14 serves this route). Empty: no button |

With a key set, a missing or malformed var is logged every 5 minutes as `email_not_configured` with its name, and nothing is sent.

### 10.3 Turning email on in dev (once; done 2026-10-12)

Prerequisites: [environments.md](environments.md) section 6.4 steps 1 to 4 (the Resend account, team MFA, and the **dev** sending domain `mail.a-hillah.com` verified in region Ireland, with its DNS records in the dev account's `a-hillah.com` zone, **DNS only**).

1. **The two inboxes** (done 2026-10-12): Zoho groups `test-inbox@alahillah.com` (`TEST_INBOX`) and `alerts@alahillah.com` (`STAFF_ALERT_EMAIL`), both developers as members, accepting mail from everyone. Set in `apps/api/wrangler.jsonc` for both deployments; to change one, edit it there in a pull request (it deploys with `deploy-api`).
2. **API key:** Resend dashboard → **API Keys** → **Create API Key** → Name `api-worker-dev`, Permission **Sending access**, Domain `mail.a-hillah.com` → **Add**. Copy the key (`re_…`); it is shown once.
3. **Worker secret:** Cloudflare dashboard → account **Al Ahillah Dev** → **Workers & Pages** → `alahillah-api-dev` → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**, Variable name `RESEND_API_KEY`, Value: paste the key → **Deploy**.
4. **Webhook:** Resend dashboard → **Webhooks** → **Add Webhook** → Endpoint URL `https://alahillah-api-dev.alahillah-dev.workers.dev/v1/webhooks/resend` → events **email.bounced** and **email.complained** (others are acknowledged and ignored) → **Add**. Open the new webhook and copy its **Signing Secret** (`whsec_…`).
5. **Webhook secret:** as step 3, Variable name `RESEND_WEBHOOK_SECRET`, Type **Secret**, Value: the signing secret → **Deploy**.
6. **Check:** submit an enquiry on a demo site (or the dev live host of a test site). Within a minute the test inbox gets the owner's alert (and the visitor's confirmation if the site has it on), subject starting `[TEST]`/`[تجريبي]`. Worker logs: `form_submitted`, then `outbox_after_submit` with `sent` ≥ 1. Resend → **Emails** shows the send; open it and check SPF, DKIM and DMARC pass.
7. **Bounce check:** in Resend → **Webhooks** → the webhook → **Send test event** is not signed for our data; instead watch the next real bounce, or send to `bounced@resend.dev` from Resend's dashboard and confirm the webhook delivery shows **200** (an unmatched bounce is logged `email_bounce_unmatched`, no alert).

Cleanup when rotating: create the new key, set the secret, confirm a send in Resend's logs, then delete the old key ([environments.md](environments.md) section 8).

### 10.4 At the launch gate

- Repeat 10.3 for production with the **production** domain `mail.alahillah.com` and key `api-worker-prod` on `alahillah-api`.
- **Move the webhook:** Resend Free allows one webhook endpoint per team. Change its URL to `https://api.alahillah.com/v1/webhooks/resend`, set `RESEND_WEBHOOK_SECRET` on the production Worker, and remove it from the dev Worker (dev bounces are then not recorded; demos only reach the test inbox). With Resend Pro (5 endpoints), keep both.
- Check the quota: Free is 100 emails a day and 3,000 a month, shared with login codes (environments.md section 7).

### 10.5 Log events

| Event                                | Level | Meaning and action                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `outbox_after_submit`, `outbox_tick` | info  | A batch ran (`claimed`, `sent`, `retrying`, `dead`, `blocked`)                                                                                                                                                                                                                                                                                                                                                                                |
| `outbox_retry`                       | warn  | One attempt failed and will be retried (`id`, `template`, `attempt`, `error`)                                                                                                                                                                                                                                                                                                                                                                 |
| `alert_notification_dead`            | error | A row gave up (`error`: `resend_422_…` the email was refused; `invalid_recipient` not a plain address; `resend_500` after six attempts; `lease_expired` the last attempt never reported back, so it may or may not have arrived; `idempotency_window` the row was more than 23 hours old, past Resend's duplicate protection). Staff got an email. Look up the row by `id`; tell the owner by phone if a real request may have gone unnoticed |
| `alert_email_blocked`                | error | Our key, domain or quota (`error`: `resend_401_…`, `resend_403_…`, `resend_429_daily_quota_exceeded`). Nothing is sent until fixed; rows keep their attempts. Check the key and the domain in Resend, or upgrade the plan                                                                                                                                                                                                                     |
| `alert_email_bounced`                | error | A hard bounce or complaint (`template`, `company`). For `request_received_owner`: ask the owner for a working address and update their login; the row is in `private.email_bounces`                                                                                                                                                                                                                                                           |
| `email_bounce_unmatched`             | warn  | A bounce for an email no outbox row sent (a staff alert, or the other environment's mail)                                                                                                                                                                                                                                                                                                                                                     |
| `email_not_configured`               | error | Every 5 minutes: a key is set but `problems` names a missing or malformed setting                                                                                                                                                                                                                                                                                                                                                             |
| `email_disabled`                     | warn  | Daily: email is off on purpose (no key)                                                                                                                                                                                                                                                                                                                                                                                                       |
| `webhook_refused`                    | warn  | A webhook call failed the signature check (`reason`). Many in a row: the secret is wrong, or someone is probing                                                                                                                                                                                                                                                                                                                               |
| `webhook_not_configured`             | error | The webhook was called without `RESEND_WEBHOOK_SECRET` (503; Resend retries for about a day, then disables the endpoint)                                                                                                                                                                                                                                                                                                                      |
| `webhook_store_failed`               | error | The database refused or was unreachable (503; Resend retries)                                                                                                                                                                                                                                                                                                                                                                                 |
| `outbox_store_failed`                | error | A database write failed; the row comes back after its lease and is sent again with the same key (Resend answers with the first id). No staff alert until a dead row is recorded                                                                                                                                                                                                                                                               |
| `staff_alert_failed`                 | error | Only the staff email was lost (the row's outcome is recorded). For a bounce it is gone for good, because the webhook already answered 200: look at `alert_email_bounced` lines                                                                                                                                                                                                                                                                |
| `outbox_batch_time`                  | warn  | A run reached its 60-second budget; the rest went back to the queue without losing an attempt                                                                                                                                                                                                                                                                                                                                                 |
| `alert_notification_invalid_row`     | error | The database returned a row the Worker can't read (a bug): it is marked dead                                                                                                                                                                                                                                                                                                                                                                  |

Find a row: `select id, template, status, attempts, last_error, next_attempt_at from private.notification_outbox where id = '<id>';` in the project's SQL editor (staff only). Rows never hold the email text; `recipient` is null for test rows.
