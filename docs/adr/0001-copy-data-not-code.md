# ADR-0001: Copy data, not code (Canva-style templates)

- **Status:** Accepted
- **Date:** 2026-09-29
- **Evidence:** `docs/research/2026-09-29-template-website-studio-options.md` §A, §D; `docs/research/notes/template_cloning_versioning_patterns.md`

## Context

The business model is a template library: clone the closest template for each new customer, adjust it, and save good results as new templates. Delivered sites must not change when templates change.

## Options considered

1. **Per-customer code copies** (repo or folder per customer): total freedom, but every security fix has to be applied N times. Next.js had 5 security release events in the 10 months to September 2026. Not viable for two developers.
2. **Copy data (a JSON design document) rendered by one shared engine**: the approach Canva, Framer, Duda, Webflow and Shopify use for "use template".
3. **Live-linked templates**: change once, update everywhere. Breaks "frozen".

## Decision

Option 2. A site is a design document (`sites/<slug>/`) plus company data (Supabase). "Use template" and "Save as template" are copies. Nothing links a site to its template after creation. Code is never forked per customer.

## Consequences

- One codebase to patch. Customer specifics live only in data.
- Needs section versioning (ADR-0009) so engine changes don't alter frozen sites.
- Live-linked shared libraries are deferred (plan §30).
