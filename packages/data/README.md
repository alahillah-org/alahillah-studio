# @alahillah/data

Supabase client factories, generated database types, typed repositories and the Zod schemas that mirror the database checks (P1-04). Evidence and decisions: [docs/research/2026-10-05-P1-04-supabase-schema.md](../../docs/research/2026-10-05-P1-04-supabase-schema.md).

## Entries

| Import                   | For                                           | What                                                                                                                                                                                                                                                                       |
| ------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@alahillah/data`        | portal, studio, api Worker                    | `createBrowserClient(url, publishableKey)`, repositories, schemas, types. Browser-safe. Refuses a secret key                                                                                                                                                               |
| `@alahillah/data/server` | **api Worker and CI only** (CLAUDE.md rule 5) | `createServerClient(url, secretKey)`: bypasses RLS, no session, non-browser User-Agent. Refuses a publishable key and a DOM. `createServerRpc` and `createServerStorage` (P1-05): the same rules over plain `fetch`, for the api Worker, which must not bundle supabase-js |

The server entry is kept out of browsers three ways:

- **Export conditions.** `workerd`/`worker` come first, so Workers get the real module. `browser` gets `src/server.browser.ts`, which throws on import. `default` serves Node and SSR. `test/bundle-guard.test.ts` builds a fixture with Vite for browser, server and Workers conditions.
- **ESLint.** `no-restricted-imports` and `no-restricted-syntax` (for `import()` and `require()`) apply everywhere except `apps/api`, `scripts/` (CI) and this package: the apps and the shared packages they import, server code included. `packages/config/eslint/server-only.test.js` tests the rule.
- **Dependencies.** `apps/site-renderer` doesn't declare this package at all.

## Repositories

Every function takes a `DataClient` and runs as that session, so row-level security decides. Owners reach their own companies, and agency staff need `aal2`. Inputs are validated with the schemas first: invalid input throws Zod's `ZodError` (with the field path) before any round trip. Database errors are `DataError` with the database code (`42501`, `22023`, `23503`, `P0002`). `NotFoundError` means the row doesn't exist, or RLS hides it or refused the write. A blank note on `setRequestStatus` counts as no note, as in the database.

- **Services and categories:**
  - `listServices` and `listServiceCategories` (the live catalog, or `{ removed: true }` for the 30-day "recently removed" view);
  - `createService`, `updateService`, `removeService`, `restoreService`, `reorderServices`;
  - the same five for categories.
- **Requests:**
  - `listRequests` (newest first; filters for status, type and test submissions), `getRequest`, `listRequestEvents`;
  - `setRequestStatus` (the RPC that checks the transition and records the event), `addRequestNote`, `fetchRequestStatusTransitions`.
- **Columns:** select lists are explicit (`SERVICE_COLUMNS`, `REQUEST_COLUMNS`, …). Signed-in users can't `select *` on `sites`: they read listed columns only.

## Schemas and text rules

- `src/text.ts` mirrors the database helpers (`private.trim_text`, `private.is_plain_text`, `private.has_format_chars`) with the same code points, and counts characters as Postgres does (code points, not UTF-16 units).
- Localized text drops a blank language: a blank Arabic name hides the item on the Arabic site.
- Optional localized fields become `null` when both languages are blank.
- `submitRequestBody` mirrors `submit_request` for the api Worker (P1-05): the visitor's fields only. It refuses a body that names `site_id`, `company_id` or `is_test`. The Worker derives the site from the Origin and test mode from the hostname, then builds the call with `submitRequestArgs(body, { siteId, isTest })`. The database also forces test mode for a site in demo mode.
- `requestReference({ type, number, isTest })` gives the reference everyone quotes (P1-05): `EQ-0042`, `QT-0042`, `TEST-QT-0003`. The same string in both languages; inside Arabic text show it in `<bdi dir="ltr">`. `submit_request` returns `request_is_test` so the reference follows what was stored.
- `photoCreate`, `photoUpdate` and `photoPath` mirror the `photos` checks for the P1-08 uploader. Keys are `companies/<company id>/<file>.<jpg|jpeg|png|webp|avif>` with a lower-case extension, and focal points have at most three decimals.
- Compile-time checks tie each schema to the generated `TablesInsert`/`TablesUpdate` types. Value sets such as statuses are checked by tests.

## Types

`src/database.types.ts` is generated: `pnpm db:types` (never edit it by hand). Generated `Insert`/`Update` types list columns that the column grants refuse. Use the schemas' input types instead.

## Tests

| Command                              | What                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @alahillah/data test` | Unit tests: text rules (the same cases as `supabase/tests/database/21-text-rules.test.sql`), schemas, key checks, registry transitions, and the bundling guard   |
| `pnpm db:test:data` (`test:db`)      | Against the local stack (`pnpm db:start`): the repositories as real owners, and the database's transitions equal the registry's. Runs in the `db-tests` workflow |
