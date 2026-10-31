# M1-07 · Public directory, shop pages and "ask to join"

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-04, M1-06                                        |
| Suggested model | Opus                                                |
| Size            | M (2–3 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §2, §6, §11           |
| ADRs            | ADR-0026, ADR-0024, ADR-0025                        |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Visitors to `apps/market` see every Jubail laundry nearest first. Live shops have a full page with prices; unclaimed ones show the limited page with "ask this laundry to join" and "claim it". Search engines can index the directory and shop pages.

## Context

ADR-0026 fixes what unclaimed listings may show. ADR-0024 allows anon reads only through curated views and RPCs. Mockup §2 (home, shop menu) and §4 (unclaimed page).

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-07-directory.md`.

- [ ] Pre-rendering or SSR of shop and directory pages in the M1-01 framework: canonical URLs, `hreflang` EN/AR, sitemap, and JSON-LD `LocalBusiness` / `DryCleaningOrLaundry`.
- [ ] Getting the customer's location: the browser Geolocation permission UX, a district picker fallback, and storing nothing until login.
- [ ] Abuse protection for "ask to join": Turnstile, phone verification or not, rate limits.

## Requirements

### Must

- **Directory** `/{locale}/jubail/laundry`: a list (and simple map) of vendors nearest first, with a filter by district. Live vendors show rating placeholder, distance, delivery fee and turnaround. Unclaimed vendors show the badge.
- **Live shop page** `/{locale}/l/{slug}`: the price list grouped by the category's form blocks (wash & iron / iron only / dry clean; men / women / kids / household), hours, delivery info and an "Order" entry point (ordering itself is M1-08).
- **Unclaimed page:** only the ADR-0026 fields, "ask this laundry to join" (phone with a verified code, or the logged-in user's number; one per phone per vendor), "Is this your shop? Claim it" linking to `apps/partners` claim, and a "remove this listing" request link.
- Vendor slugs are stable, unique and Latin (transliterated), with Arabic shown on the page.
- Owners and admins see the ask-to-join count for their vendor.

### Must not

- Show prices, slots or order buttons on non-live vendors.
- Show business phone numbers of imported listings.
- Show third-party reviews or photos.

## Deliverables

- `apps/market` directory and shop routes, SEO metadata, sitemap; public views/RPCs and pgTAP tests; research note

## Acceptance criteria

1. The directory lists vendors nearest first from a chosen district, in EN and AR (RTL) at 360 and 1280 px.
2. An unclaimed vendor page has no price, slot, order or phone element (E2E asserts their absence).
3. "Ask to join" twice from the same phone counts once. Rate limits apply.
4. Pages include `hreflang`, a canonical URL and valid JSON-LD. The sitemap lists live and unclaimed pages.
5. pgTAP: public RPCs return no private columns; anon can't read `join_requests`.

## Tests to write

- Unit: slug generation, form-block grouping.
- Database (pgTAP): public views and RPC column lists; `join_requests` dedupe and RLS.
- E2E (EN + AR, 360 + 1280): directory, live page, unclaimed page, ask-to-join.

## Out of scope

- Ordering (M1-08), reviews and search (M2).

## Stop and ask if

- SEO rendering needs a different hosting model from the one chosen in M1-01.

## Handoff

- Update `docs/prompts/README.md`; research note
