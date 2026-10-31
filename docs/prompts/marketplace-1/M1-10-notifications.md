# M1-10 · Order notifications by WhatsApp and SMS

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | Marketplace 1                                       |
| Depends on      | M1-03, M1-09                                        |
| Suggested model | Sonnet                                              |
| Size            | M (2–3 days)                                        |
| Plan references | docs/plan/marketplace-plan.md §9                    |
| ADRs            | ADR-0024, ADR-0017                                  |
| Reviewers       | code-reviewer, security-reviewer, rtl-i18n-reviewer |

## Goal

Customers and laundries are told about every important order step in their language, by WhatsApp with SMS fallback, without anyone opening the app.

## Context

The marketplace outbox follows the studio's `notification_outbox` pattern (leases, retries, dead letters; P1-13, ADR-0017). Providers come from M1-03. Earlier prompts already queue messages; this prompt delivers them.

## Research first (before any code)

Record answers in `docs/research/YYYY-MM-DD-M1-10-notifications.md`.

- [ ] WhatsApp Cloud API utility templates: approval, variables, language codes `ar` and `en`, per-message pricing for Saudi Arabia after 1 Oct 2026, quality rating and opt-out.
- [ ] Consent and opt-out rules for transactional WhatsApp and SMS in Saudi Arabia (CST, PDPL).
- [ ] Reusing `@alahillah/notifications` for a new channel without changing studio email behaviour.

## Requirements

### Must

- Add the `whatsapp` and `sms` channels to the marketplace outbox worker in `apps/api`, with retries, dead letters and a cost counter per day.
- **Templates (EN and AR)** for:
  - **Customer:** order placed, accepted, rejected, picked up, recount approval needed (with a link), ready, out for delivery, delivered/collected, cancelled.
  - **Vendor:** new order, order waiting too long, customer approved or rejected the recount, dispute opened.
  - **Join list:** "{shop} is now on Khidmah".
  - **Claims:** claim approved or rejected.
- The recipient's preferred language picks the template. Links open the right page in `apps/market` or `apps/partners`.
- Customers can mute non-essential messages. Essential ones (recount approval, cancellation) always send.

### Must not

- Put personal data beyond first name, order number and shop name in templates.
- Send marketing messages (no consent flow yet).

## Deliverables

- Outbox channels and sender in `apps/api`; template definitions and tests; template submission list for Meta; research note

## Acceptance criteria

1. With stubbed providers, each event in M1-08 and M1-09 produces exactly one message per recipient in the right language.
2. A WhatsApp failure falls back to SMS. Three failures dead-letter the message with an admin-visible reason.
3. Daily cost counters are visible in `/admin`.
4. Muting stops non-essential messages only.

## Tests to write

- Unit: template rendering EN/AR, fallback and retry logic, language selection.
- Database (pgTAP): outbox RLS and lease behaviour for the new channels.

## Out of scope

- Push notifications (M2 Web Push; M3 native), marketing campaigns.

## Stop and ask if

- Meta rejects the template categories, or costs exceed the plan's estimate by more than 2×.

## Handoff

- Update `docs/prompts/README.md`; research note; update plan §9 with real costs
