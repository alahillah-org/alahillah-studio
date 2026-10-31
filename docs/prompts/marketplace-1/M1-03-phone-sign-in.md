# M1-03 · Phone sign-in for customers and partners (Send SMS Hook)

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-01, M1-02                                        |
| Suggested model | Opus                                                |
| Size            | L (4–5 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §8, §11               |
| ADRs            | ADR-0024, ADR-0021                                  |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Anyone with a Saudi mobile number can sign up and log in to `apps/market` and `apps/partners` with a one-time code, sent by WhatsApp first and SMS as fallback.

## Context

ADR-0024 opens sign-up in the marketplace project only, through Supabase's Send SMS Hook implemented in the `apps/api` Worker. Authority comes from tables, not JWT claims.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-03-phone-sign-in.md`.

- [ ] The current Supabase Send SMS Hook contract: payload, signature verification (standard webhooks), timeouts and errors. Also the phone OTP settings (expiry, length, rate limits) in `config.toml`.
- [ ] WhatsApp Cloud API authentication templates for Saudi Arabia: template category, copy-code button, pricing after 1 Oct 2026, and approval steps.
- [ ] Saudi SMS aggregators (Unifonic, Taqnyat, Msegat or others): API, price per SMS, sender ID registration time with CST, and contract terms. Recommend one; this is a paid service, so get approval first.
- [ ] Turnstile and rate-limit options in the Worker for the code request.

## Requirements

### Must

- Add a hook route in `apps/api` that verifies the hook signature, sends via WhatsApp and falls back to SMS on failure or after a timeout, and logs delivery without the code.
- Rate limits: per phone (for example 3 codes per 15 min, 10 per day), per IP, a global daily cap with an alert; Turnstile before requesting a code.
- Login screens in both apps (EN/AR, RTL), using the M1-02 phone helpers: number → code → done, with resend after a countdown.
- Create a `customer_profiles` row on first login (name optional, preferred language), with RLS so users see only their own profile.
- Write a sign-out and an "account" page placeholder; account deletion itself comes in M1-12.
- Store provider credentials as Worker secrets only.

### Must not

- Log or store codes or full phone numbers in Worker logs (mask them).
- Enable email or social login.

## Deliverables

- `apps/api` hook route and tests; `supabase-market` auth config and migration for `customer_profiles`
- Login flows in `apps/market` and `apps/partners`; research note

## Acceptance criteria

1. With test providers stubbed, a new number signs up and an existing number logs in, in both apps, in EN and AR.
2. A request with an invalid hook signature gets a 401, and no message is sent.
3. When WhatsApp fails, SMS is sent, and the fallback is visible in logs with masked numbers.
4. Rate limits return clear EN/AR errors. The global cap stops sending and alerts.
5. pgTAP: a user can read and update only their own `customer_profiles` row; anon gets nothing.

## Tests to write

- Unit: signature verification, fallback logic, rate limiting, masking.
- Database (pgTAP): `customer_profiles` RLS.
- E2E (EN + AR, 360 + 1280): sign up, log in and sign out with a stubbed provider.

## Out of scope

- Vendor roles and claims (M1-04, M1-05); admin aal2 (M1-05).

## Stop and ask if

- A paid provider must be contracted (needs approval and a CR).
- The hook can't meet Supabase's timeout with the WhatsApp-then-SMS fallback.

## Handoff

- Update `docs/prompts/README.md`; research note; record the chosen provider in the plan §8
