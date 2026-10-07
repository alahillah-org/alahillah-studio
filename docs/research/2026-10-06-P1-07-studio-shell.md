# P1-07 summary: studio shell

Date: 2026-10-06 · Prompt: [P1-07](../prompts/phase-1/P1-07-studio-shell.md) · Detailed notes: [studio auth](2026-10-06-P1-07-studio-auth.md), [studio files](2026-10-06-P1-07-studio-files.md).

## Decisions (approved 2026-10-06)

1. **Auth:** client-only Supabase session (no `@supabase/ssr`, no new dependency); every server action receives the access token and checks it (`requireStaff`: verified `aal2` + `staff_profiles` row). A bearer token isn't sent automatically like a cookie, so other local pages can't use it (CSRF).
2. **Local stack:** Docker Desktop on the developers' laptops; `pnpm studio:local` passes only the public settings. Test setup may use the local stack's well-known secret key, in the test process only, refused for any non-local URL (`scripts/local-supabase.mjs`).
3. **Template for tests:** a fixture (`apps/studio/test/fixtures/templates/starter`); `templates/` stays empty until P1-15.
4. **Notification emails:** shown as the company's owner accounts (count), read-only; addresses live in auth and are managed in the portal (P1-05 sends to owners). Extra addresses are a follow-up if needed.
5. **Galleries stay open** (`/dev/ui`, `/gallery`): sample data, no actions. Every screen with company data needs the staff gate.

## Findings while building

- `templateFile` gains a required `category` (the prompt's "category"; library filter). No template existed yet, so nothing breaks.
- "Save as template" also scans **page text and the catalog** for customer details (emails, phone numbers, the company name, domains, company id) and refuses to save while any remain. The profile isn't the only place owners write their details; the first manual run found a phone number in an FAQ answer. The FAQ section's default answer no longer contains a phone number (affects only new FAQ sections; the gallery baselines don't change, because the answers are collapsed in the screenshots).
- Two bugs found by trying the real flow: React reused the password field as the TOTP field (the password showed in the code box) — each step now has its own form; Supabase returns the QR code already as a `data:` URL.
- TOTP codes typed in the last moment of their 30 s window can expire before the server checks them; the test helpers wait for a fresh window (`scripts/totp.mjs`).
- Turborepo filters environment variables: the studio's public Supabase settings are in the `build` hash and passed through for `dev` and `e2e`.
- Playwright loads specs as native ES modules: JSON imports in `@alahillah/sections` now carry `with { type: "json" }`.
- The library lists `sites/p0-05-test` as invalid: it still uses the P0 spike sections (P1-06 follow-up).

## Review fixes (2026-10-06)

- **Security H1:** "Save as template" replaced nothing in photo references, so a customer's Supabase photo ids would have reached the template and every site made from it. Templates now get placeholder photos (`PLACEHOLDER_PHOTO`), "Use template" refuses a template with a real photo id, and the scan flags any. P1-10 must still resolve photos by `company_id`, never by id alone.
- **Security lows:** the post-sign-in redirect is resolved as a URL (tabs and newlines made `/\t/evil.example` another site); settings keep `status` from the file; the save checks that `site.json` and the database row are the same company; compensation checks that deletes removed a row; unexpected errors return a generic message; design folders with symlinks are refused; the public Supabase build variables apply to the studio build only; a database test calls every server action with a password-only and a non-staff token.
- **Code review majors:** a catalog step that fails part-way is undone too (its categories would block deleting the company); site settings write `site.json` only (the loader's upgraded pages must never be written back, CLAUDE.md rule 2) and refuse a site that needs a file-format upgrade.
- **Scan:** names match as whole words ("Spa" doesn't flag "spacious"); the company's own phone and WhatsApp numbers are found in any spacing, dotted numbers too; the address is checked.
- **Template provenance (plan §14.2 step 5) is deliberately not recorded in the template:** the source site's slug and company identify the customer, which a template must not carry. Git history records where a template came from (the commit that added it).
- `requireStaff` uses `getClaims`: with asymmetric signing keys this verifies locally, so a signed-out token stays valid until it expires (at most an hour). Acceptable for a localhost tool.

## Follow-ups

- Owner email addresses in settings need a staff-only RPC (auth.users isn't reachable from the staff session); only the count is shown now.
- "Use template" from the command line (`pnpm site:new`, plan §14.1) reuses `createSiteFromTemplate`; not built here.
- Site settings edits `site.json` fields only; page text is edited in the visual editor (P1-09).
