# M1-05 · Claim and add-shop flows, admin verification

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-03, M1-04                                        |
| Suggested model | Opus                                                |
| Size            | L (4–5 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §6, §8, §11           |
| ADRs            | ADR-0026, ADR-0027, ADR-0024                        |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Owners claim an existing listing or add a missing shop in `apps/partners`. Platform admins verify the CR and licence in `/admin` before a shop can go live.

## Context

ADR-0026 defines the three claim routes and the rule that nothing goes live without an admin document check. ADR-0027 puts admin work in `apps/partners/admin` behind aal2. See mockup §4.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-05-claims.md`.

- [ ] Supabase MFA (TOTP) enrolment and the `aal2` check in RLS and RPCs, reusing the studio's `is_agency_staff` aal2 pattern.
- [ ] Private Storage buckets for documents: upload policies, signed URLs, size and type limits, and malware-safe handling of PDF and JPEG files.
- [ ] Secure single-use claim codes: format, entropy, expiry and hashing at rest.
- [ ] What a Saudi CR and a Balady or RCJY licence look like, and which fields an admin should check (validity date, activity, name match).

## Requirements

### Must

- **Tables:** `vendor_claims` (route, evidence, status, decided_by), `claim_codes` (hashed, single-use, expiring, linked to a vendor), `vendor_documents` (private bucket), `platform_admins`, `admin_audit`.
- **Claim routes:**
  1. Enter or scan a claim code.
  2. Request a code to the listing's business phone, using the M1-03 sender with a separate rate limit.
  3. Upload the CR and licence.

  Any route makes the user the vendor's `owner` in `vendor_members` with status `claim_pending`, then `verified` after the admin document check.

- **Add shop:** name EN/AR, map pin, district, business phone. Run `find_duplicate_vendors` and show "Is this your shop?" before creating a `pending_review` vendor.
- **Admin `/admin`** (aal2 required):
  - a verification queue (documents, claim evidence, approve/reject with reason);
  - a removal-request queue;
  - suspend/unsuspend;
  - claim-code generation for field visits (batch, printable list);
  - the audit log.
- "Remove my listing" request from a public listing (M1-07 adds the public link; this prompt adds the RPC and queue).
- Owner and admin notifications go through the outbox (templates EN/AR; delivery via M1-10, stubbed until then).

### Must not

- Let two users own one vendor without an admin decision (an ownership dispute goes to the queue).
- Show documents to anyone but the vendor's owner and admins.
- Allow admin RPCs at aal1.

## Deliverables

- Migrations and pgTAP tests; `apps/partners` claim, add-shop and admin routes
- Admin print view for claim codes; research note

## Acceptance criteria

1. Each of the three claim routes works end to end in EN and AR, and the vendor ends `claim_pending`.
2. A used or expired claim code is rejected. Ten wrong codes in a row lock the vendor's claim for an hour.
3. An admin at aal1 is refused every admin RPC; at aal2 they can approve, and the vendor becomes `verified`, with an audit row.
4. Adding a shop 40 m from a similar listing shows "Is this your shop?" first.
5. pgTAP: a non-owner cannot read another vendor's documents or claims; anon reads none.

## Tests to write

- Unit: code generation and hashing; claim state transitions.
- Database (pgTAP): RLS for every new table and bucket; aal2 enforcement; lockout.
- E2E (EN + AR, 360 + 1280): claim by code; add a shop with the duplicate prompt; admin approval.

## Out of scope

- Price list, hours and going `live` (M1-06); public pages (M1-07).

## Stop and ask if

- Document checks seem to need an external verification API (for example Wathq), which is paid.

## Handoff

- Update `docs/prompts/README.md`; research note
