# P3-03 · WhatsApp Business Cloud API notifications (paid add-on)

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 3                                                   |
| Depends on      | P1-13                                               |
| Suggested model | Opus                                                |
| Size            | M                                                   |
| Plan references | §21                                                 |
| Reviewers       | security-reviewer, rtl-i18n-reviewer, code-reviewer |

## Goal

For customers who pay for it, automated WhatsApp messages: the owner gets new-request alerts, and visitors get "request received" confirmations. Messages use approved templates in English and Arabic.

## Research first

- [ ] Meta WhatsApp Business Platform (Cloud API) as of implementation time:
  - onboarding;
  - business verification;
  - phone number requirements (and "coexistence" with the WhatsApp Business app);
  - template categories (utility vs marketing) and approval;
  - **per-message pricing for the UAE** from Meta's official rate card (secondary sources disagreed in 2026);
  - the 24-hour customer service window;
  - opt-in requirements.
- [ ] Direct Cloud API vs a BSP: cost, effort, support. Decide and write an ADR.
- [ ] Webhook signature verification and delivery status handling.

## Requirements

### Must

- A `whatsapp` notification channel in the outbox with per-company enablement and credentials (secrets per company stored safely; research the approach). Utility templates in EN and AR.
- A recorded visitor opt-in (a checkbox on forms when enabled).
- Delivery status webhooks (signature verified) update the outbox rows.
- A cost estimate per customer per month in the docs, for pricing the add-on.

### Must not

- No marketing messages without explicit opt-in. No storing message content beyond what's needed.

## Acceptance criteria

1. A test customer receives owner alerts and visitor confirmations in both languages (documented manual test).
2. Webhook signature verification tests pass. Opt-out and opt-in are respected (tests).
3. An ADR plus a pricing note exist. security-reviewer: "Safe to merge".
