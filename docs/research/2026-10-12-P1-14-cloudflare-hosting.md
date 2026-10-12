# Hosting the My Business portal on Cloudflare (P1-14)

Date: 2026-10-12 · Installed versions: wrangler 4.147.0 (per the task brief; `node_modules` was not installed in the worktree, so not re-checked), Vite 8 (apps/portal)

Sources: developers.cloudflare.com pages fetched 2026-10-12 (each page's "updated" date noted), supabase.com/docs, and the repo files named below. The `cloudflare-docs` MCP tool was not available in this session; WebFetch was used. Tags: [V] verified in a source, [I] inference, [U] unverified, test it.

## Summary (what to do)

- **Recommendation: an assets-only Worker** named `alahillah-portal` (prod) / `alahillah-portal-dev` (dev), with `assets.directory = "./dist"` and `not_found_handling = "single-page-application"`. No `main`, so no Worker code runs and static asset requests are free and unlimited. Not Pages, not the router.
- **Headers:** generate `dist/_headers` at build time (a small post-build script; the CSP differs per environment because of the Supabase URL). Defaults already make `index.html`, `sw.js` and the manifest revalidate; only `/assets/*` needs an override (`immutable`, one year). Limit: 100 rules, 2,000 characters per line.
- **Domains:** prod `portal.alahillah.com` as a Custom Domain in `wrangler.jsonc`. For dev, use **workers.dev** (`alahillah-portal-dev.alahillah-dev.workers.dev`), not `portal.a-hillah.com`: the dev router already owns the `*.a-hillah.com/*` demo route and a demo slug could be called `portal` (decision 1).
- **CI:** `deploy-portal.yml`, copy of `deploy-api.yml`: dev job after `validate` on main; production job `workflow_dispatch` only, typed confirmation, fails closed without `CF_TOKEN_DEPLOY_WORKERS` until the launch gate. Public build values come from repo **variables** (`vars.*`), not secrets.
- **Supabase Auth:** the portal uses email codes (`signInWithOtp` with no `emailRedirectTo`) and a pasted-link fallback, so no redirect is exercised today. Still set Site URL to the portal hostname per project and list exact URLs only.
- The `PORTAL_URL` api var is `https://portal.alahillah.com` in prod and empty in dev [V apps/api/wrangler.jsonc, workers.md line 296]; a dev portal URL needs the api dev var set when the dev portal exists.

## Verified facts

### 1. Options

- Fact: Cloudflare's Pages overview says "Start new projects with Workers." (page updated Aug 25, 2026). No maintenance-mode or end-of-life statement was found. Source: https://developers.cloudflare.com/pages/
- Fact: the Pages-to-Workers migration guide (updated Oct 10, 2026) says Workers has a broader feature set, static asset requests are free on both, and `wrangler pages functions build` "will remain available". Workers does not support domains whose nameservers are not on Cloudflare (our zones are on Cloudflare, so no issue). Source: https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/
- Fact: an assets-only Worker needs `name`, `compatibility_date` and `assets.directory`; no `main`. Source: https://developers.cloudflare.com/workers/static-assets/binding/
- Fact: "Requests to static assets are free and unlimited"; storing assets costs nothing. Source: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/ . The 100,000 requests a day cap of the Free plan therefore does not apply to an assets-only Worker [I from that statement; note the caveat that only requests that invoke Worker code are billed]. Mind the 429 caveat only if `run_worker_first` were used (it is not).
- Fact: limits: 20,000 files per version (Free), 25 MiB per file, `_headers` 100 rules and 2,000 characters per line. Source: https://developers.cloudflare.com/workers/platform/limits/
- Fact: SPA fallback: with `not_found_handling = "single-page-application"` an unmatched request gets `/index.html` with `200 OK`. With a compatibility date of 2025-04-01 or later, navigation requests (`Sec-Fetch-Mode: navigate`) do not invoke a Worker script at all. Source: https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/
- Fact: `html_handling` default is `auto-trailing-slash`; `none` serves only exact paths and leaves everything else to `not_found_handling`. Source: https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- Fact: the router Worker is built around KV and R2 for customer sites, with its own CSP for customer content and strict domain handling (P1-12). Source: docs/research/2026-10-11-P1-12-router-worker.md, apps/router/wrangler.jsonc.

Comparison:

| Option                                  | For                                                                                                                                                                                     | Against                                                                                                                                                                                                                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Workers static assets (assets-only)** | Cloudflare's stated direction; same tooling, accounts, tokens and workflow pattern as `api` and `router`; Custom Domain in `wrangler.jsonc`; free static requests; `_headers` supported | `_headers` cannot add headers to Worker-generated responses (none exist here); no Git-connected builds (we use CI anyway)                                                                                                                                                                                           |
| Cloudflare Pages                        | Git integration, preview URLs per branch                                                                                                                                                | Not where Cloudflare steers new projects; a second deploy mechanism and a second token type; preview URLs per branch would expose a portal build tied to the dev Supabase project                                                                                                                                   |
| Through the router Worker               | One fewer Worker                                                                                                                                                                        | Mixes owner-facing app and customer sites: a router bug or its wildcard routes could affect the portal; different CSP; the router's deploy blast radius grows; `portal` would be a reserved hostname in the router's logic. Contradicts "customer sites are static, portal is a static app" separation in CLAUDE.md |

**Recommendation: assets-only Worker.**

### 2. Cache headers

- Fact: with no `_headers` rule, Workers sends `Cache-Control: public, max-age=0, must-revalidate` (when the request has no `Authorization` or `Range` header). So `index.html`, `sw.js`, `manifest.webmanifest` and icons already revalidate every time (a cheap 304 via ETag [I]). Source: https://developers.cloudflare.com/workers/static-assets/headers/ (updated Sep 22, 2026)
- Fact: `_headers` is a plain file named `_headers` in the asset directory (for Vite, `public/_headers` is copied to `dist`, or write it into `dist` after the build). Syntax: URL pattern line, then indented `Name: value` lines; `*` is a splat; `:name` placeholders; `#` comments. Same source.
- Fact: if several rules set the same header the values are **joined with a comma**. A header can be removed with `! Header-Name` on its own indented line. Same source.
- Fact: headers from `_headers` are not applied to responses generated by Worker code. Same source. (Not relevant for an assets-only Worker.)
- Fact: Vite 8 emits content-hashed files under `dist/assets/` by default [I, Vite default `build.assetsDir`; check the build output].

Rules to put in `dist/_headers`:

```
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable

/sw.js
  Cache-Control: no-cache
```

- [U] Whether a rule's `Cache-Control` replaces the default or is comma-joined with it is not stated for this header. The detach line `! Cache-Control` first is the documented way to drop an earlier value, but its ordering inside one block is unverified. Test with `curl -I` against the dev deployment and keep the check in the smoke script (`/assets/<hashed file>` must return exactly one `cache-control` with `immutable`).
- A missing `/assets/old-hash.js` after a deploy returns `index.html` with 200 (SPA fallback) [I from the SPA page; the page does not address this case]. A stale tab then gets HTML where JS was expected. Mitigation: keep it simple, and let the app show a "reload" message on a chunk load error. Not a header problem.
- Service worker: the portal has no `sw.js` yet (`apps/portal/src` has none; PWA is an acceptance criterion of P1-14). Serve `sw.js` with the default `max-age=0, must-revalidate` (the explicit `no-cache` above is optional) and add `Service-Worker-Allowed` only if the scope needs it [U, not researched].

### 3. Security headers

Reuse of the router set [V docs/research/2026-10-11-P1-12-router-worker.md "Proposed live set"]: `Strict-Transport-Security: max-age=31536000`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, `Cross-Origin-Opener-Policy: same-origin`. Router decision there: no `includeSubDomains` and no `preload` (preload "cannot easily be undone"), and the zone HSTS setting stays off because the interaction with a header set elsewhere is undocumented. Same applies here.

Proposed `/*` block (the portal is a SPA with external module script and CSS):

```
/*
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: <SUPABASE_URL>; font-src 'self'; connect-src 'self' <SUPABASE_URL> <SUPABASE_WSS> <API_URL>; manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
  Strict-Transport-Security: max-age=31536000
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  X-Robots-Tag: noindex, nofollow
```

- `<SUPABASE_URL>` is `https://<ref>.supabase.co` (prod ref `ulzacfzmhlvfbuttirsu`, dev ref `mrsjqgslrndoyxflrnkq` [V apps/api/wrangler.jsonc]). `<SUPABASE_WSS>` is `wss://<ref>.supabase.co`; include it only if the portal uses Realtime (no `.channel(` call exists today [V grep of apps/portal/src and packages/data/src]). `<API_URL>` is `https://api.alahillah.com` in prod and the dev workers.dev origin in dev; `VITE_API_URL` is `http://127.0.0.1:8787` locally [V .env.example], which is not in the deployed CSP.
- `img-src` for Supabase Storage: public and signed object URLs are on the same `<ref>.supabase.co` host [I; storage is served from the project URL, not re-verified here]. `blob:` and `data:` only if the photo upload preview needs them.
- `style-src 'self'`: **React `style={{...}}` props are inline style attributes and need `style-src-attr 'unsafe-inline'`** (or `style-src 'unsafe-inline'`). Check against the real E2E in a browser and fall back to `style-src-attr 'unsafe-inline'` only if violations appear [U, depends on the final UI].
- Vite's module preload helper is bundled into JS, not inline [I]; if the build output contains an inline `<script>`, `script-src 'self'` breaks the app. Add a check in the deploy script: `dist/index.html` has no inline script. Also the harness (`harness.html`) must not reach `dist`.
- CSP differs per environment (Supabase URL and API URL), so `_headers` must be **generated** from `VITE_SUPABASE_URL` and `VITE_API_URL` after `vite build` (a script such as `apps/portal/scripts/write-headers.mjs`), with a unit test on the generated text. Keep each line under 2,000 characters (CSP above is about 700).
- Noindex is already in `index.html` (`<meta name="robots" content="noindex, nofollow">` [V apps/portal/index.html]); the header covers non-HTML files too.
- Turnstile/Cloudflare script: not needed in the portal.
- The security reviewer should confirm that `frame-ancestors 'none'` plus `X-Frame-Options: DENY` is intended (both are in the router set too).

### 4. Custom domain

- Fact: `routes: [{ "pattern": "portal.alahillah.com", "custom_domain": true }]`. A Custom Domain cannot be created on a hostname with an existing CNAME record; Cloudflare creates the DNS record and an Advanced Certificate itself; deleting the Custom Domain does not delete the certificate. Source: https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- Fact: environments.md lists the planned Worker `alahillah-portal` in the production account (zone `alahillah.com`, ID `d1fc88af2c4d1a3a44975e0abec2d85c`) and says hostnames are first level only, such as `api.alahillah.com`; dev hostnames are "later first level under `a-hillah.com`" and Universal SSL covers `name.a-hillah.com` but not `a.b.a-hillah.com`. Source: docs/runbooks/environments.md lines 80-87.
- Fact: the api config sets `workers_dev: false`, `preview_urls: false` at the top level, and `env.dev` sets `workers_dev: true`, `routes: []`, its own `vars`, because `vars` are not inherited and `routes` are. Account IDs: prod `232eb72ed717d760071d1f57981e3ebd`, dev `488b79677e487128ef355c3e54b2faed`. Source: apps/api/wrangler.jsonc.
- Fact: the dev router has the demo route `*.a-hillah.com/*` (and the zone-level token includes Workers Routes Edit on `a-hillah.com`). Source: docs/runbooks/secrets-inventory.md line 17, apps/router/wrangler.jsonc.
- [U] Which wins when a Custom Domain `portal.a-hillah.com` and the route `*.a-hillah.com/*` both match: not found in the docs read. This is why dev uses workers.dev. If the user wants `portal.a-hillah.com`, test it before relying on it, and reserve `portal` as a demo slug.
- Fact: prod `alahillah.com` already has Zoho Mail records and an apex placeholder; a new `portal` Custom Domain adds one record and touches none of them. Export the zone first (environments.md step 8).
- The prod Worker is deployed only from the launch gate on (ADR-0011/0012), like `api.alahillah.com`. Workers Paid ($5) is needed before the first customer hostname; the portal itself is free-tier compatible [I].

Sketch of `apps/portal/wrangler.jsonc`:

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "alahillah-portal",
  "account_id": "232eb72ed717d760071d1f57981e3ebd", // Al Ahillah (production)
  "compatibility_date": "2026-09-29",
  "workers_dev": false,
  "preview_urls": false,
  "routes": [{ "pattern": "portal.alahillah.com", "custom_domain": true }],
  "assets": { "directory": "./dist", "not_found_handling": "single-page-application" },
  "env": {
    "dev": {
      "name": "alahillah-portal-dev",
      "account_id": "488b79677e487128ef355c3e54b2faed", // Al Ahillah Dev
      "workers_dev": true,
      "preview_urls": false,
      "routes": [],
    },
  },
}
```

Leave `html_handling` at its default (`auto-trailing-slash`): the SPA has one `index.html` and client routes such as `/requests/<id>` fall to `not_found_handling`. [U] No test of `/requests/123` was run; add it to the smoke script (200 and HTML).

### 5. CI

Existing pattern, read from the files:

- `deploy-api.yml` and `deploy-router.yml` are identical in shape: `dev` job runs on `workflow_run` of `validate` (push to main, success, same repository, commit ancestry check against main) or on `workflow_dispatch`; dispatch defaults to `dry_run: true`; actor allow-list by numeric ID and login (`270724081 84614604`, `alahillah MayPhoo-GitHub`); actions pinned by SHA; `CLOUDFLARE_API_TOKEN` from `secrets.CF_DEV_API_TOKEN` for dev; smoke script afterwards; concurrency groups per target, no cancellation.
- Fact: the `production` job is `workflow_dispatch` only, requires `main`, requires the typed confirmation (`deploy alahillah-api` / `deploy alahillah-router`), and **fails closed** if `CF_TOKEN_DEPLOY_WORKERS` is empty ("production deploys start at the launch gate (ADR-0011)"). A comment says: "At the launch gate: `environment: production`". There is no `environment:` key and no approval in either file today. Source: .github/workflows/deploy-api.yml, deploy-router.yml.
- Fact: ADR-0011: GitHub Free private repo has no environments, no required reviewers. After the gate (Team) required reviewers still do not exist for private repos, so the accepted control is "one approval on the pull request, no second approval per publish run". Source: docs/adr/0011-github-free-until-launch.md.
- **Conflict (internal):** the comment in `deploy-router.yml` says the production environment will have "required reviewers", and the P1-14 prompt says "prod with approval", while ADR-0011 says required reviewers are not available on Team for private repos. The portal workflow should mirror the api workflow's wording (typed confirmation, main only, actor allow-list, `environment: production` at the gate) and not promise a reviewer approval.
- Repo-level `vars.*` already work on Free (`vars.DEMO_FORMS_ENABLED`, `vars.ROUTER_PRODUCTION_SMOKE_HOST` are used). Environment-level variables need the `production` environment (launch gate). [I]
- `validate.yml` already builds the portal without any env file and runs `check:bundle` [V .github/workflows/validate.yml lines 36-42]; the deploy build repeats both with the real public values.
- The `CF_DEV_API_TOKEN` scopes are Workers Scripts Edit, KV Edit, Account Settings Read and Workers Routes Edit on `a-hillah.com` only [V secrets-inventory line 17]. A workers.dev dev deploy needs nothing more. The prod token `CF_TOKEN_DEPLOY_WORKERS` has Workers Scripts Edit and Workers Routes Edit on the agency zone; the `portal.alahillah.com` Custom Domain falls under it (like `api.alahillah.com`) [V secrets-inventory line 36]. Assets upload uses the same Workers Scripts permission [I; verify on first dev deploy, and if a permission is missing, record it in secrets-inventory].
- Needed variables (all public, not secrets):
  - dev: `PORTAL_DEV_SUPABASE_URL` (`https://mrsjqgslrndoyxflrnkq.supabase.co`), `PORTAL_DEV_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`), `PORTAL_DEV_API_URL` (dev api workers.dev origin);
  - production: the same three with `PORTAL_PRODUCTION_` prefix, stored as variables at the launch gate (a `vite.config.ts` check already rejects anything other than these three names and anything secret-looking [V apps/portal/vite.config.ts]).
  - Ordinary variables are visible in logs and to anyone with write access; that is fine for these values, and a publishable key is public by design.

