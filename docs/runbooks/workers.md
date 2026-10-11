# Workers runbook: the api Worker

Status: **from P1-05** (2026-10-05). Evidence and decisions: [P1-05 research note](../research/2026-10-05-P1-05-api-worker.md). Code: `apps/api`. Secret names: [secrets-inventory.md](secrets-inventory.md). Account and zone ids: [environments.md](environments.md) section 4. The router Worker gets its own sections in P1-12.

The api Worker takes website form submissions (plan §20.1) and runs the scheduled jobs (plan §20.5). It is the only place, besides CI, that holds the Supabase secret key. The translate endpoint is deferred (decision 2026-10-05): Arabic is written by people in Phase 1.

## 1. Deployments

One codebase, two deployments (ADR-0012), both from `apps/api/wrangler.jsonc`:

| Deployment          | Account          | Address                                               | Supabase project | Takes forms from                                                                     | Deployed                                               |
| ------------------- | ---------------- | ----------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| `alahillah-api-dev` | `Al Ahillah Dev` | `https://alahillah-api-dev.alahillah-dev.workers.dev` | `alahillah-dev`  | Demo hosts `<slug>.a-hillah.com` (always test submissions), and dev sites' hostnames | After `validate` passes on `main`, by `deploy-api`     |
| `alahillah-api`     | `Al Ahillah`     | `https://api.alahillah.com` (Custom Domain)           | `alahillah-prod` | Registered production hostnames (`sites.hostnames`) only                             | By hand, from the launch gate on (ADR-0011): section 5 |

Endpoints: `GET /health`, `OPTIONS` and `POST /v1/forms/enquiry` and `/v1/forms/quote`. Everything else answers a JSON 404.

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

| Secret                     | Production                          | Dev                                                    |
| -------------------------- | ----------------------------------- | ------------------------------------------------------ |
| `SUPABASE_SECRET_KEY`      | key `api-worker` (launch gate)      | key `api-worker-dev` (exists since P0-05)              |
| `TURNSTILE_SECRET_<GROUP>` | one per production widget group     | `TURNSTILE_SECRET_PREVIEW` (section 3.1)               |
| `GITHUB_APP_PRIVATE_KEY`   | production App or key (launch gate) | exists since P0-05; unused while the App ids are empty |

**Cron triggers** (UTC; 3 of the 5 a Free account allows):

| Schedule      | Job                                                                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `* * * * *`   | Catalog updates: dispatch a rebuild for each idle pending site (2-minute debounce, none while a build runs, at most 20 per site a day)     |
| `*/5 * * * *` | Notification outbox retries. Does nothing until P1-13 adds the sender                                                                      |
| `0 23 * * *`  | 03:00 in Dubai: purge removed catalog items and their photo files, delete test submissions older than 7 days, log build alerts (section 6) |

`test/wrangler-config.test.ts` fails if the schedules and `CRONS` in `src/scheduled.ts` differ, if `env.dev` would inherit production's Custom Domain, or if a secret appears among the vars.

## 3. Manual setup

### 3.1 The preview Turnstile widget (before the first demo form)

Demo forms need real bot protection. One widget covers every demo host. Setting its secret is what turns demo forms on, so step 0 comes first.

0. **Precondition (security review M1; [secrets-inventory.md](secrets-inventory.md) section 3b):** demo forms may receive real visitors' details, and the dev project's secret key and deploy token are repository secrets that any branch workflow can read. The dev Worker stores every submission as a test (deleted after 7 days, never mailed to a real owner), but before demos go to prospects either keep demo forms off (no `TURNSTILE_SECRET_PREVIEW`) or move `SUPABASE_DEV_SECRET_KEY`, `CF_DEV_API_TOKEN` and the dev Worker's deploy into a GitHub environment limited to `main` (possible from the launch gate, ADR-0011). Record which, with the date, in secrets-inventory section 3b. Until then, skip the rest of this section: the Worker answers demo forms with 503.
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

Nothing notifies a person yet: until P1-13 can mail the agency, check the error filter after each deploy and weekly.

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
