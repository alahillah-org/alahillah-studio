# Al Ahillah Studio (local only)

The developers' studio: library, "Use template", "Save as template" and site settings (P1-07); the visual editor comes with P1-09. It runs only on `127.0.0.1` and is never deployed (ADR-0005).

## Run it

1. Start Docker Desktop, then the local database: `pnpm db:start`.
2. Create a local staff user (local stack only): `pnpm studio:staff-user`. The email and password are in `scripts/local-staff-user.mjs`; any old TOTP factor is removed.
3. Start the studio with the local stack's public settings: `pnpm studio:local`, then open http://127.0.0.1:3100.
4. Sign in; the first sign-in shows a QR code for your authenticator app (TOTP). Every studio screen needs this two-factor session.

Against the hosted dev project instead, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publishable key only, never a secret key) and run `pnpm studio`.

## How it is secured

- The staff session lives in the browser (publishable key, supabase-js). Server actions receive the access token and check it with `requireStaff()` (`lib/server/auth.ts`): a verified `aal2` token and a `staff_profiles` row. Database writes then run as that staff member, so RLS applies. No secret key exists in the studio.
- Files are written only under `sites/` and `templates/`, through `designDir()` (`lib/server/paths.ts`): names must be slugs, paths can't leave those folders, symlinks are refused and existing folders are never overwritten. New folders are built in a temporary folder and renamed into place.
- "Use template" undoes its completed steps if a later one fails (`lib/server/steps.ts`).
- "Save as template" is only offered for a site with a published production release, and refuses to save while customer details (emails, phone numbers, the company name, domains, company id) remain anywhere in the text.
- The galleries (`/dev/ui`, `/gallery`) show sample data only and stay open.

## Tests

- `pnpm --filter @alahillah/studio test`: unit tests (path safety, compensation, templates, git hints).
- `pnpm db:test:studio`: `requireStaff()` against the local stack.
- `pnpm e2e` (Docker): includes `e2e/studio-shell.spec.ts`, which needs the local stack; it writes to a scratch design root (`STUDIO_REPO_ROOT`), never the repository.
