# P0-03 research: static release pipeline (export, R2 upload, KV pointer, router Worker)

Date: 2026-10-01 · Prompt: [P0-03](../prompts/phase-0/P0-03-spike-static-release-pipeline.md) · Decisions it builds on: [ADR-0003](../adr/0003-static-release-per-version.md), [ADR-0011](../adr/0011-github-free-until-launch.md), [ADR-0012](../adr/0012-cloudflare-prod-and-dev-accounts.md) · Earlier evidence: [P0-00 Cloudflare](2026-09-29-p0-00-cloudflare.md) sections 4–5 (R2, tokens; not repeated here).

Installed: next 16.3.7, react 19.3.0, wrangler 4.143.0 (workerd 1.20260926.1, miniflare 5.20260926.0-alpha transitive), vitest 5.0.2, TypeScript 6.0.3, turbo 2.11.5, Node 24.21.0. Runner image checked: GitHub `ubuntu-24.04` 20260920.314.1.

Source tags: **[D]** `apps/site-renderer/node_modules/next/dist/docs/01-app/`; **[N]** `apps/site-renderer/node_modules/next/dist/` (compiled source, 16.3.7); **[W]** installed wrangler 4.143.0 (`--help` output and `wrangler-dist/cli.js`); **[CF]** `https://developers.cloudflare.com/<path>` with the page's own "Last updated" date; **Local** = run in workerd through wrangler's `createTestHarness`, not production proof. Everything was fetched or run on 2026-10-01.

## Summary

1. **Renderer.** Root layout stays in `app/[locale]/layout.tsx` (no `app/layout.tsx`, no `app/page.tsx`); one route `app/[locale]/[[...slug]]/page.tsx` with top-down `generateStaticParams`. The snapshot is read at build time from `SITE_SNAPSHOT_PATH` with `node:fs` in a `server-only` module. No `out/index.html` is produced, so the router redirects `/`.
2. **Upload.** `aws s3 cp --recursive` (preinstalled on the runner) against the R2 S3 endpoint with a bucket-scoped R2 token. Not `wrangler r2 object put` (one process per file, no conditional write, account-wide token).
3. **Never overwrite.** A unique release id, an empty-prefix check, a completion marker written with `If-None-Match: *`, and a key and size diff after upload. R2 tokens cannot forbid overwrite or delete; bucket lock can, but is not used in the spike.
4. **Pointer.** KV `host:<hostname>` → `{ slug, release, mode }`, written through the Cloudflare REST API (or `wrangler kv key put --remote`; **without `--remote` wrangler writes to the local simulator and still exits 0**). Other locations see the change within "up to 60 seconds or more"; the router reads with `cacheTtl: 30` (the minimum).
5. **Router.** R2 binding with `onlyIf`/`range` from the request, Cache API keyed on slug + release + path, an extension → content-type table, per-segment path validation, security headers, `X-Robots-Tag: noindex, nofollow` for demos.
6. **Tests.** `@cloudflare/vitest-plugin` (formerly `vitest-pool-workers`) does **not** support Vitest 5. Use `createTestHarness` from the installed wrangler in plain Vitest 5 (no new dependency), plus unit tests of pure functions.
7. **GitHub.** Repository secrets with `DEV` names (no environments on Free, ADR-0011); `workflow_dispatch` needs the file on the default branch (workaround below); each job is billed in whole minutes.

## 1. Next.js 16.3.7 static export

