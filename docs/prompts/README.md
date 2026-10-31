# Feature prompts

Each prompt is a self-contained, research-first specification for one focused piece of work (1–5 days). Implement one with:

```text
/implement-feature docs/prompts/phase-1/P1-04-supabase-schema.md
```

Rules:

- Only start a prompt when everything in **Depends on** is ✅.
- Claim it by setting 🟨 and your name.
- One prompt per branch and per Claude session.
- New work gets a new prompt: `/write-prompt`.

Status: ⬜ Not started · 🟨 In progress · ✅ Done · ⏸ Blocked

Roadmap: plan §27. **Sell first**: Phase 1 ends with 3–5 paying customers, and later modules are built when customers pay for them.

## Phase 0: Accounts and de-risking spikes (≈2 weeks)

| ID    | Prompt                                                                           | Depends on    | Model  | Size | Status | Owner                         | Research note                                                                                                                                                                 |
| ----- | -------------------------------------------------------------------------------- | ------------- | ------ | ---- | ------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-00 | [Accounts and environments](phase-0/P0-00-accounts-and-environments.md)          | —             | Sonnet | S    | ✅     | Muhammad Basith               | [GitHub](../research/2026-09-29-p0-00-github.md), [Supabase](../research/2026-09-29-p0-00-supabase-resend-deepl.md), [Cloudflare](../research/2026-09-29-p0-00-cloudflare.md) |
| P0-01 | [Spike: Puck + Arabic editing](phase-0/P0-01-spike-puck-arabic-editing.md)       | —             | Opus   | M    | ✅     | May Phoo Wai                  | [P0-01 Puck + Arabic](../research/2026-09-30-P0-01-puck-arabic-editing.md)                                                                                                    |
| P0-02 | [Spike: Supabase security foundation](phase-0/P0-02-spike-supabase-security.md)  | P0-00         | Opus   | M    | ✅     | Muhammad Basith               | [P0-02 Supabase security](../research/2026-09-30-P0-02-supabase-security.md)                                                                                                  |
| P0-03 | [Spike: static release pipeline](phase-0/P0-03-spike-static-release-pipeline.md) | P0-00         | Opus   | M    | ✅     | Muhammad Basith               | [P0-03 static release pipeline](../research/2026-10-01-P0-03-static-release-pipeline.md)                                                                                      |
| P0-04 | [Spike: domains, SSL and demo hosts](phase-0/P0-04-spike-domains-and-demos.md)   | P0-03         | Opus   | M    | ⏸      | May Phoo Wai                  | [P0-04 domains](../research/2026-10-01-P0-04-domains.md)                                                                                                                      |
| P0-05 | [Spike: owner change → live site loop](phase-0/P0-05-spike-owner-change-loop.md) | P0-02, P0-03  | Opus   | M    | ✅     | Muhammad Basith               | [P0-05 owner change loop](../research/2026-10-01-P0-05-owner-change-loop.md)                                                                                                  |
| P0-06 | [Phase 0 findings and go/no-go](phase-0/P0-06-phase-0-findings.md)               | P0-01 … P0-05 | Opus   | S    | ✅     | May Phoo Wai, Muhammad Basith | [P0-06 findings](../research/2026-10-04-P0-06-phase-0-findings.md)                                                                                                            |

## Phase 1: First paying customers (≈10–14 weeks, two developers)