Workflow outline (`deploy-portal.yml`, same header comments and checks as `deploy-api.yml`, actor IDs and pins copied verbatim):

```yaml
dev job steps (after the same actor / main-ancestry / checkout / pnpm / node / install steps):
  - name: Build the portal (dev values)
    env:
      VITE_SUPABASE_URL: ${{ vars.PORTAL_DEV_SUPABASE_URL }}
      VITE_SUPABASE_PUBLISHABLE_KEY: ${{ vars.PORTAL_DEV_SUPABASE_PUBLISHABLE_KEY }}
      VITE_API_URL: ${{ vars.PORTAL_DEV_API_URL }}
    run: |
      pnpm --filter @alahillah/portal typecheck
      pnpm --filter @alahillah/portal test
      pnpm --filter @alahillah/portal build
      pnpm --filter @alahillah/portal exec node scripts/write-headers.mjs   # writes dist/_headers
      pnpm --filter @alahillah/portal check:bundle
  - name: Bundle (dry run)    # DRY_RUN == 'true'
    run: pnpm --filter @alahillah/portal exec wrangler deploy --env dev --dry-run
  - name: Deploy alahillah-portal-dev   # DRY_RUN != 'true'
    env: { CLOUDFLARE_API_TOKEN: ${{ secrets.CF_DEV_API_TOKEN }} }
    run: pnpm --filter @alahillah/portal exec wrangler deploy --env dev
  - name: Smoke test
    run: scripts/ci/smoke-portal.sh https://alahillah-portal-dev.alahillah-dev.workers.dev
```

