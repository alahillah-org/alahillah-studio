# ADR-0027: Marketplace admin work happens in a hosted area of the partner app, behind aal2

- **Status:** Accepted
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (section "Nine decisions collide", item 9), [ADR-0005](0005-local-studio-designs-in-git.md), [technical notes](../research/2026-10-31-marketplace-jubail/notes/marketplace-technical-architecture.md)

## Context

ADR-0005 keeps the studio on developers' laptops. The marketplace needs day-to-day operations that cannot wait for a laptop: verifying claims and documents, handling removals and disputes, suspending vendors, and seeing basic metrics. Tools like Retool or Appsmith would need the Supabase secret key, which rule 5 forbids outside the `api` Worker and CI.

## Options considered

1. **Use the local studio.** Violates the need for timely operations; the studio is a design tool.
2. **Third-party admin builder.** Needs the secret key or a broad service role; extra vendor.
3. **An `/admin` area in `apps/partners`**, using the publishable key and RLS, gated by a `platform_admins` table and an aal2 (authenticator app) session, the same pattern as studio staff (`is_agency_staff` with aal2).

## Decision

Option 3. Admin routes live under `/admin` in `apps/partners`. Every admin capability is a `security definer` RPC that checks `platform_admins` membership and `aal2`, and writes an audit row. ADR-0005 is unchanged for the studio.

## Consequences

- Admins log in with a phone code plus an authenticator-app second factor.
- Category definitions (attributes, form blocks, status flows) stay in git and are synced by CI, so adding a category remains a reviewed code change, not an admin-panel edit.
