# P1-10 summary: site renderer (static export, SEO, forms)

Date: 2026-10-06 (built 2026-10-06 to 2026-10-11) · Prompt: [P1-10](../prompts/phase-1/P1-10-site-renderer.md) · Detailed notes: [Next.js export and SEO](2026-10-06-P1-10-nextjs-export-seo.md), [images and Lighthouse](2026-10-06-P1-10-images-lighthouse.md), [Turnstile, forms and JSON-LD](2026-10-06-P1-10-turnstile-forms-jsonld.md).

## Decisions (approved 2026-10-06)

1. **Service page URLs use the service id** (`/<locale>/services/<id>/`). The `services` table has no slug column; a descriptive slug is a P1-08 follow-up, to switch before any site is live. Snapshots already carry `slug` (the id for now), so the renderer won't change when it arrives.
2. **A quote records the chosen service as data**, not as text in the message: `public.quote_details` (the service id while it exists, plus a copy of its `{en, ar}` name) written by `submit_request` version 4, which takes an optional `p_service_id` and accepts only a visible, not removed service of the site's own company, on quotes only. Migration `20261011073620_p1_10_quote_service.sql`; contract in [workers.md section 7](../runbooks/workers.md).
3. **Image formats: AVIF plus a JPEG fallback** (WebP only for photos with transparency), instead of the plan's "WebP/AVIF". Measured: AVIF 13–19% smaller than mozjpeg and 26–29% smaller than WebP at the same visual quality; mozjpeg no larger than WebP. Plan §18.2 and §24 updated.
4. **Optional `profile.businessType`** in `site.json` (a fixed list of schema.org `LocalBusiness` subtypes, append-only); without it a site is a plain `LocalBusiness`.

Defaults taken with the plan (no objection): sections changed in place without a `_v` bump (no site is delivered yet; this completes P1-06's host contract); a privacy notice plus an unticked marketing opt-in, not a mandatory consent box; snapshot format 3; `_img/` cached as immutable by the router; Lighthouse as a separate, non-required CI job.

## What was built

- **Engine:** snapshot format 3 (services carry `slug`, `description`, `priceLabel`, `photo`, resolved per language like everything else) and a Zod `snapshotSchema`/`parseSnapshot`. Theme CSS variables must equal what the theme values give, so a hand-edited snapshot can't put CSS into pages.
- **Sections:** interactive request forms (`contact-form/form-client.tsx`) built to the api contract, a language switch in the Header, `<picture>` output, and `src/definitions.ts`: the section registry without React, so Node scripts (the snapshot CLI, later `designs:validate`) can load the real schemas.
- **Renderer:** one `[[...slug]]` route for pages, service pages (from the template page holding `ServiceDetail`) and per-language 404 pages; SEO (absolute canonical and reciprocal hreflang with `x-default`, Open Graph with a 1200×630 crop around the focal point, sitemap with alternates, robots, `LocalBusiness` JSON-LD per language); the image step (`scripts/prepare.ts`, `lib/images/*`); the export gate (`scripts/check-export.ts`); Lighthouse (`scripts/lighthouse.ts`).
- **Fixture:** `fixtures/sites/sample-site/` uses all 13 sections and every variant, an English-only page and service, five photo originals (JPEG, PNG, WebP) and a transparent logo; `fixtures/sample-snapshot.json` is the engine's output for it, checked byte for byte by a test.

## What the build found

- **A value exported from a `"use client"` module reaches server code as a client reference**, not the value (`FORM_LABEL_KEYS.map is not a function` during prerender). Vitest doesn't model the boundary, so only a real `next build` showed it. Shared constants live in plain modules (`contact-form/labels.ts`).
- **Timers fire early relative to `performance.now()`:** waiting out the api's 3-second minimum with one `setTimeout` sent `elapsed_ms: 2999`, which the api refuses as too fast. The form now re-checks the clock and keeps a 100 ms margin; the E2E test that caught it asserts `elapsed_ms >= 3000`.
- **Arabic pages needed font preloads.** Lighthouse's simulated mobile run put four web-font files (about 216 KB, Arabic plus Latin subsets: Arabic text uses the Latin file for spaces and digits) on the first-paint path, behind the CSS: Arabic Performance 90 against English 98. Per-language preload lists (`packages/ui/fonts/<pair>.preload.ts`, imported through a `@site/font-preload` alias) moved Arabic to 93 and removed a 0.05 layout shift.
- **The language-switch label is set in the system font**, so one Arabic word doesn't download a 121 KB Arabic font on every English page (research note on Lighthouse, section B).
- **Gallery baselines moved for sections that didn't change:** taller form sections shift the items below them by a fraction of a pixel in the studio gallery. Sections above the forms stayed byte-identical in the pinned image, so the laptop and the CI runner render alike; the moved ones were regenerated.

## Results

| Check                                                                                                     | Result                                                                                             |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm verify`                                                                                             | 25/25 tasks                                                                                        |
| Database (`db:test`, `db:test:api`, `db:test:data`, `db:test:e2e`, concurrency, `db:lint`, `db:advisors`) | all pass (pgTAP: 27 files)                                                                         |
| `pnpm e2e` (pinned image)                                                                                 | site renderer 88/88, studio 163/163, config 50/50                                                  |
| Lighthouse mobile, 5 runs, medians                                                                        | Performance EN 98, AR 93; Accessibility, Best Practices, SEO 100 (home, service and contact pages) |
| Export gate on the fixture build                                                                          | passes: 26 pages, sitemap, robots, no secrets                                                      |

## Follow-ups

- **P1-08:** a `slug` column for services (and category slugs for `ServicesGrid` rules), then descriptive service URLs before launch.
- **P1-11:** run the image step in a job without secrets (it decodes uploaded bytes); sync `SITE_IMAGE_CACHE_DIR` (`v1/<sha256>/…`, `meta.json` written last) with R2; pass `SITE_PHOTOS_DIR`, `SOURCE_DATE_EPOCH` and, only once [workers.md §3.1 step 0](../runbooks/workers.md) is met, the forms variables for demos; migrate `sites/p0-05-test` to the P1-06 sections before building it with this renderer; the catalog file can now carry `description`, `priceLabel` and `photo`.
- **P1-12:** CSP must allow Next's per-page inline scripts (`'unsafe-inline'` or hashes computed after the build), `style-src` must allow inline style attributes (theme variables, focal points), `connect-src` the api, `script-src`/`frame-src https://challenges.cloudflare.com`; serve placeholders with `nosniff`.
- **P1-13 / P1-14:** show a quote's chosen service from `quote_details` (email and portal).
- **Forms contract:** an idempotency key, so a retry after a lost connection can't create a second request.
- **Studio (P1-09):** the canvas renders forms disabled (no `ctx.forms`); `designs:validate` can now use `@alahillah/sections/definitions` for full props validation.
- **Legal:** the privacy notice text and the marketing opt-in wording need a lawyer's review (plan §23); add Cloudflare to the processors in the DPA.
- **Fonts:** the OFL licence files of the self-hosted fonts don't ship with releases yet (P1-03 open item).