The production job is the same with the `PORTAL_PRODUCTION_*` variables, `confirm = "deploy alahillah-portal"`, the fail-closed credentials check on `CF_TOKEN_DEPLOY_WORKERS`, and smoke URL `https://portal.alahillah.com`.

Smoke test should check: `/` returns 200 with a CSP that names the right Supabase host and does not contain `127.0.0.1`; `/requests/123` returns 200 HTML; a hashed `/assets/*` file has one `cache-control` with `immutable`; `/` has `max-age=0, must-revalidate`; `x-robots-tag: noindex` is present. No secret key is in the responses (the `check:bundle` step already scans the files).

Note on `wrangler deploy` for the assets-only Worker with a `dist` directory outside `src`: run it with the cwd `apps/portal` (that is what `pnpm --filter ... exec` does) so `./dist` resolves.

### 6. Supabase Auth URLs

- Fact: Site URL is the default redirect when no `redirectTo` is given and should be your real URL; Redirect URLs support exact entries and wildcards (`*`, `**`), and exact paths are recommended for production, wildcards mainly for local and previews. Source: https://supabase.com/docs/guides/auth/redirect-urls
- Fact: the portal sends email codes with `signInWithOtp({ email, options: { shouldCreateUser: false } })`, no `emailRedirectTo`; the pasted-link fallback verifies a `token_hash` with `verifyOtp` on a throwaway client. Source: apps/portal/src/SignIn.tsx, link-sign-in.ts. So nothing in the code redirects to the portal after sign-in today.
- [U] The docs page does not say whether the email-OTP flow needs the allow list. Even so, the template (once custom SMTP is on) and the Supabase default link use `{{ .SiteURL }}`, so Site URL must be right. environments.md step 8 already says: "URL configuration: exact redirect URLs only, no `**` wildcards in production."

