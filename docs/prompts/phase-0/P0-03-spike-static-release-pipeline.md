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
