# @alahillah/site-renderer

Builds one customer site from one frozen snapshot into static files (`out/`): every page and service page in each published language, `sitemap.xml`, `robots.txt` and a not-found page per language (plan §18.2; ADR-0003; P1-10). It runs in CI, never as a server: no route handlers, server actions, middleware, ISR or secrets. Decisions and evidence: [P1-10 research summary](../../docs/research/2026-10-06-P1-10-site-renderer.md).

## Build interface (for the release workflows, P1-11)

```bash
node scripts/build-snapshot.ts --site-dir sites/<slug> --catalog catalog.json --out snapshot.json --engine-version <commit>
SITE_SNAPSHOT_PATH=snapshot.json SITE_PHOTOS_DIR=photos/ pnpm --filter @alahillah/site-renderer build
SITE_SNAPSHOT_PATH=snapshot.json node apps/site-renderer/scripts/check-export.ts apps/site-renderer/out
```

| Variable                                            | Required                            | Meaning                                                                                                                                                                                                                                                               |
| --------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_SNAPSHOT_PATH`                                | yes                                 | The snapshot (engine format 3), validated before anything is built                                                                                                                                                                                                    |
| `SITE_PHOTOS_DIR`                                   | when the site shows uploaded photos | One original per photo: `<photo id>.<jpg\|jpeg\|png\|webp\|avif>`. The format is read from the bytes, never the name. Placeholders (`placeholder:<name>`) come from `@alahillah/sections`                                                                             |
| `SITE_IMAGE_CACHE_DIR`                              | no (`.cache/images`)                | Variants by content hash: `v1/<sha256 of the original>/<width>.avif`, `<width>.jpg` (or `.webp` for transparency), `meta.json` written last (a folder without it is rebuilt), and `og/<fx>-<fy>.jpg` previews. Write-once: sync it with R2 before and after the build |
| `PUBLIC_FORMS_API_URL`, `PUBLIC_TURNSTILE_SITE_KEY` | both or neither                     | The api Worker's https origin and the site's Turnstile site key. Without them the forms render disabled. Demos get them only once `docs/runbooks/workers.md` §3.1 step 0 is met                                                                                       |
| `SITE_RELEASE_ID`                                   | no                                  | Stamped into every page as `<meta name="release">`                                                                                                                                                                                                                    |
| `SOURCE_DATE_EPOCH`                                 | no                                  | The footer year (else the build day in Dubai), so a rebuild gives the same bytes                                                                                                                                                                                      |

`pnpm build` runs `scripts/prepare.ts` (checks the snapshot and the routes, makes the image variants into `public/_img/` and `public/placeholders/`, writes `public/favicon.svg` and `.generated/images.json`), then `next build`, then removes Next's English-only built-in 404 files. The image step decodes uploaded bytes: run it in a job without secrets.

## Routes

- `/<locale>/` and `/<locale>/<page slug>/` for each page published in that language (ASCII slugs until Arabic slugs are tested end to end).
- `/<locale>/services/<service slug>/` for each service published in that language, rendered with the site's service template: the page that holds a `ServiceDetail` section, which is never published at its own slug. Slugs `404` and `services/…` are reserved.
- `/<locale>/404/`, served by the router with status 404.

Everything goes through `app/[locale]/[[...slug]]` (`lib/routes.ts`): a separate service route would fail the export for a language without services.

## Scripts

| Script            | What                                                                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `build:sample`    | Builds the fixture site (`fixtures/`) with forms on against `https://api.example.test` (mocked in E2E)                                 |
| `snapshot:sample` | Rebuilds `fixtures/sample-snapshot.json` from `fixtures/sites/sample-site` and `fixtures/catalog.json` (a test fails when it is stale) |
| `check:export`    | The export gate on `out/` (also run by `e2e/export.spec.ts`)                                                                           |
| `lighthouse`      | Mobile Lighthouse on the built fixture: 5 runs per page, medians, Performance ≥ 90 and the rest ≥ 95 (CI job `lighthouse`)             |
| `test`, `e2e`     | Unit tests; browser tests in EN and AR at 360 and 1280 px (`pnpm e2e`, Docker)                                                         |