What to set:

| Supabase project                   | Site URL                                                 | Redirect URLs                                                                                                                     |
| ---------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Production `ulzacfzmhlvfbuttirsu`  | `https://portal.alahillah.com`                           | `https://portal.alahillah.com` (and `https://portal.alahillah.com/` if the SDK adds a slash [U])                                  |
| Development `mrsjqgslrndoyxflrnkq` | `https://alahillah-portal-dev.alahillah-dev.workers.dev` | that URL, plus `http://127.0.0.1:3300` and `http://localhost:3300` (the local Vite port in `package.json`); no `**` in production |

- The local Supabase stack takes the same values from `supabase/config.toml` (`auth.site_url`, `auth.additional_redirect_urls`); check that file when the portal's port is used there [U, not read].
- CORS: Supabase's REST/Auth API allows browser requests from any origin when the apikey is a publishable key [I]; the api Worker's CORS is separate: it must allow the portal origin if the portal calls it (`VITE_API_URL`). Check `apps/api` CORS config in P1-14 [U, not read].
- Record the final values in docs/runbooks/environments.md section 4 (an edit for the implementer, not done here).

## Recommended approach

1. Add `apps/portal/wrangler.jsonc` (sketch above), `apps/portal/scripts/write-headers.mjs` (+ unit test of the generated text) and `scripts/ci/smoke-portal.sh`.
2. Add `.github/workflows/deploy-portal.yml` by copying `deploy-api.yml` (dev on `validate` success; production on dispatch with typed confirmation, fail-closed credentials check).
3. First dev deploy by dispatch with `dry_run: false`; then check headers with `curl -I` and fix the `Cache-Control` detach ordering if needed.
4. At the launch gate: add `environment: production`, store the three production variables and `CF_TOKEN_DEPLOY_WORKERS`, set the prod Site URL, and deploy `portal.alahillah.com`.
5. Update workers.md/environments.md (Workers list, hostnames, variables) and secrets-inventory if the assets upload needs a permission the tokens lack.

