# P2-02 · Product Catalog module

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 2                                                   |
| Depends on      | P1-16                                               |
| Suggested model | Opus                                                |
| Size            | L                                                   |
| Plan references | §4, §17, §18.2, §20.2, §24                          |
| ADRs            | ADR-0003, ADR-0006                                  |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Businesses can show a product catalog: categories, product listings, product pages with photos and prices, and search and filters in both languages. Visitors can send product enquiries.

## Research first

- [ ] Client-side search for static sites: a JSON index with a tiny search library vs hand-rolled matching. Arabic normalization (alef variants, taa marbuta, diacritics removal), English stemming needs, index size for 2,000 products.
- [ ] Product page SEO: `Product` structured data **without** offers or checkout, or with price as informational. Check Google's guidance for non-ecommerce catalogs.
- [ ] Faceted filters UX for mobile (sheet/drawer, RTL side).

## Requirements

### Must

- A migration:
  - `product_categories` (nested, one level of parents);
  - `products` (SKU, `{en, ar}` name and description, price, currency AED, `photo_ids`, attributes jsonb for filters, visible/"out of stock", sort, soft delete);
  - RLS, tests, activity log and pending triggers.
- Modules `catalog` and `enquiries` (product enquiry form with a product reference snapshot).
- Sections (versioned, bilingual, screenshot-tested): `ProductGrid` (selection rules), `CategoryNav`, `ProductDetail` page template, `ProductSearch` (client-side with an Arabic-normalized index), `ProductEnquiryForm`.
- Renderer:
  - product and category pages per locale;
  - a per-site search index JSON generated at build time;
  - pagination for large categories (static pages);
  - image variants.
- Snapshot builder: include products and categories, plus the price list for later order validation.
- Studio: product and category editors (reuse the P1-08 patterns) for initial setup.
- Performance: a catalog of 2,000 products builds within the budget measured in P0-03 × 3, or document the limit and the plan (P3-04).

### Must not

- No cart or checkout (P3-01). No live stock.

## Acceptance criteria

1. A fixture catalog (500 products, EN/AR) builds. Category, product and search pages work in both languages. Arabic search finds results with and without alef or taa-marbuta variants (unit tests on normalization).
2. Missing Arabic hides a product on Arabic pages only.
3. A product enquiry creates a request with the product snapshot. The owner sees it in the portal.
4. The 2,000-product build time is measured and documented.
5. Reviewers: "Ready" / "Safe to merge". Lighthouse mobile ≥ 90 on a category page.

## Out of scope

- Owner product editing in the portal (P2-03), import (P2-04), orders (P3-01).
