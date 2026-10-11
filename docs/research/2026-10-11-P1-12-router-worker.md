# P1-12 research: router Worker, production domains and demos

Date: 2026-10-11 · Prompt: [P1-12](../prompts/phase-1/P1-12-router-worker.md) · Status: **built** (section 11); the live domain proofs and acceptance criterion 4 are still open (section 9).

Sources: developers.cloudflare.com pages fetched 2026-10-11 (each page's "updated" date is noted where it matters), nextjs.org (16.4.0 banner) and the installed Next 16.3.7 docs in the main checkout, docs.github.com, MDN, hstspreload.org, the wrangler source on GitHub `main`, and the npm registry. Builds on [P0-03](2026-10-01-P0-03-static-release-pipeline.md), [P0-04](2026-10-01-P0-04-domains.md) and [P0-06 §5](2026-10-04-P0-06-phase-0-findings.md); it does not repeat them.

Evidence labels: **[V]** verified from a fetched source or repo file, **[I]** inference, **[U]** unverified.

Installed versions: wrangler **4.147.0** (`pnpm why wrangler`; the registry has 4.149.0), next **16.3.7** in the main checkout (the catalog pins 16.3.8), vitest 5.0.x. This worktree has no `node_modules` yet.

## Summary

- **Keep the P0-03/P0-04 design.** The Cache API with a named cache and synthetic, release-keyed URLs is still the only documented cache for responses built from an R2 binding. Don't add a wrangler `cache` block: Workers Caching still keys by path and query **without the host** [V].
- **New in P1-12, recommended:**
  - suspended mode (503 + `Retry-After`);
  - a **one-release fallback for `/_next/static/*`** against version skew;
  - a CSP that allows Turnstile, the OSM embed and the forms API origin, which differs for live and demo;
  - a separate, strict CSP for the router's own pages;
  - the **Rate Limiting binding** on `/__demo/unlock`;
  - router `observability` copied from the api Worker (invocation logs off, query strings redacted);
  - an error-rate check as a GitHub Actions cron over the GraphQL Analytics API;
  - a `deploy-router.yml` modelled on `deploy-api.yml`.
- **Customer domains stay out of `wrangler.jsonc`.** `wrangler deploy` replaces a script's routes (`PUT …/routes`). In CI it also overrides existing Custom Domain origins and DNS records [V, wrangler source]. Path A domains are managed only by the domain scripts, through the API.
- **Expected grade:** about **B+ on Mozilla Observatory** and an A cap on securityheaders.com, because Next's static export needs `script-src 'unsafe-inline'` [V Next CSP guide]. Hash-based CSP for the inline bootstrap scripts is a follow-up, not P1-12.
- **Still blocked:** the P0-04 live proofs (path B on a real hostname, `Host`/`request.url` on SaaS hostnames, certificate timing, mixing Custom Domains and routes in one Worker) and the AC 4 production test domain. These need test domains, a card on the account for Cloudflare for SaaS, and a dev-account token. They are human steps (section 9).

## 1. Caching

**Cache API facts** [V] (workers/runtime-apis/cache/, updated 2026-08-14; workers/platform/limits/):

- **Scope:** the cache is per data centre, and `cache.delete` acts only there.
- **Where it works:** it is documented on Custom Domains. On `workers.dev` it worked in practice (P0-03 measured it). Cloudflare for SaaS custom hostnames are **not mentioned** [U].
- **Limits:** objects up to 512 MB. Free allows 50 Cache API calls per request.
- **Cacheability:** `put` refuses non-GET requests, 206 responses, `Vary: *` and anything with `Set-Cookie`. `stale-while-revalidate` is not supported.
- **Conditionals:** `cache.match` evaluates `Range`, `If-None-Match` and `If-Modified-Since` itself. A miss never reaches an origin.
- **Not tiered:** "`cache.put` is not compatible with tiered caching". Each data centre reads R2 once per object. That is acceptable at our scale [I].
- **`fetch()` with `cf.cacheKey`/`cacheEverything` doesn't apply.** An R2 binding read is not a subrequest. Using `cf` options would mean a public bucket, which bypasses the router's prefix validation [I]. **Keep the Cache API.**

**Cache-Control** [V] (cache/concepts/cache-control/, cache/how-to/edge-browser-cache-ttl/):

- Origin Cache Control is on by default. `max-age=0, must-revalidate` means "cached, always revalidated", and `immutable` passes through to browsers.
- **Zone Browser Cache TTL wins when it is longer than the origin `max-age`.** A customer zone set to 4 h could give our HTML a 4 h browser lifetime and slow rollbacks. Whether this applies to Worker-generated responses is [U].
  - Runbook: set path A zones to **"Respect Existing Headers"**.
  - Verify with `curl -I` on the first real domain.
- **Keep the current values:**
  - HTML and RSC `.txt`: `public, max-age=0, must-revalidate`;
  - `_next/static/` and `_img/`: `public, max-age=31536000, immutable`, which Next's self-hosting guide also uses;
  - other public files: 1 h.
- No `s-maxage` on HTML. The release-keyed cache already makes the edge copy safe.

**ETag** [V] (cache/reference/etag-headers/, updated 2026-09-30):

- With "Respect Strong ETags" off (the default), Cloudflare weakens or strips a strong ETag when it recompresses. Whether that applies to Worker responses is [U].
- `serve.ts` already strips `W/` before comparing (a weak comparison, as RFC 9110 requires for `If-None-Match`).
- Whether `cache.match` compares weakly against a stored strong ETag is [U]. The worst case is a 200 instead of a 304, never a wrong page.
- **Deployed check:** request again with the received ETag and `Accept-Encoding: gzip, br`, and expect 304.

**Rollback test (AC 3):**

- Seed two releases with different bytes at the same path, and point KV at release A.
- Request twice and expect a HIT with A's body.
- Repoint KV to B: expect B (MISS).
- Repoint to A: expect A's body again (HIT, because A's copy is still cached under A's key).
- Also add a unit test that `cacheUrl()` differs per release.
- The existing `createTestHarness` setup runs the real Worker in workerd, so the Cache API behaves locally as it does in production [V, P0-03].

**Test harness:**

- `@cloudflare/vitest-plugin` 1.4.0 (renamed from `vitest-pool-workers`, 2026-10-08) now lists `vitest ^5` as a peer.
- But workers-sdk#15618 "Support Vitest v5" is still open (2026-10-09) [V].
- **Keep plain Vitest + `createTestHarness`.** No new dependency (rule 10).

## 2. Version skew

[V] nextjs.org self-hosting and `deploymentId` pages (2026-10-01, 2026-08-20):

- "Assets can be shared across deployments … there will be no version skew".
- `deploymentId` adds `?dpl=<id>` to asset URLs and reloads the page on a mismatch. But mismatch detection reads `x-nextjs-deployment-id` from navigation responses, which a static host doesn't send [U whether it helps us at all].
- The static-export page says nothing about skew.

**Recommendation (design inference, no vendor recommends it):**

- **The problem:** after a switch, a browser holding the old HTML asks for old chunks that only exist under the old release prefix.
- **Pointer change:** add an optional `previous` release to the KV pointer, validated with the same `RELEASE` pattern. The release workflows (P1-11 `pointer.ts`) set it to the release being replaced.
- **Fallback:** on a miss for `_next/static/*` **only**, the router tries `sites/<slug>/<previous>/<same path>`.
  - Chunks are content-hashed, so the fallback can only return the bytes the old HTML expects.
  - Pages, `.txt` payloads and `_img/` never fall back.
- **Caching:** a hit is cached under the previous release's own key. A miss stays a 404 and is never cached.
- **Depth:** after two switches, the oldest chunks are gone and the page needs a reload. That is acceptable.
- **Cost:** one extra R2 read, only for stale requests.
- **Dependency:** this changes the pointer shape that P1-11 writes, so P1-11 has to land first, or P1-12 updates `pointer.ts` too.

## 3. Security headers

**Origins the renderer uses** [V, repo]:

| Directive         | Origin                                                                                               | Where                                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| script-src        | `https://challenges.cloudflare.com` (Turnstile `api.js`, injected on first form use)                 | `packages/sections/src/contact-form/turnstile.ts`                                                                                            |
| frame-src         | `https://challenges.cloudflare.com`, `https://www.openstreetmap.org` (click-to-load embed)           | `turnstile.ts`, `packages/sections/src/hours-contact-map/map-embed.tsx`                                                                      |
| connect-src       | forms API: `https://api.alahillah.com` (live), the dev api Worker address (demos)                    | `form-client.tsx` (`fetch`, not a native submit), `apps/site-renderer/lib/build-config.ts`, `docs/runbooks/workers.md` §7, `environments.md` |
| inline script     | Next bootstrap `self.__next_f.push(...)`, different on every page                                    | built HTML                                                                                                                                   |
| inline style      | `style=` on `<html>` (theme variables) and on images (`object-position`)                             | `app/[locale]/layout.tsx`, `core/image.tsx`                                                                                                  |
| none needed       | JSON-LD (`application/ld+json` doesn't execute); Google Maps, `wa.me` and social links (navigations) | `page.tsx`, `hours-contact-map/component.tsx`                                                                                                |
| img-src, font-src | same origin (`/_img/`, self-hosted woff2)                                                            | `core/image.tsx`, `@alahillah/ui/fonts`                                                                                                      |

**Facts:**

- **Turnstile:** its CSP reference lists only `script-src` and `frame-src https://challenges.cloudflare.com` [V] (turnstile/reference/content-security-policy, updated 2026-05-05). The widget page loosely says "allow connections", so check for `connect-src` violations in the E2E [U].
- **Next static export and nonces:** the guide says "Static pages are generated at build time … so no nonce can be injected", and it documents `script-src 'self' 'unsafe-inline'` for that case [V].
- **`experimental.sri` doesn't help:**
  - it hashes external bundles, not the inline `__next_f` scripts [I];
  - it is reportedly webpack-only [U], and our build uses Turbopack;
  - the guide marks it experimental [V].
- **Grades:**
  - Mozilla Observatory: script `'unsafe-inline'` costs −20, and style-only `'unsafe-inline'` costs 0. The scoring doc is from 2024 and may be outdated.
  - securityheaders.com: since 2023, style `'unsafe-inline'` no longer blocks A+ [V, Helme 2023]. Script `'unsafe-inline'` caps the grade [U].
- **HSTS:**
  - preload needs `includeSubDomains` plus the base domain, and "cannot easily be undone" [V hstspreload.org];
  - the Cloudflare zone HSTS setting's interaction with a header the Worker sets is not documented [U]. Duplicate headers would fail preload checks.
- **COOP and COEP:**
  - COOP `same-origin` affects only `window.open` popups, and we open none [V MDN];
  - Turnstile under COOP `same-origin` was not found tested anywhere [U], so check it in the E2E;
  - COEP `require-corp` would break the Turnstile and OSM iframes, so don't set it.
- **Permissions-Policy:** `()` also disables a feature for every iframe [V MDN]. Turnstile and OSM need none of the features we disable [I].

**Proposed live set:**

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com;
  style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';
  connect-src 'self' <FORMS_API_ORIGIN>; frame-src https://challenges.cloudflare.com https://www.openstreetmap.org;
  object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
```

- **Demo set:** the same, except `connect-src` uses the dev api origin and HSTS is `max-age=86400`, so the preview domain is never pinned for long.
- **Forms API origin:** a router var per deployment (`FORMS_API_ORIGIN`), not hard-coded. A test checks that it matches what the build action writes into `plan.json`. A mismatch would silently break every form.
- **HSTS:**
  - no `includeSubDomains` and no `preload` by default, on either path;
  - on path B we only serve `www`;
  - on path A the customer may add subdomains later, so `includeSubDomains` only after an audit, and preload only on written request;
  - the router owns HSTS, and the zone HSTS setting stays off. Check with `curl` that exactly one header is sent.
- **`blob:` dropped** from `img-src`: no renderer code creates blob URLs [I]. Re-grep a fresh `build:sample` export before finalising `img-src` and `style-src`.
- **Router's own pages** (404, 410, unlock form, unavailable, suspended): a strict CSP, `default-src 'none'; style-src 'sha256-<hash of the inline style>'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`. The hash is computed once from the constant stylesheet in `pages.ts`, and a test fails if the stylesheet changes without the hash.
- **`X-Release`:** keep it on live sites. It reveals only an opaque id. The release workflow and the rollback proof (AC 3) read it, and the cost is negligible [I]. This is a user decision (section 10).

**Later (follow-up):** a build step that hashes each page's inline scripts and writes a per-page `<meta http-equiv="Content-Security-Policy">`. A meta policy combines with the header policy as an intersection, so it can only tighten. That would lift the Observatory grade to A+.

## 4. Observability, PDPL and alerting

**Facts** [V] (workers/observability/logs/workers-logs/, wrangler configuration, query-builder):

- **Invocation logs:** `observability.logs.invocation_logs: false` turns them off, and `console.*` lines stay. An invocation log records `<Method> <URL>` with request and response metadata. The client IP is [U], so assume it is recorded.
- **Retention:** 3 days on Free and 7 days on Paid. Free allows 200k events per day.
- **Pricing change:** "Starting December 1, 2026, Workers Logs moves to Cloudflare Observability pricing". Re-check before launch.
- **Alerting:** Cloudflare Notifications has **no Workers error-rate alert**. The error-rate alerts are Enterprise and zone-based [V notifications/notification-available].
- **Metrics:** the GraphQL dataset `workersInvocationsAdaptive` gives `sum { requests errors }` by `scriptName`, `status` and `datetime` [V]. The token needs "Account Analytics Read" [U name].

**Recommendation:**

- **wrangler config:** copy the `apps/api` block to the router, at the top level and in `env.dev`, because `observability` inheritance is not documented:
  `{ enabled: true, head_sampling_rate: 1, redact_query_string: true, logs: { enabled: true, invocation_logs: false }, traces: { enabled: false } }`.
- **Structured logs:** one JSON line per notable event (`router_error`, `invalid_route`, `demo_secret_missing`, `unlock_rate_limited`, `skew_fallback`), with hostname, slug and release only. Never the IP, `Cookie`, `Referer` or query string.
- **Alerting:** `router-health.yml`, a GitHub Actions cron every 15 min that queries the last 30 min for `alahillah-router`.
  - It fails when `errors / requests` is above a threshold and requests are above a minimum. GitHub's failed-run email is the alert.
  - It needs a read-only analytics token.
  - The status values for thrown exceptions are [U]: inspect a real response first.
  - Under ADR-0011, a production token waits for the launch gate, so the job fails closed until then, like `deploy-api`.

## 5. Rate-limiting `/__demo/unlock`

**Facts** [V] (workers/runtime-apis/bindings/rate-limit/; changelog 2025-09-19 "GA"):

- **Config:** `ratelimits: [{ name, namespace_id, simple: { limit, period: 10 | 60 } }]`. It needs wrangler ≥ 4.36.
- **Semantics:** counted per location and eventually consistent. `limit()` adds no network round trip.
- **Shared counters:** a `namespace_id` is shared account-wide. The api Worker uses 1001 and 1002.
- **Free plan:** `deploy-api` already deploys `ratelimits` successfully to the Free dev account [V repo runs]. Whether it is **enforced** at runtime on Free is [U].
- **Alternative:** a WAF rule on Free allows one rule per zone (IP only, 10 s) and is managed outside git.

**Recommendation:**

- Binding `UNLOCK_LIMIT`, `namespace_id` 1003, 5 per 60 s, keyed `<hostname>:<CF-Connecting-IP>`. The key is never logged.
- Check it **before** reading the body or running PBKDF2.
- Return 429 with `Retry-After: 60` and the bilingual password page.
- If the binding throws, fail open with an error log, like the api Worker.
- Declare it in both environments.
- Deployed check: the 6th wrong attempt within a minute gets a 429.

## 6. Routes, Custom Domains and the SaaS zone

**Facts:**

- **Route specificity:** the most specific pattern wins. A route **without a script** negates a broader one [V workers/configuration/routing/routes/]. Whether wrangler can declare a script-less route is [U]; the API can.
- **Route vs Custom Domain:** on the same host, the route wins [V].
- **Custom Domains:** apex and `www` are separate entries. An existing CNAME blocks creation [V].
- **`wrangler deploy`** [V wrangler source, `deploy-helpers/src/triggers/publish-routes.ts`]:
  - routes are published with `PUT …/routes` ("will delete previous routes on this script");
  - Custom Domains go through a `changeset?replace_state=true` + `PUT /domains/records`;
  - in a non-interactive run (CI) it sets `override_existing_origin` and `override_existing_dns_record` to true;
  - whether the PUT deletes Custom Domains missing from config is [U].

**Recommendation:**

- **What goes in `wrangler.jsonc`:** only our own fixed routes. These are the dev wildcard `*.a-hillah.com/*`, and for production the SaaS-zone route once path B is proven.
- **Never customer hostnames** in config (rule 1, and the deploy behaviour above).
- **Path A:** `scripts/domains` creates and removes the apex and `www` Custom Domains through `PUT/DELETE /accounts/{id}/workers/domains`.
- **Path B exclusions:** our own hostnames on the SaaS zone (api, agency site) get script-less routes created by the domain scripts. Alternative (design inference): use a SaaS zone separate from `alahillah.com`, so `*/*` never meets our own hostnames. This is a user decision (section 10).

## 7. Deploy job

- **Model:** copy `.github/workflows/deploy-api.yml` [V repo] as `deploy-router.yml`.
  - Dev: deployed by `workflow_run` after `validate` on `main`.
  - Prod: `workflow_dispatch` only, with an actor check, a typed confirmation and a fail-closed credentials check.
  - Both run `pnpm --filter @alahillah/router exec wrangler deploy [--env dev]`, then a smoke request that reads a router-only header.
  - No `wrangler-action`, which would be a new dependency.
  - The dev job replaces `spike-deploy-router.yml`.
- **Approval:** GitHub Environments with required reviewers need GitHub Team for private repositories [V docs.github.com manage-environments]. Until the ADR-0011 gate, the typed confirmation plus the actor check stands in. At the gate, add `environment: production` with required reviewers and "Prevent self-review".
- **Deploy token:**
  - Workers Scripts Edit and Account Settings Read (account);
  - Workers Routes Edit on the router's zones [V permissions reference].
  - No DNS permission. The domain scripts use a separate token.
- **Prod blocker:** the top-level (prod) config still has no KV or R2 bindings or routes. P1-12 adds the bindings; the prod routes wait for the path B proof.

## 8. HTTP → HTTPS

**Facts** [V ssl/edge-certificates/additional-options/always-use-https/; cloudflare-for-saas …/enforce-mtls/]:

- Always Use HTTPS redirects every host of the zone and is on every plan.
- Whether it covers SaaS custom hostnames is [U].
- A minimum TLS version can be set per custom hostname, overriding the zone's setting.

**Runbook:**

- **Path A zones:**
  - SSL mode Full (strict);
  - Always Use HTTPS on;
  - Automatic HTTPS Rewrites on;
  - minimum TLS 1.2;
  - Browser Cache TTL "Respect Existing Headers";
  - zone HSTS off (the router sends it).
- **SaaS zone:** the same settings, then prove it with `curl -I http://<custom hostname>/`. If the zone setting does not apply, add an in-router `http:` → `https:` 308 for non-demo hosts.

## 9. Live proofs still blocking (from P0-04 §11, unchanged)

| Proof                                                                                                                                                              | Needed for                        | Needs                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------- |
| Path B: router as SaaS origin on a real custom hostname                                                                                                            | path B, the production SaaS route | a test domain at a non-Cloudflare registrar; a card on the account (SaaS) |
| `request.url` / `Host` on SaaS hostnames; Cache API HIT there                                                                                                      | the router's hostname lookup      | as above                                                                  |
| Certificate issuance time (Custom Domains, SaaS)                                                                                                                   | the launch runbook                | test domains                                                              |
| Custom Domain + pattern routes in one Worker                                                                                                                       | the prod `wrangler.jsonc`         | a test zone in the account                                                |
| Always Use HTTPS on custom hostnames; one HSTS header; zone Browser Cache TTL vs Worker headers (ETag 304 under compression: ✅ on the dev deployment, section 12) | runbook settings                  | a test domain                                                             |
| `ratelimits` enforced on Free                                                                                                                                      | the unlock limit                  | the dev deploy (no purchase)                                              |
| AC 4: securityheaders.com + Observatory on a production test domain, both locales                                                                                  | P1-12 done                        | a production test domain                                                  |

## 10. Decisions for the user (before the plan)

1. **Canonical host shape.** The prompt lists `canonicalHost` inside the site pointer. P0-04 built a separate redirect pointer `{ redirect: "<canonical host>" }` for the non-canonical host, plan §19.2 already says so, and it keeps both hosts on the same release. **Recommend keeping the redirect pointer** and noting the deviation.
2. **Domain scripts.** The prompt asks for `scripts/domains/{add,status,remove}.mjs`. What exists is `apps/router/scripts/domains.ts` (`create`, `status`, `list`; path B only; tested in `pnpm verify`). **Recommend** extending `domains.ts` with path A (Custom Domains), `remove` and dry-run-by-default, and adding thin entry points under `scripts/domains/` only if the root `scripts/` folder is wanted.
3. **Version-skew fallback** (section 2), which needs a `previous` field written by P1-11's `pointer.ts`.
4. **`X-Release` on live sites:** keep it (recommended) or drop it.
5. **SaaS zone:** exclude our own hostnames with script-less routes on `alahillah.com`, or use a separate zone for customer CNAMEs.
6. **Buying test domains and adding a card** for the live proofs and AC 4.

## 11. Decisions and what was built (2026-10-11)

Decisions (user, 2026-10-11): keep the redirect pointer (no `canonicalHost`); extend `domains.ts` with thin `scripts/domains/*.mjs` entry points; build the version-skew fallback with a `previous` pointer field; keep `X-Release`; decide the SaaS-zone exclusion with the path B proof; check the CSP against the renderer's real pages, not only a deployed demo.

Built: suspended mode; `previous` (router and `pointer.ts`); the `_next/static/` fallback; the CSP and header set of section 3 (forms api origin from `FORMS_API_ORIGIN`, a hashed stylesheet CSP for the router's own pages); `UNLOCK_LIMIT` (namespace 1003); router observability as in the api Worker and `src/log.ts`; `domains.ts` path A, `remove`, dry run by default; `deploy-router.yml` (replaces `spike-deploy-router.yml`); `router-health.yml` (hourly, not every 15 minutes: scheduled runs use GitHub Free minutes); runbook sections.

Deviations from this note:

- **Alerting window:** one hour, every hour (section 4 suggested 15/30 minutes); Workers Issues added after the code review (below).
- **AC 2 (CSP vs forms, Turnstile and maps):** demo forms are off in dev until the security precondition of workers.md §3.1 step 0 is met, and the preview Turnstile widget does not exist yet, so no deployed demo can exercise them. Instead `apps/router/e2e/csp.spec.ts` serves the renderer's sample export (contact form, Turnstile, the map) through the real router Worker in the pinned browser, EN and AR at 360 and 1280 px. Third parties are faked, but the browser checks CSP before a request leaves, so a missing origin still fails: verified by removing the map origin from `frame-src`, which made the test fail. A deployed-site run stays open until demo forms are on.
- **`ratelimits` locally:** wrangler's harness enforces the binding, so the 429 path is tested; enforcement on the deployed Free account is checked by workers.md §9.6 step 1.
- **Suspension:** the router and `pointer.ts --mode suspended` support it; no workflow suspends yet (follow-up).

Review round (2026-10-11):

- **Alerting (code review, Major):** the router answers its own errors with a 503 page, so the GraphQL invocation statuses (`success`, `clientDisconnected`, `scriptThrewException`, `exceededResources`, `internalError` [V] workers/observability/metrics-and-analytics/) never show them; no response-status dimension is documented for `workersInvocationsAdaptive`. Options were Workers Issues, the Workers Observability telemetry query API (needs a **Workers Observability Write** token even to query [V] api/resources/workers/subresources/observability/subresources/telemetry/methods/query/), or keeping the gap. **User decision: Workers Issues** [V] workers/observability/issues/ (updated 2026-09-30): "When a Worker throws an uncaught exception, fails an invocation, returns a `5xx` response, or logs an error, Issues records the failure"; open beta, free; needs wrangler ≥ 4.134 (installed 4.147.0); automations go to a coding agent, a generic webhook, chat or incident tools, **not email** [V] …/issues/automations/; occurrence details (including "invocation and request details") are kept 7 days [V] …/issues/investigate/. PDPL: this is the kind of request data the invocation logs would hold, accepted by the user for error occurrences only. `router-health` stays for exceeded resources.
- **Unlock rate limit (security review L1):** IPv6 clients counted by /64, plus `UNLOCK_HOST_LIMIT` (30 a minute per demo host, namespace 1004); fail-open is unit-tested.
- **Other fixes:** the smoke test accepts the router's 200 or 404 (spike-demo-gate may keep a pointer on the workers.dev host); the CSP E2E submits the real contact form; `forms_origin_invalid` is logged once per isolate; the dev deployment sends the one-day HSTS on every response; `pointer.ts` refuses to suspend a demo (it would drop its password and expiry); `X-Release-Fallback` marks files served from the previous release; the CSP origin scan also covers `packages/ui`, `modules` and `engine`.

## 12. Dev deployment results (2026-10-11)

After PR #40 merged (`1f91814`), `deploy-router` run [38164272472](https://github.com/alahillah-org/alahillah-studio/actions/runs/38164272472) deployed `alahillah-router-dev`. Its smoke test passed on the first attempt with a **200**: the `workers.dev` host still has a site pointer (spike-demo-gate), which the code review predicted; the smoke test accepts 200 or 404 with the router's headers.

Checks on `https://p0-05-test.a-hillah.com/en/` (a demo, so `noindex`):

| Check                                     | Result                                                                                                                                                                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HSTS                                      | `max-age=86400` ✅ (one day on the preview domain)                                                                                                                                                                                                               |
| CSP                                       | the site CSP with `connect-src 'self' https://alahillah-api-dev.alahillah-dev.workers.dev`, Turnstile and OpenStreetMap ✅                                                                                                                                       |
| Other headers                             | `x-robots-tag: noindex, nofollow`, `x-content-type-options: nosniff`, `x-release` with the live release, HTML `cache-control: public, max-age=0, must-revalidate` ✅                                                                                             |
| ETag under compression                    | with `Accept-Encoding: gzip, br` the edge returns a **weak** ETag (`W/"…"`); sending it back in `If-None-Match` answers **304** ✅. Resolves the section 1 question: Cloudflare weakens the R2 ETag on compressed Worker responses, and revalidation still works |
| Unknown host (`nobody-here.a-hillah.com`) | the router's 404 with the strict page CSP and the one-day HSTS ✅                                                                                                                                                                                                |
| Unlock rate limit on Free                 | not checked: no dev demo has a password yet (workers.md 9.6 step 1)                                                                                                                                                                                              |

Alerting:

- `router-health` run [38164599077](https://github.com/alahillah-org/alahillah-studio/actions/runs/38164599077) with `CF_DEV_ANALYTICS_TOKEN` (Account Analytics Read only): `{"script":"alahillah-router-dev","windowMinutes":60,"requests":15,"failed":0,"rate":0,"healthy":true}`. The token permission and the GraphQL query are confirmed; production is skipped until the launch gate.
- Workers Issues is on for `alahillah-router-dev` (0 issues). Two automations post to the Slack destination `router-alerts` (private channel `#router-alerts`, app "Cloudflare alerts"): occurrence threshold 10, and recurrence after 24 hours of inactivity (the dashboard's unit is hours). Cloudflare's test message arrived in the channel.
- Cost: Issues is free in open beta, price afterwards unpublished [V] workers/observability/issues/. The Slack workspace's paid-plan trial ends 2026-11-09; without a card it returns to Free (10 app integrations, 90 days of history), from third-party guides, not Slack's own current page [U].

## Sources

- Cloudflare: workers/runtime-apis/cache/ · workers/cache/cache-keys/ · workers/platform/limits/ · workers/runtime-apis/request/ · cache/concepts/cache-control/ · cache/concepts/default-cache-behavior/ · cache/how-to/edge-browser-cache-ttl/ · cache/reference/etag-headers/ · cache/interaction-cloudflare-products/workers/ (read through a summary only) · r2/buckets/public-buckets/ · cloudflare-for-platforms/cloudflare-for-saas/start/advanced-settings/worker-as-origin/ · …/security/certificate-management/enforce-mtls/ · workers/testing/vitest-integration/ · turnstile/reference/content-security-policy/ · turnstile/concepts/widget/ · turnstile/troubleshooting/testing/ · ssl/edge-certificates/additional-options/http-strict-transport-security/ · ssl/edge-certificates/additional-options/always-use-https/ · workers/examples/security-headers/ · workers/observability/logs/workers-logs/ · workers/observability/query-builder/ · workers/wrangler/configuration/ · workers/runtime-apis/bindings/rate-limit/ · changelog/post/2025-09-19-ratelimit-workers-ga/ · waf/rate-limiting-rules/ · notifications/notification-available/ · analytics/graphql-api/tutorials/querying-workers-metrics/ · workers/configuration/routing/routes/ · workers/configuration/routing/custom-domains/ · api/resources/workers/subresources/domains/ · workers/ci-cd/external-cicd/github-actions/ · fundamentals/api/reference/permissions/ (all https://developers.cloudflare.com/…)
- Wrangler source: https://github.com/cloudflare/workers-sdk/blob/main/packages/deploy-helpers/src/triggers/publish-routes.ts, …/deploy.ts; https://github.com/cloudflare/workers-sdk/issues/15618
- Next.js: https://nextjs.org/docs/app/guides/content-security-policy, …/guides/self-hosting, …/guides/static-exports, …/api-reference/config/next-config-js/deploymentId; installed `next/dist/docs/01-app/02-guides/content-security-policy.md` (16.3.7)
- GitHub: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments
- MDN: Cross-Origin-Opener-Policy, Permissions-Policy, Practical implementation guides/CSP, observatory/docs/tests_and_scoring; https://raw.githubusercontent.com/mozilla/http-observatory/main/httpobs/docs/scoring.md (2024-02-27)
- https://hstspreload.org/ · https://scotthelme.co.uk/a-balanced-approach-new-security-headers-grading-criteria/ (2023-11-08)
- npm registry (2026-10-11): `wrangler` 4.149.0, `vitest` 5.0.3, `@cloudflare/vitest-plugin` 1.4.0
- Repo: `apps/router/src/*`, `apps/router/wrangler.jsonc`, `apps/api/wrangler.jsonc`, `.github/workflows/deploy-api.yml`, `.github/actions/build-site/action.yml`, `packages/sections/src/contact-form/*`, `packages/sections/src/hours-contact-map/*`, `apps/site-renderer/lib/build-config.ts`, `docs/runbooks/{workers,environments,domain-onboarding}.md`