| ID    | Prompt                                                                                                    | Depends on                 | Model  | Size | Status | Owner           | Research note                                                                                                                                                                                                                                                      |
| ----- | --------------------------------------------------------------------------------------------------------- | -------------------------- | ------ | ---- | ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1-01 | [Foundation: CI, quality gates, test infrastructure](phase-1/P1-01-foundation-ci-and-tests.md)            | P0-06                      | Sonnet | M    | ✅     | Muhammad Basith | [P1-01 CI and tests](../research/2026-10-04-P1-01-ci-and-tests.md)                                                                                                                                                                                                 |
| P1-02 | [Engine: design files, loader, module registry](phase-1/P1-02-engine-design-files.md)                     | P0-06                      | Opus   | L    | ✅     | May Phoo Wai    | [P1-02 engine](../research/2026-10-04-P1-02-engine.md)                                                                                                                                                                                                             |
| P1-03 | [i18n, RTL and shared UI kit](phase-1/P1-03-i18n-rtl-ui-kit.md)                                           | P1-01                      | Sonnet | M    | ✅     | Muhammad Basith | [P1-03 i18n, RTL and UI kit](../research/2026-10-04-P1-03-i18n-rtl-ui-kit.md)                                                                                                                                                                                      |
| P1-04 | [Supabase schema (Phase 1) and data package](phase-1/P1-04-supabase-schema.md)                            | P0-06, P1-01               | Opus   | L    | ✅     | Muhammad Basith | [P1-04 schema](../research/2026-10-05-P1-04-supabase-schema.md)                                                                                                                                                                                                    |
| P1-05 | [API Worker: forms and translate](phase-1/P1-05-api-worker-forms.md)                                      | P1-04                      | Opus   | L    | ✅     | Muhammad Basith | [P1-05 api Worker](../research/2026-10-05-P1-05-api-worker.md)                                                                                                                                                                                                     |
| P1-06 | [Section library: Business Display + Services](phase-1/P1-06-section-library.md)                          | P1-02, P1-03               | Sonnet | L    | ✅     | May Phoo Wai    | [P1-06 section library](../research/2026-10-05-P1-06-section-library.md)                                                                                                                                                                                           |
| P1-07 | [Studio shell: staff login, library, templates](phase-1/P1-07-studio-shell.md)                            | P1-02, P1-03, P1-04        | Opus   | L    | ✅     | May Phoo Wai    | [P1-07 studio shell](../research/2026-10-06-P1-07-studio-shell.md)                                                                                                                                                                                                 |
| P1-08 | [Catalog editors and photos (shared)](phase-1/P1-08-catalog-editors-photos.md)                            | P1-03, P1-04, P1-05        | Sonnet | M    | ✅     | May Phoo Wai    | [P1-08 catalog editors](../research/2026-10-07-P1-08-catalog-editors.md)                                                                                                                                                                                           |
| P1-09 | [Studio visual editor (Puck)](phase-1/P1-09-studio-visual-editor.md)                                      | P1-06, P1-07, P1-08        | Opus   | L    | ✅     | May Phoo Wai    | [P1-09 Puck editor](../research/2026-10-09-P1-09-puck-editor.md), [canvas and saving](../research/2026-10-09-P1-09-canvas-and-saving.md)                                                                                                                           |
| P1-10 | [Site renderer: static export, SEO, forms](phase-1/P1-10-site-renderer.md)                                | P1-06, P1-05               | Opus   | L    | ✅     | Muhammad Basith | [P1-10 renderer](../research/2026-10-06-P1-10-site-renderer.md), [export and SEO](../research/2026-10-06-P1-10-nextjs-export-seo.md), [images](../research/2026-10-06-P1-10-images-lighthouse.md), [forms](../research/2026-10-06-P1-10-turnstile-forms-jsonld.md) |
| P1-11 | [Release workflows: demo, publish, rollback, catalog update, migrate](phase-1/P1-11-release-workflows.md) | P1-10                      | Opus   | L    | ✅     | Muhammad Basith | [P1-11 release workflows](../research/2026-10-11-P1-11-release-workflows.md), [ADR-0016](../adr/0016-release-workflows-before-the-launch-gate.md)                                                                                                                  |
| P1-12 | [Router Worker: production domains and demos](phase-1/P1-12-router-worker.md)                             | P1-11                      | Opus   | M    | 🟨     | Muhammad Basith | [P1-12 router Worker](../research/2026-10-11-P1-12-router-worker.md)                                                                                                                                                                                               |
| P1-13 | [Notifications: email and outbox](phase-1/P1-13-notifications-email.md)                                   | P1-05                      | Sonnet | M    | ✅     | Muhammad Basith | [P1-13 Resend](../research/2026-10-11-P1-13-resend.md), [React Email and RTL](../research/2026-10-11-P1-13-react-email.md), [ADR-0017](../adr/0017-email-templates-as-typescript-functions.md)                                                                     |
| P1-14 | [My Business portal](phase-1/P1-14-owner-portal.md)                                                       | P1-08, P1-11, P1-13        | Opus   | L    | ✅     | Muhammad Basith | [P1-14 OTP sign-in](../research/2026-10-12-P1-14-supabase-otp-auth.md), [PWA](../research/2026-10-12-P1-14-pwa.md), [routing and data](../research/2026-10-12-P1-14-routing-and-data.md), [hosting](../research/2026-10-12-P1-14-cloudflare-hosting.md)            |
| P1-15 | [Templates: Base + 2 industry templates](phase-1/P1-15-templates.md)                                      | P1-09                      | Sonnet | M    | ✅     | Muhammad Basith | [P1-15 templates](../research/2026-10-12-P1-15-templates.md), [ADR-0018](../adr/0018-ai-reviewed-arabic-for-templates-and-demos.md)                                                                                                                                |
| P1-16 | [Hardening and launch readiness](phase-1/P1-16-hardening-launch.md)                                       | P1-12, P1-14, P1-15, P1-19 | Opus   | M    | ⬜     |                 |                                                                                                                                                                                                                                                                    |
| P1-17 | [Studio: section photos and external links](phase-1/P1-17-section-photos-and-links.md)                    | P1-09                      | Opus   | M    | ✅     | Muhammad Basith | [P1-17 section photos and links](../research/2026-10-12-P1-17-section-photos-and-links.md)                                                                                                                                                                         |
| P1-18 | [alahillah.com: the Al Ahillah company site](phase-1/P1-18-company-site.md)                               | P1-15, P1-17               | Opus   | L    | ✅     | Muhammad Basith | [P1-18 company site](../research/2026-10-13-P1-18-company-site.md), [ADR-0019](../adr/0019-ai-reviewed-arabic-for-the-company-site.md)                                                                                                                             |
| P1-19 | [Visual quality pass: sections, theme tokens, demo sites](phase-1/P1-19-visual-quality-pass.md)           | P1-15, P1-17, P1-18        | Opus   | L    | 🟨     | May Phoo Wai    | [P1-19 visual quality](../research/2026-10-13-P1-19-visual-quality.md), [icons and tokens](../research/2026-10-13-P1-19-icons-and-tokens.md), [demo photos](../research/2026-10-13-P1-19-demo-photos.md)                                                           |