## Pitfalls / gotchas

- `_headers` headers with the same name are comma-joined; a second `Cache-Control` could break caching. Test the real response.
- The CSP must match the environment: a dev build with the prod CSP (or the reverse) blocks every Supabase call. Generate it from the same variables the build uses and assert in the smoke test.
- Do not set `run_worker_first`: it makes every request invoke a Worker (and `_headers` would stop applying to Worker-generated responses).
- `harness.html` and `vite.harness.config.ts` exist in the portal: the harness build goes to `dist-harness`, never to `dist` (check `.gitignore` and that the deploy uploads `dist` only).
- Workers `wrangler deploy` replaces the Worker's routes with those in the config; keep the Custom Domain in `wrangler.jsonc` for the portal (unlike the router, which manages hostnames by script) [V workers.md/router comment; api uses the same].
- A service worker cached under an old CSP/asset set can serve stale JS; keep `sw.js` revalidating and version its cache name.
- Preview URLs stay off (`preview_urls: false`), so a branch build tied to the dev Supabase project never gets a public URL.
- Dev Supabase project pauses after 7 idle days (environments.md); the dev portal then shows errors. Not a hosting issue.

## Conflicts and unverified items

- Conflict: "required reviewers" for production in `deploy-router.yml` comments and the P1-14 prompt vs ADR-0011 (not available for private repos even on Team). Decision needed, see below.
- Unverified: `! Cache-Control` ordering/replace semantics; Custom Domain vs `*.a-hillah.com/*` route precedence; `blob:`/`data:` need in `img-src`; whether React inline styles need `style-src-attr`; token permission sufficiency for assets upload; api CORS for the portal origin; local `supabase/config.toml` redirect values; Supabase OTP flow needing allow-list entries.
- The cloudflare-docs MCP search tool was not available; the pages above were read through WebFetch (summarised by a small model; the quoted limits and syntax should be spot-checked in the page text when implementing).
- Licenses and maintenance: nothing new is added (wrangler and Vite already installed). Security advisories for wrangler 4.147.0 were not checked in this note.

