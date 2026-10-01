# P0-03 · Spike: static release pipeline

| Field           | Value                                                |
| --------------- | ---------------------------------------------------- |
| Phase           | 0                                                    |
| Depends on      | P0-00                                                |
| Suggested model | Opus                                                 |
| Size            | M                                                    |
| Plan references | §6, §18, §19.2                                       |
| ADRs            | ADR-0003                                             |
| Reviewers       | security-reviewer (router, CI tokens), code-reviewer |

## Goal

Build one sample bilingual site from a snapshot file into static files, upload it as an immutable release to R2 from GitHub Actions, and serve it through the router Worker. Also prove rollback takes seconds, and measure build and upload time.

## Context

ADR-0003: customer sites are write-once static releases (`sites/<slug>/<release>/`). A KV pointer decides which release a hostname serves. Work on the branch `spike/p0-03-static-release`.

## Research first

- [ ] Next.js 16.3 static export: read `apps/site-renderer/node_modules/next/dist/docs/` for `output: 'export'`, `trailingSlash`, `generateStaticParams`, unsupported features, images, and the output folder layout.
- [ ] How to feed a snapshot JSON into the build (env var path, read at build time) without bundling secrets.
- [ ] Router Worker:
  - R2 binding API (`get`, `head`, `httpMetadata`, `etag`, range requests);
  - KV binding and consistency (eventual; about 60 s propagation);
  - Cache API or `cf` cache options;
  - content types;
  - mapping `/en/about/` → `en/about/index.html`;
  - path traversal safety.
- [ ] Uploading many files to R2 from CI efficiently. Compare:
  - `wrangler r2 object put` (one file at a time);
  - the S3-compatible API with rclone or the aws-cli;
  - the recommended approach in current Cloudflare docs.
    Include the token scopes needed.
- [ ] GitHub Actions: `workflow_dispatch` inputs, concurrency groups, storing Cloudflare credentials as environment secrets, minutes per run.

## Requirements

### Must

- A sample snapshot: `apps/site-renderer/fixtures/sample-snapshot.json` (2 pages × EN/AR, a few static sections, placeholder images).
- `apps/site-renderer` builds that snapshot into `out/` (pages for EN and AR, `lang`/`dir` correct).
- Workflow `.github/workflows/spike-release.yml` (`workflow_dispatch`: `slug`, `note`):
  1. install;
  2. build;
  3. upload `out/` to R2 at `sites/<slug>/<release-id>/`;
  4. write KV `host:<test-hostname>` → `{ slug, release, mode }`;
  5. print timings.
- Router Worker (`apps/router`):
  - look up the hostname in KV;
  - serve from R2 under the release prefix only;
  - `/` → `/<default-locale>/`;
  - correct content types;
  - 404 page;
  - cache keys include the release;
  - `X-Robots-Tag: noindex` when `mode = demo`;
  - basic security headers.
- A rollback path: a script or `workflow_dispatch` that switches KV to a previous release. Measure the time until the new version is served.
- Deploy the router to a `*.workers.dev` or test hostname (human confirms deploy commands).

### Must not

- Never overwrite an existing release folder.
- No Supabase keys or other secrets in the build output.

## Deliverables

- Router Worker code + unit tests (Vitest; research the current recommended Workers test setup).
- The spike workflow, sample snapshot, rollback script.
- `docs/research/YYYY-MM-DD-P0-03-static-release-pipeline.md` with measured build, upload and switch times, Actions minutes per release, and the recommended upload method.

## Acceptance criteria

1. The test hostname serves the sample site in EN (`/en/`) and AR (`/ar/`, `dir="rtl"`) over HTTPS.
2. Publishing a second release and switching KV serves the new version. Rolling back serves the old one. Timings are recorded.
3. Router tests cover:
   - unknown host → 404;
   - traversal attempts (`/../`, encoded) never leave the release prefix;
   - content types;
   - demo noindex header.
4. Build + upload time and Actions minutes per release are documented.
5. `pnpm verify` passes.

## Tests to write

- Unit (router): routing, traversal, headers, missing KV entry, missing object.

## Out of scope

- Custom domains (P0-04), catalog data (P0-05), real sections.

## Stop and ask if

- Upload of a typical site takes more than 3 minutes, or KV propagation makes rollback unacceptably slow. Propose alternatives.

## Handoff