- **Unsupported features** ([D] `02-guides/static-exports.md`; behaviour read in [N]): server actions, intercepting routes, `dynamic = "force-dynamic"`, dynamic APIs in a page (`dynamic` defaults to `'error'` under export), a dynamic segment without `generateStaticParams`, `generateStaticParams` returning `[]` (E1454), a params object missing a key (E1455), an explicit `dynamicParams = true` (E393) and the default image loader without `unoptimized` all **fail the build**. `rewrites`, `redirects` and `headers` in `next.config` only **warn** and are not applied, so the router must set headers itself ([N] `server/config.js:476-486`).
- **Output layout** with `trailingSlash: true`: `/en/about/` → `out/en/about/index.html` plus `index.txt` (RSC payload) and per-segment `__next.<segment>.txt` files ([N] `export/index.js:760-790`). `.next/static` → `out/_next/static/`; `public/` → `out/`. The client fetches `<path>/__next.*.txt`; in export mode it ignores the Content-Type and treats a non-OK status as a miss ([N] `client/components/segment-cache/cache.js`), so **missing `.txt` must be a real 404**, never an HTML fallback with 200.
- **Root layout under `[locale]`** is documented ("can be under a dynamic segment", [D] `03-api-reference/03-file-conventions/layout.md`). Consequences: no `out/index.html`; the built-in 404 (`out/404.html`) is wrapped in Next's default `<html><body>`: English only, no `lang`, `dir` or CSS (inferred from [N] `build/webpack/loaders/next-app-loader/index.js:282-293`). `experimental.globalNotFound` is still experimental in 16.3.7 and cannot know the locale. A normal per-locale page that the router serves with status 404 is the only locale-correct option without a flag.
- **Catch-all** `[[...slug]]` works under export; the home page must be emitted as `{ slug: [] }` (key present). It cannot coexist with `app/[locale]/page.tsx` ([N] `shared/lib/router/utils/sorted-routes.js:53`). Every `generateStaticParams` call must return at least one entry, so a locale with no published page is left out of the layout's list. Set `dynamicParams = false` explicitly (docs and code disagree on the default; [N] `build/static-paths/app.js:566-575`).
- **Snapshot input.** Only `NEXT_PUBLIC_*` variables and `next.config` `env` are inlined into client JavaScript ([D] `02-guides/environment-variables.md`; [N] `lib/static-env.js`). A server-side `process.env.SITE_SNAPSHOT_PATH` stays a build-time lookup; values reach `out/` only if rendered. `node:fs` in Server Components and `generateStaticParams` is the documented pattern ([D] `01-getting-started/08-caching.md`). `next build` runs with `cwd` = the app directory and its worker processes inherit env and cwd ([N] `lib/worker.js:79-106`). `import "server-only"` needs no package ([N] `build/create-compiler-aliases.js:220-228`).
- **Turborepo** 2.11.5 runs tasks in strict env mode: a variable not listed in `env` is hidden from the task and not hashed, so `turbo run build` could restore an `out/` built from another snapshot (`node_modules/turbo/docs/crafting-your-repository/using-environment-variables.mdx`). CI calls the package script directly.
- **Build knobs.** Turbopack is the default for `next build` in 16; the build file-system cache lives in `.next/cache/turbopack` ([D] `02-guides/upgrading/version-16.md`, `turbopackFileSystemCache.md`). No source maps by default ([N] `server/config-shared.js:128`). Avoid `next/font/google` (downloads at build time).
- **Security release.** next 16.3.8 (2026-09-30) fixes server-runtime advisories (image-optimizer SSRF High; others Medium/Low). A static export has no Next server at runtime, so the exposure is the build machine and `next dev` (`gh release view v16.3.8 --repo vercel/next.js`). Follow-up, not this prompt.
- **Version skew.** HTML served just before a switch can request `_next/static/*` chunks that exist only in the old release. Not solved in the spike (follow-up for P1-12).

## 2. Router Worker platform facts

- **R2 binding** ([CF] `r2/api/workers/workers-api-reference/`, Jul 31, 2026; `workers-api-usage/`, Aug 25, 2026): `get(key, { onlyIf: request.headers, range: request.headers })` returns an `R2Object` **without `body`** when a precondition fails. The docs example answers 412 for every failure; RFC 9110 §13.1.2 requires **304** for a false `If-None-Match`/`If-Modified-Since` on GET/HEAD. `If-Range` is ignored by R2. Locally, `object.range` is set even for full reads, and invalid, multi or unsatisfiable ranges return the whole object. Use `httpEtag` (quoted) in responses.
- **KV** ([CF] `kv/api/read-key-value-pairs/`, Jun 22, 2026; `kv/concepts/how-kv-works/`, Apr 21, 2026): `cacheTtl` minimum 30 s, default 60 s. "Changes may take up to 60 seconds or more to be visible in other global network locations as their cached versions of the data time out." Writes are immediately visible at the location that made them; negative lookups are cached too. KV Free: 100,000 reads/day, 1,000 writes/day, 1 write/s per key ([CF] `kv/platform/limits/`, Apr 21, 2026).
- **Cache API** ([CF] `workers/runtime-apis/cache/`, Aug 14, 2026): the old "no-op on `*.workers.dev`" sentence was removed on 2025-03-05 (cloudflare-docs commit 935b0366c), but the page only promises custom domains. **Verify on the deployed Worker** with an `x-cache` debug header. Cache contents stay in one data centre. `put` throws for a 206; `match` answers 304/206 only if the conditional/range headers are on the key `Request` (Local). Never cache 404s or redirects.
- **Do not enable `cache.enabled`** (2026 "Workers Caching"): its key leaves out the request host ([CF] `workers/cache/cache-keys/`, Jul 6, 2026), so it would serve one tenant's `/en/` to another on this router.
- **Path traversal.** In workerd, `new URL().pathname` already collapses `..`, `%2e%2e`, `.%2e`, `%2e.` and turns `\` into `/` (WHATWG URL spec, 10 Sep 2026), but `%2f`, `%5c`, `%00` and `//` stay encoded, and `%2e%2e%2f` decodes to `../` (Local, raw HTTP). Whether Cloudflare's zone URL normalisation applies on `workers.dev` is undocumented. So the router decodes each segment and rejects empty, `.`, `..`, dot-prefixed (except `.well-known`), and any segment containing `/`, `\` or control characters; and it validates the KV `slug` and `release` with strict patterns so a bad KV value cannot widen the prefix.
- **Content types.** aws-cli and rclone guess types from the runner's MIME database; with `X-Content-Type-Options: nosniff` a wrong type breaks scripts and styles. The router's extension table wins; stored `httpMetadata.contentType` is only a fallback. Next 16.3.7 export accepts `text/plain` for RSC `.txt` files ([N] `client/components/router-reducer/fetch-server-response.js`).
- **Security headers.** `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, HSTS `max-age=31536000` (no preload; `.dev` is on the HSTS preload list anyway), `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and a CSP adapted from Next's "without nonces" example (`script-src 'self' 'unsafe-inline'`: nonces need dynamic rendering, [D] `02-guides/content-security-policy.md`). Cloudflare's own security-headers example sets `COOP: same-site`, which is not a valid value (MDN, Jul 12, 2026): do not copy it. `X-Robots-Tag: noindex, nofollow` on every demo response; never block demos in robots.txt (Google Search Central, block-indexing, 2025-12-10).
- **workers.dev and deploy** ([CF] `workers/configuration/routing/workers-dev/`, Sep 22, 2026; `workers/wrangler/configuration/`, Sep 30, 2026): env `dev` of `alahillah-router` deploys as `alahillah-router-dev`; bindings are not inherited across environments; with bindings only in `env.dev`, run `wrangler types --env dev` or they become optional. A human registers the account's `workers.dev` subdomain once; a non-interactive deploy fails without it ([W]). Deploying needs no permission on bound KV/R2 ([CF] `workers/authorization/workers/`, Sep 15, 2026). Auto-provisioning (omit the KV `id`) does not write ids back to the repository, so the KV namespace is created by hand and its id committed.

