# P1-07 · Studio shell: staff login, library, templates

| Field           | Value                            |
| --------------- | -------------------------------- |
| Phase           | 1                                |
| Depends on      | P1-02, P1-03, P1-04              |
| Suggested model | Opus                             |
| Size            | L                                |
| Plan references | §12, §14, §15.1, §23             |
| ADRs            | ADR-0001, ADR-0005               |
| Reviewers       | security-reviewer, code-reviewer |

## Goal

Developers open the local studio, sign in with their staff account (2FA), see all templates and sites, create a new site from a template in one step, save a published site as a new template, and edit site settings.

## Context

The studio runs only on `127.0.0.1` (ADR-0005). Design files are read and written through `@alahillah/engine`. Company and catalog data go to Supabase with the staff member's own session (no secret key on laptops).

## Research first

- [ ] Supabase Auth for a local Next.js 16.3 app:
  - email + password + TOTP MFA enrollment and challenge;
  - getting an `aal2` session;
  - whether `@supabase/ssr` is needed (cookies) or a client-only session is simpler and safe for a localhost tool.
    Record the choice.
- [ ] Next.js 16.3 route handlers or server actions for filesystem access (read `node_modules/next/dist/docs/`). Server-only modules (`server-only` package).
- [ ] Safe filesystem operations: path validation (no traversal outside `sites/` and `templates/`), atomic copy, slug rules.

## Requirements

### Must

- **Auth:** sign-in page, TOTP enrollment on first login, and challenge. Every page requires an `aal2` staff session. Sign-out.
- **Library** (`/`):
  - templates and sites read from the repo folders, joined with Supabase (company name, status);
  - search and filter by status and website type;
  - git status hints (the file changed since last commit).
- **Use template:**
  - form: company name EN/AR, slug (validated, unique), website type (module preset), default locale, contact basics;
  - on submit: create the company + site rows (staff session, RLS-permitted);
  - copy the template folder via the engine (new section IDs), insert `catalog-seed.json` rows for the company, and record provenance;
  - **compensate on failure**: if any step fails, roll back what was created and show the error.
- **Save as template:**
  - allowed only from a site with a published production release;
  - asks for the template name EN/AR and category;
  - copies the design, replaces the profile with placeholders, and removes domains and company ID;
  - exports the catalog to `catalog-seed.json` with placeholder prices and text;
  - shows a diff preview before writing.
- **Site settings:** profile (EN/AR), theme preset and values (with a live preview swatch), modules (validated by the registry), locales (status, reviewed flag), domains list, notification emails. Writes through the engine writer.
- The dev server binds to `127.0.0.1` only (already in `package.json`). Keep it that way.

### Must not

- No secret key, no service role, no network exposure.
- Never write outside `sites/` and `templates/`. Never modify a site folder other than the one being edited.

## Deliverables

- `apps/studio/app/**` pages, server modules for filesystem and engine calls, auth components, research note.

## Acceptance criteria

1. Without an `aal2` session, every route redirects to sign-in (E2E). A staff user without MFA can't access data (RLS test from P1-04 plus a UI test).
2. "Use template" with the Base template creates a valid `sites/<slug>/` (`pnpm designs:validate` passes), company and site rows, and seeded catalog rows. A forced failure mid-way leaves no partial state (test).
3. "Save as template" produces a template folder with no company ID, domains, emails or real prices (test scans the output).
4. Site settings changes persist to files and validate. Invalid module combinations are blocked with a clear message.
5. Path traversal attempts in the slug or template name are rejected (unit test).
6. security-reviewer: "Safe to merge". `pnpm verify` passes.

## Tests to write

- Unit: slug validation, path safety, placeholder replacement, compensation logic. E2E: sign-in and MFA (with a test TOTP secret), use template, save as template, settings.

## Out of scope

- The visual page editor (P1-09), catalog editors (P1-08).