## Decisions for the user

1. Dev hostname: workers.dev (recommended) or `portal.a-hillah.com` (needs the precedence test and a reserved demo slug).
2. Production approval wording: mirror `deploy-api.yml` exactly (typed confirmation, fail-closed, `environment: production` at the gate), accepting that no second reviewer exists per ADR-0011.
3. Whether the portal should use Realtime (decides `wss://` in the CSP).

## Implementation notes (2026-10-12, after review)

- **CSP names Supabase only.** The portal never calls the api Worker, so `connect-src` is `'self'` plus the project's Supabase origin (`apps/portal/headers.ts`). `VITE_API_URL` stays an allowed build variable but is not in the policy until a feature uses it. Origins must be `https:`, except the local stack on `http://127.0.0.1`.
- **`style-src 'self'` holds.** Sonner 2.0.8 injects its stylesheet with a runtime `<style>` tag, which this policy refuses. The portal bundles the same rules from `sonner/dist/styles.css` (`apps/portal/src/index.css`); the e2e fails on any other CSP violation and checks the toaster is `position: fixed`. Radix sets styles through the CSSOM, which CSP allows.
- **`vite preview` sends the same security headers** (the `portalHeaders` plugin), so every browser test, the P1-08 harness included, runs under the production policy.
- The dev hostname is workers.dev, and the production approval mirrors `deploy-api.yml` (decisions 2026-10-12).

## Sources

- https://developers.cloudflare.com/workers/static-assets/headers/ (updated Sep 22, 2026)
- https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/
- https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
- https://developers.cloudflare.com/workers/static-assets/binding/
- https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- https://developers.cloudflare.com/workers/platform/limits/
- https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/ (updated Oct 10, 2026)
- https://developers.cloudflare.com/pages/ (updated Aug 25, 2026)
- https://supabase.com/docs/guides/auth/redirect-urls
- Repo: CLAUDE.md, docs/adr/0011-github-free-until-launch.md, docs/runbooks/environments.md, docs/runbooks/secrets-inventory.md, docs/runbooks/workers.md, docs/research/2026-10-11-P1-12-router-worker.md, apps/api/wrangler.jsonc, apps/router/wrangler.jsonc, apps/portal/{vite.config.ts,index.html,package.json,src/SignIn.tsx,src/link-sign-in.ts}, .github/workflows/{deploy-api,deploy-router,validate}.yml
