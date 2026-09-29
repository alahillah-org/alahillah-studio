# P1-08 · Catalog editors and photos (shared by studio and portal)

| Field           | Value                                                         |
| --------------- | ------------------------------------------------------------- |
| Phase           | 1                                                             |
| Depends on      | P1-03, P1-04, P1-05                                           |
| Suggested model | Sonnet                                                        |
| Size            | M                                                             |
| Plan references | §15.1, §16, §20.3, §22, §23                                   |
| ADRs            | ADR-0006                                                      |
| Reviewers       | security-reviewer (uploads), rtl-i18n-reviewer, code-reviewer |

## Goal

One set of bilingual, mobile-friendly editors for service categories and services, including photo upload and a Translate button, used by both the studio (staff) and the portal (owners).

## Context

Owners edit data, not design (ADR-0006). The same components must work with a staff session (any company, `aal2`) and an owner session (their own company). RLS enforces access. The UI just reflects it.

## Research first

- [ ] Supabase Storage uploads from the browser with a user session:
  - standard vs resumable uploads;
  - size and MIME limits enforced by bucket configuration;
  - path conventions `companies/<company_id>/<uuid>.<ext>`;
  - signed URLs for private buckets in editor previews.
- [ ] Client-side image checks: magic-byte sniffing, dimensions, optional downscaling before upload (canvas or `createImageBitmap`), HEIC from iPhones (browser support; convert or reject with a clear message).
- [ ] Accessible drag-to-reorder for lists (keyboard support), e.g. dnd-kit. Check maintenance and license, or a simple up/down alternative.
- [ ] Form library choice (React Hook Form + Zod resolver vs native). Keep it light for the portal bundle.

## Requirements

### Must

- In `packages/ui/src/catalog/`:
  - `CategoryList`, `CategoryForm`, `ServiceList`, `ServiceForm`, `PhotoPicker`, `TranslateButton`;
  - data access through `@alahillah/data` repositories;
  - validation mirroring the DB (Zod).
- Service fields: name, short description, body (plain text with paragraphs in Phase 1), price label (all `{en, ar}`), category, photo, featured, visible, sort order.
- **Reorder:** keyboard-accessible, persisted.
- **Soft delete with undo** (toast), and a "recently removed" view for 30 days.
- **Translate:**
  - calls `/v1/translate` (P1-05) with the user's JWT;
  - fills the empty Arabic field as a draft, visually marked "machine translated: please check";
  - never overwrites existing Arabic without confirmation.
- **Missing Arabic:** the item shows a warning badge ("Hidden on Arabic site until the Arabic name is added").
- **Photos:**
  - JPEG, PNG and WebP only;
  - ≤ 10 MB;
  - checked client-side, and again by bucket policy and limits;
  - alt text `{en, ar}`;
  - focal point picker (simple click to set).
- Loading, empty and error states in both languages. Optimistic updates with rollback on error.

### Must not

- No design or layout controls in these components.
- No direct storage paths chosen by users. The server-side policy restricts writes to the user's company folder.

## Deliverables

- `packages/ui/src/catalog/**`, tests, and demo usage on the studio route `/sites/[slug]/catalog`.

## Acceptance criteria

1. Staff can manage any company's catalog (with `aal2`). An owner session (tested via a portal harness page) can manage only its own. Cross-company attempts fail at RLS and the UI shows the error.
2. Upload rejects wrong types (by magic bytes, not extension) and oversized files. Accepted uploads land in `companies/<id>/`.
3. Translate fills an empty Arabic field and asks before overwriting.
4. Reorder works with the keyboard. Soft delete + undo works. The missing-Arabic warning shows.
5. E2E in EN and AR at 360 and 1280. rtl-i18n and security reviewers: "Ready" / "Safe to merge".

## Tests to write

- Unit: validation, file sniffing, translate merge logic. E2E: CRUD, reorder, upload, translate (mocked), cross-company denial.

## Out of scope

- Products (P2-02/P2-03), spreadsheet import (P2-04), rich text formatting.