## Phase 2: Bookings and catalogs (≈6–10 weeks, when customers ask)

| ID    | Prompt                                                                               | Depends on   | Model  | Size | Status | Owner | Research note |
| ----- | ------------------------------------------------------------------------------------ | ------------ | ------ | ---- | ------ | ----- | ------------- |
| P2-01 | [Booking Requests module](phase-2/P2-01-booking-requests.md)                         | P1-16        | Opus   | L    | ⬜     |       |               |
| P2-02 | [Product Catalog module](phase-2/P2-02-product-catalog.md)                           | P1-16        | Opus   | L    | ⬜     |       |               |
| P2-03 | [Portal: products and business info](phase-2/P2-03-portal-products-business-info.md) | P2-02        | Sonnet | M    | ⬜     |       |               |
| P2-04 | [Spreadsheet import (studio)](phase-2/P2-04-spreadsheet-import.md)                   | P2-02        | Sonnet | M    | ⬜     |       |               |
| P2-05 | [Web Push notifications](phase-2/P2-05-web-push.md)                                  | P1-16        | Sonnet | M    | ⬜     |       |               |
| P2-06 | [PDPL data tooling](phase-2/P2-06-pdpl-data-tooling.md)                              | P1-16        | Opus   | M    | ⬜     |       |               |
| P2-07 | [Visual regression and security rebuilds](phase-2/P2-07-regression-and-rebuilds.md)  | P1-16        | Opus   | M    | ⬜     |       |               |
| P2-08 | [Industry templates from real projects](phase-2/P2-08-industry-templates.md)         | P2-01, P2-02 | Sonnet | M    | ⬜     |       |               |

## Phase 3: Orders and add-ons (on demand)

| ID    | Prompt                                                                           | Depends on   | Model  | Size | Status | Owner | Research note |
| ----- | -------------------------------------------------------------------------------- | ------------ | ------ | ---- | ------ | ----- | ------------- |
| P3-01 | [Order Requests (cart)](phase-3/P3-01-order-requests.md)                         | P2-02, P2-03 | Opus   | L    | ⬜     |       |               |
| P3-02 | [Export requests to Excel](phase-3/P3-02-requests-export.md)                     | P1-14        | Sonnet | S    | ⬜     |       |               |
| P3-03 | [WhatsApp Business Cloud API notifications](phase-3/P3-03-whatsapp-cloud-api.md) | P1-13        | Opus   | M    | ⬜     |       |               |
| P3-04 | [Search service for large catalogs](phase-3/P3-04-large-catalog-search.md)       | P2-02        | Opus   | M    | ⬜     |       |               |
| P3-05 | [Hosted studio evaluation](phase-3/P3-05-hosted-studio-evaluation.md)            | P1-16        | Opus   | S    | ⬜     |       |               |

