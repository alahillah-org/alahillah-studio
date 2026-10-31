# ADR-0024: Marketplace customers sign up themselves with phone codes; vendor listings are publicly readable through curated views

- **Status:** Accepted
- **Date:** 2026-10-31
- **Deciders:** Muhammad Basith
- **Evidence:** [`docs/research/2026-10-31-marketplace-jubail/report.md`](../research/2026-10-31-marketplace-jubail/report.md) (sections "Order lifecycle, auth and notifications"), [technical notes](../research/2026-10-31-marketplace-jubail/notes/marketplace-technical-architecture.md), [ADR-0014](0014-request-statuses-from-module-registry.md)

## Context

The studio creates every account itself (`enable_signup = false`) and lets anonymous visitors read nothing. Marketplace customers must sign up on their own, and visitors must see the directory and shop pages before logging in. Phone numbers are the standard identity in Saudi Arabia.

## Options considered

1. **Email codes, as in the studio.** Unfamiliar for Saudi consumers; weak for drivers and counter staff.
2. **Phone codes through Supabase's built-in SMS providers.** Simple, but the built-in providers are expensive in KSA and need a CST-registered sender ID anyway.
3. **Phone codes through Supabase's Send SMS Hook**, implemented in the `api` Worker, sending by WhatsApp authentication template first and a Saudi SMS aggregator as fallback.

## Decision

- **Option 3.** Sign-up is open in the marketplace projects only. Customers, vendor owners, staff and drivers all log in with a Saudi mobile number (`+9665…`) and a one-time code.
- **Abuse controls:** Turnstile on the code request, per-number and per-IP rate limits in the Worker, code expiry and attempt limits, and a hard daily send cap with an alert.
- **Public reads:** the anon role reads **only** curated views or `security definer` RPCs (directory, shop page, price list of live vendors, unclaimed listing basics). Base tables stay closed to anon. Every public view has pgTAP tests proving no private column (owner phone, documents, claim data, customer data) leaks.
- **Roles:** customer by default; vendor roles through a `vendor_members` table (`owner | manager | staff | driver`); platform admins through `platform_admins` with aal2 (ADR-0027). Authority checks read tables; JWT custom claims are only a hint.

## Consequences

- The `api` Worker gains the SMS hook route, signed with Supabase's hook secret; it needs WhatsApp and SMS provider credentials as Worker secrets.
- Account deletion (Apple, Google, PDPL) must exist before launch (M1-12).
- The marketplace has no email login; staff without a Saudi number cannot use it (acceptable for Jubail).
