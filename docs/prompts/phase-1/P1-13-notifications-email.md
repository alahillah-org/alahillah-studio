# P1-13 · Notifications: email and outbox

| Field           | Value                                               |
| --------------- | --------------------------------------------------- |
| Phase           | 1                                                   |
| Depends on      | P1-05                                               |
| Suggested model | Sonnet                                              |
| Size            | M                                                   |
| Plan references | §21, §20.5, §23                                     |
| ADRs            | ADR-0002                                            |
| Reviewers       | rtl-i18n-reviewer, security-reviewer, code-reviewer |

## Goal

When a visitor submits an enquiry or quote request, the business owner gets a clear bilingual email within a minute. The visitor optionally gets a confirmation. Demo and test submissions never email real people.

## Inherited from Phase 0 (P0-06, 2026-10-04)

From the [Phase 0 findings](../../research/2026-10-04-P0-06-phase-0-findings.md) (section 5) and the spike notes it cites:

- **Prerequisite:** custom SMTP (Resend) on both Supabase projects. Without it hosted Supabase sends only its default sign-in link and the email templates cannot be edited (P0-05).

## Research first

- [ ] Resend (add to the catalog): send API from Workers (fetch-based SDK compatibility), idempotency keys, domain setup (SPF, DKIM, DMARC), rate limits, the free tier cap (100/day) and when to move to Pro, webhooks for bounces.
- [ ] React Email (add to the catalog): rendering to HTML in Workers vs at build time. RTL emails: `dir="rtl"` on the container, Arabic font fallbacks in email clients (web fonts are unreliable, so use system fallbacks), Outlook quirks.
- [ ] Deliverability basics for UAE clients (Outlook/Office 365 is common): plain-text alternative, `List-Unsubscribe` for marketing (not transactional).

## Requirements

### Must

- `packages/notifications`:
  - email templates (React Email) for "New enquiry/quote" (to the owner) and "We received your request" (to the visitor, optional per site);
  - EN and AR versions (owner language preference, visitor's submission locale);
  - a plain-text alternative;
  - `<bdi>` for phone numbers and emails;
  - the request number and a link to the portal request.
- **Outbox dispatcher** (runs in the api Worker):
  - picks `notification_outbox` rows (`pending`, with backoff);
  - sends via Resend with an idempotency key (outbox ID);
  - marks `sent` or `failed` with attempts;
  - retries up to N times, then marks `dead` and alerts staff.
  - Triggered right after `submit_request` (`waitUntil`) and by cron every 5 minutes.
- **Demo/test mode:** rows with `is_test` get their recipients rewritten to the agency test inbox inside the dispatcher (**not** at insert time), so no module can bypass it.
- Sender: one agency domain. `Reply-To` is the business (to the visitor) or the visitor (to the owner).
- Bounce webhook endpoint (verified signature) marks bad owner addresses and flags them for staff.

### Must not

- No personal data in logs. No sending from customer domains in Phase 1.

## Deliverables

- `packages/notifications/**`, dispatcher in `apps/api`, email preview route (studio `/dev/emails`), tests, runbook section.

## Acceptance criteria

1. Submitting an enquiry on a live test site delivers the owner email (EN or AR per preference) within 60 s. Evidence: a screenshot in the research note.
2. Test and demo submissions go only to the test inbox (unit test on the dispatcher, plus E2E with a mocked Resend).
3. Retries with backoff, then `dead` after N attempts. Idempotency prevents duplicates on retry (test).
4. The Arabic email renders RTL correctly in the preview. Snapshot tests of the HTML include `dir="rtl"` and `<bdi>`.
5. Bounce webhook signature verification is tested. security and rtl reviewers: "Safe" / "Ready".

## Tests to write

- Unit: template rendering (both languages), dispatcher state machine, recipient rewriting, signature verification.

## Out of scope

- Web Push (P2-05), WhatsApp API (P3-03).
