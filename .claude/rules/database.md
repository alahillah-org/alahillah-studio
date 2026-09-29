---
paths:
  - "supabase/**"
  - "packages/data/**"
---

# Database (Supabase / PostgreSQL)

- **Append-only migrations.** Never edit or delete an existing file in `supabase/migrations/`. Use the `/db-migration` skill.
- **RLS on every table**, deny by default:
  - owners and company staff get their own company's rows via `memberships`;
  - agency staff get all companies only with `auth.jwt() ->> 'aal' = 'aal2'`;
  - `anon` gets nothing except through explicit `security definer` functions.
- Tables the portal doesn't need through the Data API go in a non-exposed `private` schema. Operational tables (releases, outbox, counters) are written only by functions or CI.
- `security definer` functions:
  - `set search_path = ''`;
  - fully qualified names;
  - validate inputs;
  - `revoke execute … from public` and grant only to the roles that need it.
- Every tenant row has `company_id uuid not null` with a foreign key and an index. Localized text is `jsonb` `{en, ar}`.
- Multi-row writes (request + details + number + event + outbox) happen in **one** function call and one transaction.
- Request numbers come from a counter row (`update … returning`), never from sequences, which leave gaps.
- Order items copy name, SKU, price and quantity. Never reference live prices for historical orders.
- Soft delete (`deleted_at`) for owner-removed catalog items; a purge job deletes after 30 days.
- Every change needs pgTAP tests in `supabase/tests/` for cross-company isolation (A vs B) on every operation.
- Types: regenerate `packages/data/src/database.types.ts` with `supabase gen types`. Never hand-edit it.
- The Supabase secret key is used only in `apps/api` and CI. `packages/data` exposes separate client factories for publishable-key (browser) and secret-key (server-only) use. The server-only one must never be importable from `apps/portal`, `apps/studio` client code or `apps/site-renderer`.
