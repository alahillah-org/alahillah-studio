# ADR-0006: Owners edit data (not design) in the My Business portal

- **Status:** Accepted. Confirmed by P0-05 (2026-10-03), and the 2-minute debounce kept by P0-06 (2026-10-04): median 3 min 29 s from an owner edit to the live site
- **Date:** 2026-09-29

## Context

Owners want to update services, products and prices without contacting us, while sites must keep a professional, frozen design.

## Decision

- The portal lets owners manage requests, services, products, categories, photos and basic business info, all stored in Supabase and protected by RLS.
- Owners never edit layout, sections or theme.
- Saving marks the site "changes pending". A cron job in the `api` Worker triggers the `catalog-update` workflow after 2 minutes without new edits. The site rebuilds with the **live release's design version** plus the latest catalog.

## Consequences

- Catalog data is not in git. Templates carry `catalog-seed.json`, which is copied into Supabase on "Use template".
- Many edits mean many builds, so GitHub Actions minutes must be monitored.
- Owners are responsible for their own Arabic text (Translate button drafts it). Missing Arabic hides the item.
