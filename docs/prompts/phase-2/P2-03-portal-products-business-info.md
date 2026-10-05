# P2-03 · Portal: products and business info

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 2                                                   |
| Depends on      | P2-02                                               |
| Suggested model | Sonnet                                              |
| Size            | M                                                   |
| Plan references | §16                                                 |
| ADRs            | ADR-0006                                            |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

Owners manage their products (add, edit, remove, price, photos, category, in/out of stock) and their basic business info (opening hours, phone, WhatsApp number) from their phone. The website updates automatically.

## Research first

- [ ] Mobile-friendly bulk actions (select many → hide, show, change category) and accessible patterns.
- [ ] Business hours UI: multiple ranges per day, closed days, UAE week conventions, special closures (Eid): data model and display.
- [ ] Phone and WhatsApp number validation and normalization for UAE numbers (E.164) with a maintained library vs a simple rule set.

## Requirements

### Must

- Portal **Products** tab: list with search, filters (category, visible, out of stock), bulk hide/show, create and edit forms (P1-08 patterns), photos (multiple, reorder, alt text), a Translate button only if the translate helper prompt has been built by then (ADR-0015), missing-Arabic warnings, soft delete with undo.
- Portal **Business info** tab:
  - opening hours editor (per day, multiple ranges, closed, special dates);
  - phone and WhatsApp (validated E.164, shown with `<bdi>`);
  - saved to a new `business_profile` table (a migration with RLS), merged into the snapshot at build time. The design files keep only the layout.
- Engine and renderer: business profile data comes from Supabase at build time (profile fields in `site.json` become defaults, overridden by the owner's values). Document this change in the plan and an ADR, because it changes what lives in git.
- Changes trigger the pending → rebuild loop.

### Must not

- Owners can't edit anything about layout, theme or page structure.

## Acceptance criteria

1. E2E (EN and AR, 360px): an owner adds a product with 2 photos, marks another out of stock, updates the opening hours, and the live test site shows the changes after the rebuild.
2. RLS tests for `business_profile`. Invalid phone numbers are rejected on the client and the server.
3. An ADR records "business profile fields moved from git to Supabase".
4. Reviewers: "Ready" / "Safe to merge".

## Out of scope

- Import (P2-04), orders (P3-01).
