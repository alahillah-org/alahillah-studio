# P1-17 · Studio: section photos and external links

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 1                                                   |
| Depends on      | P1-09                                               |
| Suggested model | Opus                                                |
| Size            | M                                                   |
| Plan references | §13.2, §13.3, §15.2, §22, §23                       |
| ADRs            | ADR-0001, ADR-0004, ADR-0007, ADR-0009, ADR-0010    |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Staff can put **real images** into any section, such as a logo, a product screenshot or a photo of the work, and can make a button open an **external website** (for example a live demo or an app store page). Both are done in the studio editor, with no hand-typed ids or URLs in JSON.

## Context

**Why:** our own company site (P1-18) and every serious customer site need both. They are general studio features, never special code for one site (CLAUDE.md rule 1).

**Verified in the repo on 2026-10-12 (re-check, don't assume):**

- **Section photos are typed by hand.**
  - `packages/sections/src/core/fields.ts` `photoField` says "picker in P1-08/P1-09; until then the photo id is typed".
  - The P1-09 note (`docs/research/2026-10-09-P1-09-puck-editor.md`) lists "Photo picker field for section images" as a follow-up.
- **Photos already belong to the company, not to a service.**
  - `uploadPhoto` (`packages/data/src/repositories/photos.ts`) takes `companyId`, the file, the sniffed extension, the size and an optional bilingual alt text.
  - `packages/ui/src/catalog/photo-picker.tsx` already does choose → check bytes → resize → upload → alt → focal point for services.
  - So **no schema change should be needed**. Confirm this before planning.
- **Releases already publish design photos.** `scripts/release/photos.ts` `designPhotoIds` collects every UUID `photoId` in `site.json` and the pages, so a photo picked for a section is built into the release.
- **Templates must never reference a company photo.** `siteFromTemplate` and `templateFromSite` (`packages/engine/src/clone.ts`) refuse or replace them; keep that.
- **Buttons are limited.** `action` (`packages/sections/src/core/schema.ts`) has kinds `call`, `whatsapp`, `email` and `page` only. There is no external link.

## Research first (before any code)

Write the findings to `docs/research/YYYY-MM-DD-P1-17-section-photos-and-links.md`.

- [ ] **Puck custom fields for a photo picker.** Use the installed `@puckeditor/core` version and its bundled or official docs. Cover the custom field API, how the value is stored, and how it works with the bilingual projection in `apps/studio/lib/bilingual`.
- [ ] **Reusing `PhotoPicker`.** Can `PhotoPicker` and `uploadPhoto` be reused as they are, or do they need a small shared refactor? List the company photos for the picker through the existing data layer, as the signed-in staff member, so RLS applies.
- [ ] **Adding the `link` action kind.** Is it a **minor** change under the versioning policy (plan §13.3, `.claude/rules/sections.md`)? Old files must stay valid and render the same, and `_v` should not need a bump. If research says otherwise, stop and ask.
- [ ] **Safe external links.**
  - `https:` only;
  - no credentials in URLs, and no `javascript:`/`data:`;
  - a length limit;
  - how the link renders: `rel="noopener noreferrer"`, `target` behaviour, an accessible label for "opens a new site";
  - how it fits the router CSP (navigation isn't restricted by CSP, but confirm);
  - how Checks should flag a bad or missing URL.

## Requirements

### Must

- **A section photo field in the editor:**
  - pick one of the company's existing photos, pick a template placeholder, or upload a new photo;
  - uploads use the same checks as the catalog: sniffed type, 10 MB limit, HEIC message, resize;
  - alt text in English and Arabic;
  - an optional focal point.
  - It works for every `photo` prop: Header logo, Hero, About, Gallery items and others.
  - It replaces hand-typed ids. Existing stored ids keep working.
  - In **template** designs only placeholders can be picked.
- **An external link action:**
  - a new action kind `link` with a bilingual label and a `url` (`https` only, validated in the Zod schema and in the editor);
  - it renders as a normal button or link with `rel="noopener noreferrer"`;
  - it is announced to screen readers as leaving the site, in both languages;
  - Checks reports a missing or invalid URL as **blocking**.
- **Checks:** a photo with missing alt text in a published language is still a warning (existing rule). A photo id that doesn't belong to the site's company is blocking.
- **Bilingual and RTL:** all new studio and section text in EN and AR. Directional icons flip in RTL. Logical classes only.

### Must not

- No database schema change unless research proves it necessary. If it does, stop and ask.
- No secret key in the studio. Uploads run as the signed-in staff member.
- No free-text URLs anywhere except the validated `link` action.
- No rewriting of stored design files. No breaking change to existing sections.

## Deliverables

- The studio photo field and its wiring.
- The `action` schema and render changes in `packages/sections`.
- Checks rules in `packages/engine`.
- EN/AR messages.
- Tests.
- The research note.

## Acceptance criteria

1. **Choosing photos.** In the editor, staff can upload or choose a company photo for a Hero, Header logo and Gallery item. The design file stores its id, the demo build shows it, and a template design only offers placeholders.
2. **Link buttons.** A Hero button with `kind: "link"` and `https://example.com` renders with `rel="noopener noreferrer"`. `http:`, `javascript:` and empty URLs are refused by the schema, and Checks blocks them.
3. **Nothing changes for existing designs.** Every existing site and template still passes `pnpm designs:validate`, and their snapshots are byte-identical (no visual change).
4. **EN/AR at mobile and desktop.** The new field and the link button work in EN and AR at 360 and 1280 px (Playwright), with no overflow and correct RTL.
5. **Reviews.** security-reviewer: no High findings open.

## Tests to write

- **Unit:**
  - the `link` schema (valid and invalid URLs);
  - render attributes;
  - the Checks rules;
  - snapshot stability for existing designs.
- **Studio E2E:** upload, then pick, then save, then reload shows the photo; template designs get placeholders only.
- **Renderer:** a link button and a company photo in the sample build.

## Out of scope

- New sections or new section variants.
- Video.
- Image editing beyond the existing resize and focal point.

## Stop and ask if

- Research contradicts this prompt, the plan or an ADR.
- A schema change, a new dependency or a paid service seems necessary.
- The `link` kind turns out to need a major version.

## Handoff

- Update `docs/prompts/README.md`: status ✅, research note, follow-ups.
- Remove the "typed photo ids" notes from `fields.ts` and the P1-09 follow-up list.
