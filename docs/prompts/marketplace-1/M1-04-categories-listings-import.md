# M1-04 · Categories, vendor listings and import

| Field           | Value                                    |
| --------------- | ---------------------------------------- |
| Phase           | Marketplace 1                            |
| Depends on      | M1-01, M1-02                             |
| Suggested model | Opus                                     |
| Size            | L (4–5 days)                             |
| Plan references | docs/plan/marketplace-plan.md §4, §5, §6 |
| ADRs            | ADR-0026, ADR-0024, ADR-0021             |
| Reviewers       | code-reviewer, security-reviewer         |

## Goal

Every laundry on the Jubail list exists in the database as an unclaimed listing with a map location. The laundry category is defined in git and synced to the database.

## Context

ADR-0026 sets the listing lifecycle and what unclaimed listings may contain. Plan §5 makes categories git configuration synced by CI.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-04-listings.md`.

- [ ] PostGIS on Supabase: `geography(point)`, GIST index, `ST_DWithin`, KNN `<->`, longitude-first `st_point`. Get the current docs for the installed Postgres version.
- [ ] `pg_trgm` similarity on Arabic and English names: normalisation (strip tashkeel, unify alef, yaa and taa marbuta) and a threshold for the duplicate check.
- [ ] Jubail districts: a source for names (EN/AR) and approximate boundaries (OpenStreetMap, ODbL attribution) or a point-in-district fallback.
- [ ] The import file format, and validating it with Zod.

## Requirements

### Must

- **Migrations with RLS and pgTAP tests:**
  - `cities`, `districts`, `categories`, `vendors`, `vendor_members`;
  - `vendors.status` enum (`imported`, `pending_review`, `claim_pending`, `verified`, `live`, `removed`, `suspended`);
  - `source` and `source_ref` columns.
- `categories/laundry/` in git (`category.json`, `attributes.json`, `price-template.json`, `form-blocks.json`, `status-flow.ts`), validated with Zod, plus a sync script run in CI (and locally) that upserts categories.
- An admin-only `import_vendors(jsonb)` RPC and a CLI script `pnpm market:import <file.csv>` that validates and imports rows idempotently (keyed by `source_ref`). It must reject rows missing a name or location, and must not import reviews, ratings or photos.
- A `find_duplicate_vendors(point, name)` RPC (distance ≤ 100 m and trigram similarity above the agreed threshold).
- A `vendors_near(point, category, radius)` RPC returning public fields only.
- Public read only through curated views or RPCs (ADR-0024). Base tables stay closed to anon.

### Must not

- Expose business phone numbers of `imported` listings publicly (they are used only for the claim code in M1-05).
- Commit the real import file (it lives outside git; add it to `.gitignore` and document where it's kept).

## Deliverables

- `supabase-market/migrations/*`, `supabase-market/tests/*`
- `categories/laundry/*`, the sync script and its CI step
- `scripts/market-import.ts` (or inside `packages/market-domain`) and a sample CSV with fake data
- Research note

## Acceptance criteria

1. Importing the sample CSV twice creates each vendor once. Invalid rows are reported with line numbers.
2. `vendors_near` returns the nearest listings first, with distance in metres, and only public columns.
3. `find_duplicate_vendors` flags a fake "Al Noor Laundry" 40 m from an existing "مغسلة النور" and does not flag a different name 40 m away.
4. pgTAP: anon can't select base tables; customers can't write vendors; only admins can call `import_vendors`.
5. CI fails if `categories/laundry/*` doesn't validate.

## Tests to write

- Unit: Zod schemas, CSV parsing, Arabic normalisation.
- Database (pgTAP): RLS on every new table, RPC permissions, duplicate detection cases, nearest ordering.

## Out of scope

- Claims and verification (M1-05), price lists (M1-06), public pages (M1-07).

## Stop and ask if

- The duplicate threshold gives false matches on the real list.
- District boundaries need a paid or restricted data source.

## Handoff

- Update `docs/prompts/README.md`; research note; note the threshold in plan §6
