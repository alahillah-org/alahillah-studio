# P1-17 research: section photos and external links

Date: 2026-10-12 · Prompt: [P1-17](../prompts/phase-1/P1-17-section-photos-and-links.md)

Sources were read on 2026-10-12. Repo facts were re-checked on branch `basith/p1-17` (from `main` at `6d8e5c6`).

## 1. Puck custom fields for a photo picker

**Installed version:** `@puckeditor/core` 0.23.0 (`apps/studio/node_modules/@puckeditor/core/package.json`).

**API** (`dist/actions-DA1J5F56.d.ts` lines 306–319 of the installed package; [custom field reference](https://github.com/puckeditor/puck/blob/main/apps/docs/pages/docs/api-reference/fields/custom.mdx); [custom fields guide](https://github.com/puckeditor/puck/blob/main/apps/docs/pages/docs/extending-puck/custom-fields.mdx)):

- A field is `{ type: "custom", label?, metadata?, render }`.
- `render` receives `{ field, name, id, value, onChange(value, uiState?), readOnly? }`.
- Puck stores whatever `onChange` is given, as the prop's value. A custom field can therefore own a whole object (`{ photoId, alt, focal }`).
- `FieldLabel` and `AutoField` are exported for building custom fields that look like Puck's own.
- Custom fields may appear inside `objectFields` and `arrayFields` (the `UserField` type parameter of `ObjectField`/`ArrayField`), so a Gallery item's photo can use one too.

**How it fits the bilingual projection** (`apps/studio/lib/bilingual`, ADR-0010):

- The bilingual spec comes from the **section's** Puck fields (`bilingualSpec` in `packages/sections/src/registry.ts`). It is not taken from the config the studio hands to Puck.
- Today `photoField` is an `object` field, so the spec of a photo prop is `{ kind: "object", fields: { alt: text } }`.
- **Decision:** keep `photoField` an `object` field in `packages/sections` (so the spec stays as it is), and tag it with `metadata: { role: "photo" }` (`FIELD_ROLE` in `packages/sections/src/core/fields.ts`; a link address is tagged `role: "linkUrl"`). When the studio builds the Puck config, it replaces every field tagged like that, at any depth, with a `custom` field.
- Because the custom field takes over the whole object, its value arrives already projected: `{ photoId, alt: "<text in the edited language>", focal? }`.
  - `merge()` treats it like any other object, so alt text in the other language is kept.
  - English and Arabic alt text are edited the same way as every other text: by switching the editing language. In Arabic, the "EN: …" reference line shows under the alt input.
  - One small addition to `merge` (code review): a photo object's spec carries `identity: "photoId"`. When the picture changes, the other language's alt starts empty instead of describing the old picture, so Checks asks for it.
- Section code still never imports Puck at runtime: `fields.ts` only adds metadata.

## 2. Reusing `PhotoPicker` and `uploadPhoto`

- `PhotoPicker` (`packages/ui/src/catalog/photo-picker.tsx`) **can't be reused as it is**, because it is built for one service's photo:
  - its focal point is saved on the `photos` row (`updatePhoto(focal_x, focal_y)`), but a section keeps its own `focal` in the design file;
  - its alt text is a two-language `BilingualField` that the service form saves to the row, but a section keeps `alt` in the design and edits one language at a time (ADR-0010).
- What **is** reusable, unchanged:
  - `preparePhoto` (sniffed type, 10 MB limit, HEIC message, resize to a 2560 px edge, re-encode, EXIF dropped);
  - `uploadPhoto` (company folder, random key, row insert, file cleanup when the insert fails);
  - the `catalog.photo.*` messages for upload problems (`tooLarge`, `heic`, `wrongType`, `unreadable`, `uploadFailed`).
- **Small shared refactor:** export the problem → message-key map (`PROBLEM_KEYS`) and `failureKey` from `@alahillah/ui/catalog`, so the studio field shows exactly the same messages.
- **Listing company photos:**
  - The data layer only has `getPhotos(ids, companyId?)`. It needs a new `listPhotos(client, companyId)`: that company's photos with `deleted_at is null`, newest first.
  - The query runs through the publishable key and the staff member's session, so the existing `photos_select` RLS policy applies (staff with aal2, or members of the company).
  - Previews use the existing `photoPreviewUrls` (signed URLs).
- **No schema change:**
  - `public.photos` is already per company and holds no service link.
  - `private.release_catalog` already returns every non-deleted photo of the company (`20261011104016_p1_11_releases.sql`, lines 137–143).
  - `scripts/release/photos.ts` (`designPhotoIds` → `neededPhotos`) downloads every UUID `photoId` in the design, and stops the release if one isn't the company's.

## 3. The `link` action kind under the versioning policy

- `action` (`packages/sections/src/core/schema.ts`) is a `strictObject` with `kind: z.enum(["call","whatsapp","email","page"])` and an optional `pageId`.
- **Proposed change:**
  - add `"link"` to the enum;
  - add an optional `url`;
  - add a `superRefine` that requires a safe `url` when `kind` is `"link"`.
- **This is a minor change** (plan §13.3, `.claude/rules/sections.md`, ADR-0009):
  - every stored value stays valid, because `url` is optional and the old kinds are unchanged;
  - existing values render exactly as before, because `resolveAction`'s existing cases are untouched;
  - no prop is renamed or changes meaning.
  - So `_v` stays 1 and no upgrade function is needed.
- **Evidence planned:**
  - `designs:validate` on every site and template;
  - a byte-identity test on their snapshots, which compares `buildSnapshot` output before and after against a stored hash.
- **Bilingual spec:** `url` is a `sharedTextField` (`localized: false`), so the projection and `localizeSection` pass it through unchanged in both languages.

## 4. Safe external links

**Validation** (shared by the Zod schema, the editor field and Checks, in `isSafeLinkUrl`):

- The text must equal its trimmed form and have no whitespace or control characters.
- It is at most 2000 characters. [RFC 9110 §4.1](https://www.rfc-editor.org/rfc/rfc9110#section-4.1) recommends supporting at least 8000 octets; 2000 is the long-standing safe limit across browsers and CDNs.
- It parses with WHATWG `new URL()` and `protocol === "https:"`. This refuses `http:`, `javascript:`, `data:`, `mailto:`, `tel:` and relative URLs, so those use their own kinds.
- `username` and `password` are empty (no `https://user:pass@host`).
- The hostname has a dot, is not `localhost` and is not an IP literal. A public site shouldn't link to a private host.

**Rendering:**

- An `<a href>` styled by `ActionLink`, with `target="_blank"` and `rel="noopener noreferrer"`. Sources:
  - [MDN rel=noopener](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/rel/noopener): blocks `window.opener` access;
  - [MDN rel=noreferrer](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/rel/noreferrer): no Referer header, so visitors' page paths are not leaked.
- A new tab keeps the visitor's place on the company site, which is the usual expectation for "live demo" or "app store" buttons. It must be announced ([WCAG technique G201](https://www.w3.org/WAI/WCAG22/Techniques/general/G201)).
  - A visually hidden suffix in the page language reads "(opens another website in a new tab)" / «(يفتح موقعًا آخر في علامة تبويب جديدة)». It comes from `site.json` `sections.opensExternal`.
  - An `ExternalLink`/`ArrowUpRight` icon (`aria-hidden`) is mirrored with `rtl:-scale-x-100`, because it points towards the reading direction.
- On the editor canvas the click is already prevented (`ActionLink` `editing`).

**Router CSP** (`apps/router/src/headers.ts` `PAGE_CSP`):

- Following a link is not restricted by CSP. The `navigate-to` directive was removed from the CSP Level 3 draft and no browser shipped it ([MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy)).
- `form-action 'self'` applies only to form submissions. No header change is needed.

**Checks** (`packages/engine/src/checks.ts`):

- new **blocking** `link-invalid`: an action with `kind: "link"` and a missing or unsafe `url`;
- new **blocking** `photo-not-company`: a UUID `photoId` that isn't one of the site's company photos, or any UUID photo in a design without a company. This runs only when the caller passes the company's photo ids, as the studio does.
- The existing `photo-alt-missing` warning is unchanged.
- The schema already refuses such files on Save and load. Checks makes the problem visible while editing, because the canvas works on unvalidated Puck data.

## 5. "Template designs" in the editor

- The visual editor opens only `sites/<slug>` (`siteDir()` in `pages/actions.ts`). It never opens `templates/`.
- Templates get their photos through "Save as template", which already turns company photo ids into placeholders (`templateFromSite`), and "Use template" refuses company ids (`siteFromTemplate`).
- The editor's equivalent of a template design is a site with no company (`companyId: null`, a draft): it has no photos to offer.
- **Proposed rule:** the photo field offers only placeholders, and no upload, when the site has no company. With a company it offers placeholders, that company's photos and upload.

## 6. Results

- **Reviews.**
  - security-reviewer: no High or Medium findings. L1 (only canonical addresses), L2 (the Header button) and L3 (releasing upload previews) are fixed. L4 (one UUID pattern) is a follow-up.
  - code-reviewer: both Majors are fixed. The Header link now renders like the others, and a test covers every section's buttons. The byte-identity test now compares only designs whose files are unchanged.
    - Minor fixes: a stray address on a non-link button is refused, with a new blocking check `link-unused`. Changing a picture empties the other language's alt. The removed-photo message is corrected.
  - rtl-i18n-reviewer: no Major findings. Fixed: an `aria-label` would have hidden the new-tab note, and one Arabic Checks message was reworded so `https://` doesn't reorder.
- **No change to existing designs (AC3).** `apps/site-renderer/test/designs-stable.test.ts` renders all 7 sites and templates in both languages. The output is byte-identical to hashes recorded with `main` at `6d8e5c6`.
- **An existing test changed.** `packages/sections/src/definitions.test.ts` "load in plain Node" got a 30 s timeout. Its assertion is unchanged. It takes about 0.5 s alone, but timed out at 5 s on `main` too while `pnpm verify` ran every package at once.

## Follow-ups

- `templateFromSite` copies a customer's `link` address into a template unchanged. Turn such buttons into a placeholder kind, or flag them in "Save as template".
- The editor shows the Puck "Page id" and "Website address" fields for every button kind. Hide the ones that don't apply when Puck supports per-field visibility inside objects.
- Make the UUID pattern in `checks.ts` match `catalog-preview.ts`, which is case-insensitive (security review L4; the schema already refuses upper case).
- A Gallery item photo is covered by unit tests only: the field conversion, and the identity merge through the same object spec. Add a studio E2E pick when the starter fixture gets a Gallery.
- Hero images and logos can't be removed in the picker; only a different photo can be chosen. Add "Remove" for optional photo props.