## 3. Testing the Worker

- Cloudflare's testing hub ([CF] `workers/testing/`, Jul 27, 2026) recommends the Vitest integration for unit tests and `createTestHarness()` for integration tests "from any Node.js test runner".
- `@cloudflare/vitest-pool-workers` is now `@cloudflare/vitest-plugin` (1.3.4, MIT). Both peer `vitest ^4.1.0`; **Vitest 5 is not supported** (cloudflare/workers-sdk#15618 open on 2026-10-01). The plugin also pins its own wrangler 4.145.0. Not used.
- `createTestHarness` is exported by the installed wrangler 4.143.0 ([W] `wrangler-dist/cli.d.ts`; [CF] `workers/wrangler/api/`, Sep 28, 2026). It bundles the real Worker, runs it in workerd, exposes `getWorker().getEnv()` to seed KV and R2, and `reset()` between tests. Verified under Vitest 5.0.2 (Local, about 4 s start-up). `server.fetch` goes through Node's URL parser, so hostile paths are sent with raw `node:http`, and the path function is unit-tested directly.

## 4. Uploading a release to R2 from CI

|                   | `wrangler r2 object put --remote`                                               | `aws s3 cp --recursive` (chosen)                        | `rclone copy`                                    |
| ----------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| On `ubuntu-24.04` | via lockfile                                                                    | **preinstalled**, aws-cli 2.36.49                       | not installed (pin v1.75.1 by SHA-256 if needed) |
| Token             | Workers R2 Storage Edit, account-wide                                           | R2 token, **one bucket**, Object Read & Write           | same R2 token                                    |
| Many files        | one Node process per file, no directory mode ([W] `--help`); ~1.35 s start each | one process, parallel transfers                         | one process, `--transfers N`                     |
| Content-Type      | only with `--content-type`                                                      | guessed by extension; override per pattern              | Go `mime`, fallback `application/octet-stream`   |
| Conditional PUT   | none                                                                            | `s3api put-object --if-none-match '*'` (not on `s3 cp`) | `--header-upload "If-None-Match: *"` (untested)  |

- **Checksums.** aws-cli ≥ 2.23 sends CRC checksums by default. R2 added CRC-64/NVME on 2025-07-03 and the S3 compatibility page (Jul 31, 2026) lists it; the `WHEN_REQUIRED` bug was fixed in aws-cli 2.23.5 (boto/s3transfer#327). Set `AWS_REQUEST_CHECKSUM_CALCULATION=when_required` and `AWS_RESPONSE_CHECKSUM_VALIDATION=when_required` anyway.
- **Never overwrite** ([CF] `r2/api/tokens/`, Sep 28, 2026; `r2/api/s3/api/`, Jul 31, 2026; `r2/buckets/bucket-locks/`, Apr 30, 2026): an Object Read & Write token can list, write and (assumed) delete; no write-without-overwrite level exists. R2 lists `If-None-Match` on PutObject (wildcard support only in a 2022 release note): **probe that a second put returns 412**. Bucket lock rules (Age, Date, Indefinite; per prefix) block overwrite **and** delete; an Indefinite rule makes customer data erasure and bucket cleanup impossible. Not used in the spike; decide in P1-11.
- **Location.** Hints are `wnam enam weur eeur apac oc`; there is no Middle East hint, and a hint is honoured only when a bucket name is first created ([CF] `r2/reference/data-location/`, Aug 19, 2026). The P0-00 note proposed `weur` (near Supabase Frankfurt).

## 5. KV pointer from CI

- REST: `PUT /accounts/{account_id}/storage/kv/namespaces/{namespace_id}/values/{key}` with `metadata`, permission Workers KV Storage Write (dashboard: Edit) ([CF] API reference, KV values update; `fundamentals/api/reference/permissions/`, Sep 16, 2026). `wrangler kv key put` calls the same endpoint but costs a Node start and defaults to the local simulator without `--remote` ([W] `isLocal(args, defaultValue = true)`).
- Read-after-write through REST is not documented as consistent. Rollback time is measured by polling the real hostname for the served release.

## 6. GitHub Actions

- **Secrets.** Environments are not available for a private repository on Free (GitHub docs, manage-environments), so the spike uses repository secrets `CF_DEV_API_TOKEN`, `R2_DEV_ACCESS_KEY_ID`, `R2_DEV_SECRET_ACCESS_KEY` (ADR-0011, secrets inventory section 1). Pass each secret only to the step that needs it.
- **Inputs.** Never interpolate `${{ inputs.* }}` inside `run:`; pass through `env:` and validate with a pattern (GitHub docs, secure-use).
- **Concurrency.** `group: site-<slug>`, `cancel-in-progress: false`; a third dispatch replaces the pending second one.
- **Dispatching before merge.** "This event will only trigger a workflow run if the workflow file exists on the default branch" (GitHub docs, events-that-trigger-workflows). Community workaround (thomaslevesque.com, 2024-04-25, unverified here): a temporary `pull_request` trigger registers the workflow when the pull request runs it, after which `gh workflow run <file> --ref <branch>` works. Fallback: merge a no-op stub to `main`.
- **Versions.** `actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.0, `actions/setup-node` v7.0.0, `actions/cache` v6.1.0 are current (`gh api …/releases/latest`). Workflows that hold deploy tokens pin by commit SHA. `ubuntu-latest` moves to Ubuntu 26.04 from 2026-10-19 (actions/runner-images#14748), so pin `ubuntu-24.04`. `cloudflare/wrangler-action` is not needed: the lockfile's wrangler runs with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
- **Minutes.** Free organization, private repository: 2,000 minutes a month, blocked at the limit without a payment method; "GitHub rounds the minutes and partial minutes each job uses up to the nearest whole minute" (GitHub billing docs). `…/actions/runs/{id}/timing` returns `billable … total_ms: 0` on this org, so read job start and end times with `gh run view <id> --json jobs`. Baseline: the `validate` job takes 58–99 s.

## 7. Spike results

Filled in after the runs. Each number names the run it came from.

| Measure                                                  | Value        | Source |
| -------------------------------------------------------- | ------------ | ------ |
| `next build` of the sample (2 pages × 2 locales)         | _to measure_ |        |
| Files and bytes in `out/`                                | _to measure_ |        |
| Upload to R2                                             | _to measure_ |        |
| KV write → new release served (runner location)          | _to measure_ |        |
| KV write → new release served (UAE, laptop)              | _to measure_ |        |
| Rollback → old release served                            | _to measure_ |        |
| Billed Actions minutes per release                       | _to measure_ |        |
| Probe: second `If-None-Match: *` put returns 412         | _to measure_ |        |
| Probe: Cache API works on `workers.dev` (`x-cache: HIT`) | _to measure_ |        |

## Conflicts and unverified items

- Plan §18.2 says rollback "takes seconds". KV documents up to 60 s or more at locations that recently read the old pointer; with `cacheTtl: 30` the expected worst case is about 30–60 s. The spike measures it (prompt: stop and ask if unacceptable).
- The prompt mentions "Cloudflare credentials as environment secrets"; ADR-0011 rules environments out before the launch gate, so repository-level `*_DEV_*` secrets are used (P0-00 follow-up).
- Unverified until the first runs: exact 404 files in `out/`; metadata placement in `<head>`; Cache API on `workers.dev`; R2 412 on `If-None-Match: *`; whether the R2 token can delete; dispatching a workflow that is not on `main`.
