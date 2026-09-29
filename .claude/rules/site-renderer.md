---
paths:
  - "apps/site-renderer/**"
---

# Site renderer (static export)

- Output is static files only (`output: "export"`): no route handlers, server actions, middleware/proxy, ISR or runtime env secrets.
- Input is one frozen snapshot (design, catalog, theme and engine version) resolved before the build. Never fetch live data at render time.
- Generate every page × **published** locale. Missing Arabic hides the page or item.
- SEO:
  - per-locale title and description;
  - reciprocal `hreflang` for published locales plus `x-default`;
  - canonical URLs;
  - sitemap and robots;
  - `LocalBusiness` JSON-LD per locale.
- Images come from pre-generated variants with `srcset`. Keep JavaScript minimal: only forms, gallery, filters and cart are interactive.
- Forms post to the `api` Worker with Turnstile. No Supabase keys in the output.
