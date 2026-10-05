# P1-10 · Site renderer: static export, SEO, forms

| Field           | Value                                                               |
| --------------- | ------------------------------------------------------------------- |
| Phase           | 1                                                                   |
| Depends on      | P1-06, P1-05                                                        |
| Suggested model | Opus                                                                |
| Size            | L                                                                   |
| Plan references | §13, §18.2, §22, §24                                                |
| ADRs            | ADR-0003, ADR-0007                                                  |
| Reviewers       | rtl-i18n-reviewer, security-reviewer (forms, output), code-reviewer |

## Goal

Given one frozen snapshot, `apps/site-renderer` produces a complete, fast, SEO-ready static website in English and Arabic. Its forms submit securely to the api Worker.

## Context

Output: static files only (`.claude/rules/site-renderer.md`). The snapshot comes from `buildSnapshot` (P1-02). The workflow (P1-11) handles fetching data and uploading.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Reuse** the P0-03 renderer (root layout, snapshot loader, `lib/site.ts` publishing rules, per-locale 404 pages, `check-export.ts`) and P0-05's services grid and `build-snapshot.ts`.
- Bump `next` to 16.3.8 (security release); approved Arabic font pair self-hosted per release; EN/AR Playwright at 360 and 1280 px; SEO; keep page slugs ASCII until Arabic slugs are tested end to end (P0-03).

## Inherited from P1-05 (api Worker, 2026-10-05)

- Build the forms against the contract in `docs/runbooks/workers.md` section 7: JSON body with `elapsed_ms` (a duration the page measures, never a time of day), the `website` honeypot (hidden with CSS, `autocomplete="off"`, `tabindex="-1"`, `aria-hidden="true"`), the Turnstile token with `data-action` = the form type and the site's group site key; convert Arabic-Indic digits in the phone number to 0–9 before posting.
- Show `message[locale]` only, never English on an Arabic page; show the `reference` (`QT-0042`) in `<bdi dir="ltr">` wherever it stands alone; map `fields` to the form's own labels; keep the Turnstile token after `invalid_request`/`rejected`, reset it after any other refusal; if a retry with a kept token answers `verification_failed` (it expired, or a rare database-level `invalid_request` had already spent it), reset and retry once.
- CSP: `connect-src` the api address, `script-src`/`frame-src https://challenges.cloudflare.com` (with P1-12).
- **Blocker for demo forms (security review M1):** meet the precondition in `docs/runbooks/workers.md` section 3.1, step 0, before demo forms reach prospects.

## Research first

- [ ] Next.js 16.3 static export (bundled docs):
  - `generateStaticParams` for pages × locales, including service detail pages;
  - `generateMetadata` (alternates/hreflang, canonical, Open Graph);
  - `sitemap.ts` / `robots.ts` in static export;
  - `not-found`;
  - fonts via `next/font` in export.
- [ ] Image variants: generate at build time with `sharp` (add to the catalog; install scripts allowed only via `allowBuilds`). AVIF/WebP widths, `srcset`, focal-point cropping, and caching variants in R2 by content hash (interface with P1-11).
- [ ] Google structured data for `LocalBusiness` (and the relevant subtypes); multilingual JSON-LD.
- [ ] Turnstile widget integration on static pages (explicit rendering, language `ar`), and the form UX for accessibility.
- [ ] Measuring performance: Lighthouse CI or unlighthouse in CI. Pick one.

## Requirements

### Must

- The renderer reads `SITE_SNAPSHOT_PATH` at build time and validates the snapshot with the engine schema. It fails the build on invalid input.
- Routes: `/<locale>/`, `/<locale>/<page-slug>/`, `/<locale>/services/<service-slug>/`. Published locales only. Missing Arabic hides pages and items.
- Theme: CSS variables and the font pair from the snapshot. Minimal client JS (forms, menu, gallery only).
- SEO:
  - per-locale title and description;
  - canonical URL (production host from the snapshot);
  - reciprocal `hreflang` + `x-default`;
  - `sitemap.xml` with alternates;
  - `robots.txt` (demo builds: allow crawling but pages carry noindex via the router header);
  - per-locale `LocalBusiness` JSON-LD;
  - Open Graph image.
- **Forms** (enquiry, quote):
  - client component;
  - honeypot field;
  - render timestamp for fill time;
  - Turnstile;
  - bilingual validation messages;
  - posts to `PUBLIC_FORMS_API_URL`;
  - success state shows the request number plus a WhatsApp follow-up link;
  - accessible error handling;
  - privacy notice text and consent checkbox per plan §23.
- **Images:** a build step creates variants from the photo originals (the originals are provided to the build by the workflow). `<picture>`/`srcset` output.
- Output is checked for secrets and Supabase keys (a test greps the build output).

### Must not

- No server features (route handlers, server actions, middleware/proxy, ISR). No runtime data fetching. No secrets.

## Deliverables

- `apps/site-renderer/**`, fixtures (sample snapshots for all Phase 1 sections), image pipeline module, Lighthouse config, tests.

## Acceptance criteria

1. Building the fixture snapshot produces EN and AR pages, service detail pages, `sitemap.xml`, `robots.txt` and 404 pages. Arabic pages have `dir="rtl"`.
2. `hreflang` is reciprocal and omits unpublished locales. The canonical uses the production host. JSON-LD validates (schema test).
3. The form submits to a mocked api in E2E. All the error states render in both languages. Keyboard and screen-reader labels are present.
4. Lighthouse (mobile) on the fixture: Performance ≥ 90, Accessibility ≥ 95, SEO ≥ 95, Best Practices ≥ 95 (recorded in CI output).
5. No secrets or Supabase keys in `out/` (automated test).
6. Reviewers: "Ready" / "Safe to merge". `pnpm verify` passes.

## Tests to write

- Unit: route generation, metadata builder, JSON-LD builder, image variant plan. E2E: pages in EN/AR, forms, 404. Build-output secret scan.

## Out of scope

- Uploading and publishing (P1-11), booking and product pages (Phase 2).