- Research note, README status, and a list of what P1-10/P1-11/P1-12 should reuse.

## Results (2026-10-01)

Done on branch `basith/p0-03` ([pull request #12](https://github.com/alahillah-org/alahillah-studio/pull/12)). P0-00 was still 🟨 (Developer B's steps only); the user approved starting, and Developer A took this prompt over from Developer B. Everything ran in the development Cloudflare account with repository `*_DEV_*` secrets, as P0-00 decided (ADR-0011, ADR-0012). Evidence, numbers and the reuse list: [research note](../../research/2026-10-01-P0-03-static-release-pipeline.md) sections 7 and 8.

- **AC 1:** `https://alahillah-router-dev.alahillah-dev.workers.dev/en/` answers 200 with `<html lang="en" dir="ltr">`, and `/ar/` (and `/ar/about/`) 200 with `<html lang="ar" dir="rtl">`, over HTTPS.
- **AC 2:** release 2 served 0.7 s after its KV write where the switch was made and 18 s at a remote location that kept reading the old pointer. The rollback to release 1 was served after 1.0–1.2 s and 5.3 s. Spike release runs 36893140849 and 36893468394, rollback run 36893718189.
- **AC 3:** `apps/router/test/router.test.ts` covers: unknown host → 404; 14 raw-HTTP traversal cases with decoy objects in other releases, sites and the bucket root; content types; demo `noindex` on 200, 404, 302 and 308. `dev-deployment.test.ts` checks the dev deployment's forced `noindex`. Unit tests are in `test/units.test.ts`; release tooling tests are in `scripts/*.test.ts`.
- **AC 4:**
  - build 15 s;
  - upload of 45 files (779 KB) in 3.1–3.3 s with `aws s3 cp`, the recommended method;
  - 1–2 billed Actions minutes per release, and 1 per rollback.
- **AC 5:** `pnpm verify` passes. Router 144 tests, site-renderer 52.
- **Stop-and-ask:** not triggered. The upload is far below 3 minutes. Rollback takes seconds, with about a minute worst case at remote locations (KV cache), and plan §18.2 now says so.
- **Probes:**
  - R2 refuses a second `If-None-Match: *` write (412), so the completion marker is write-once;
  - the bucket-scoped token can delete;
  - the Cache API works on `workers.dev`.
- **Reviews:**
  - security-reviewer: no Critical or High. The Medium (after a rollback, browsers that hold the newer page got 304) was fixed with ETag-only revalidation and regression tests.
  - code-reviewer and rtl-i18n-reviewer: no Blocker or Major. Their Minor findings were fixed or recorded as follow-ups.
- **Approved deviations:**
  - branch `basith/p0-03` instead of `spike/p0-03-static-release`;
  - repository secrets instead of environment secrets (ADR-0011);
  - router tests use wrangler's `createTestHarness`, because the Cloudflare Vitest plugin does not support Vitest 5;
  - the KV pointer gained `defaultLocale` (plan §18.2 and §19.2 updated);
  - the spike workflows stay on `main` for P0-04 and P0-05; their temporary `pull_request` triggers are removed.

## Follow-ups

Found during P0-03 and deliberately not done here. Details in the research note, "Follow-ups".

- **P1-11:**
  - separate build and publish jobs, so secrets never reach a runner that ran build code;
  - a KV-only token for release and rollback;
  - per-file hashes in the release marker;
  - an R2 bucket-lock decision for production `sites/`;
  - one concurrency group per hostname, with the hostname-to-site mapping taken from a trusted source.
- **P1-12:**
  - final CSP, HSTS scope and COOP;
  - whether `X-Release` stays on live sites;
  - Workers Logs and PDPL;
  - keep the previous release's `_next/static` reachable after a switch;
  - a 308 from `…/index.html`;
  - repeat the switch timing from a network that lands in Dubai.
- **P1-10:**
  - the approved Arabic fonts;
  - Playwright tests in EN and AR at 360px and 1280px;
  - SEO;
  - bump `next` to 16.3.8 (security release);
  - ASCII page slugs until Arabic slugs are tested.
- **P1-02:** don't bake the spike's ASCII-only slug rule into the engine schemas.
- **Tokens:** rotate `gha-dev-router-kv` and `gha-dev-r2-sites` by 2027-04-01 (secrets inventory). Revisit the legacy Workers Scripts Edit group when the granular Workers roles can create a Worker without Admin.