## Marketplace Phase 1: Laundries onboard and take orders (separate product, ≈8–10 weeks)

Separate product (ADR-0021); plan: [`docs/plan/marketplace-plan.md`](../plan/marketplace-plan.md). Business and legal work (lawyer, accountant, laundry list, shop visits) runs in parallel; see plan §13 (M0).

| ID    | Prompt                                                                                                     | Depends on          | Model  | Size | Status | Owner           | Research note                                                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------- | ------------------- | ------ | ---- | ------ | --------------- | -------------------------------------------------------------------------------------------------------- |
| M1-01 | [Marketplace foundation: workspaces, Supabase project, latency spike](marketplace-1/M1-01-foundation.md)   | —                   | Opus   | M    | 🟨     | Muhammad Basith | [M1-01 foundation](../research/2026-10-31-M1-01-foundation.md) (latency results pending)                 |
| M1-02 | [Saudi locale profile in `@alahillah/i18n`](marketplace-1/M1-02-saudi-locale.md)                           | M1-01               | Sonnet | S    | ✅     | Muhammad Basith | [M1-02 Saudi locale](../research/2026-10-31-M1-02-saudi-locale.md) (real-device check waived; follow-up) |
| M1-03 | [Phone sign-in for customers and partners](marketplace-1/M1-03-phone-sign-in.md)                           | M1-01, M1-02        | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-04 | [Categories, vendor listings and import](marketplace-1/M1-04-categories-listings-import.md)                | M1-01, M1-02        | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-05 | [Claim and add-shop flows, admin verification](marketplace-1/M1-05-claims-and-verification.md)             | M1-03, M1-04        | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-06 | [Partner onboarding: price list, hours, slots, delivery, staff](marketplace-1/M1-06-partner-onboarding.md) | M1-05               | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-07 | [Public directory, shop pages and "ask to join"](marketplace-1/M1-07-directory-and-shop-pages.md)          | M1-04, M1-06        | Opus   | M    | ⬜     |                 |                                                                                                          |
| M1-08 | [Customer ordering on a shop page](marketplace-1/M1-08-customer-ordering.md)                               | M1-03, M1-06, M1-07 | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-09 | [Partner order board](marketplace-1/M1-09-partner-order-board.md)                                          | M1-08               | Opus   | L    | ⬜     |                 |                                                                                                          |
| M1-10 | [Order notifications by WhatsApp and SMS](marketplace-1/M1-10-notifications.md)                            | M1-03, M1-09        | Sonnet | M    | ⬜     |                 |                                                                                                          |
| M1-11 | [QR codes: standees, claim flyers, scan attribution](marketplace-1/M1-11-qr-codes.md)                      | M1-05, M1-07, M1-08 | Sonnet | M    | ⬜     |                 |                                                                                                          |
| M1-12 | [Marketplace hardening and launch readiness](marketplace-1/M1-12-hardening-launch.md)                      | M1-01 … M1-11       | Opus   | M    | ⬜     |                 |                                                                                                          |

Suggested split: Dev A (data and platform) M1-01 → M1-03 → M1-04 → M1-05 → M1-08 → M1-10 → M1-12; Dev B (apps and UI) M1-02 → M1-06 → M1-07 → M1-09 → M1-11. Check **Depends on** first.

## Parallel work (two developers)

- **Phase 0:**
  - Dev A (Muhammad Basith): P0-00 → P0-02 → P0-03 → P0-05.
  - Dev B (May Phoo Wai): P0-01 → P0-04 (pairs on P0-03 while waiting).
  - Together: P0-06.
- **Phase 1:**
  - Dev A (data and platform): P1-01 → P1-04 → P1-05 → P1-13 → P1-11 → P1-12 → P1-14.
  - Dev B (design and studio): P1-02 → P1-03 → P1-06 → P1-07 → P1-08 → P1-09 → P1-10 → P1-15 → P1-19.
  - Together: P1-16.
- Always check the **Depends on** column. The split is a suggestion.
