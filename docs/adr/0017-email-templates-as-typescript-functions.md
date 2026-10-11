# ADR-0017: Email templates as plain TypeScript functions, sent from the outbox

- **Status:** Accepted
- **Date:** 2026-10-12
- **Deciders:** Muhammad Basith (P1-13 session, 2026-10-11: templates, the visitor switch, the webhook and alerts)
- **Evidence:** [P1-13 React Email research](../research/2026-10-11-P1-13-react-email.md), [P1-13 Resend research](../research/2026-10-11-P1-13-resend.md), [P0-00 Supabase/Resend](../research/2026-09-29-p0-00-supabase-resend-deepl.md)

## Context

Plan §21 said "Resend, React Email EN/AR". P1-13 sends the request emails from the api Worker's outbox. The Worker runs on Workers Free in the development account (10 ms of CPU per invocation) and sends up to 15 emails per cron run. Research measured React Email's `render()` in local workerd at about 2 ms per email warm, and 30 to 40 ms for the first render after start. It adds about 200 KB gzipped (a third of it `prettier`, imported even when unused). Plain string templates took about 0.2 ms per email.

Research also found that Gmail, Outlook and Yahoo ignore `<bdi>`, which the prompt asked for around phone numbers and emails.

Resend Free allows one webhook endpoint per team.

## Options considered

1. **Templates.**
   - React Email rendered in the Worker. It needs Workers Paid in both accounts and costs about 10 times the CPU. **Rejected.**
   - React Email rendered at build time into templates with placeholders. It keeps the React authoring, but adds a generate step, a token scheme and a drift test. **Rejected** as more moving parts for two templates.
   - Pure TypeScript functions `(template, locale, data) → { subject, html, text }` in `@alahillah/notifications`. The Worker sends their output and the studio's `/dev/emails` previews the same output. **Chosen.**
2. **Direction isolation.** `<bdi>` alone; `<span dir="ltr">` alone; or `<span dir="ltr"><bdi dir="ltr">…</bdi></span>` in HTML, with U+2066…U+2069 in plain text and subjects. **The third is chosen:** the span works in Gmail and Outlook, and the `<bdi>` in Apple Mail and Thunderbird.
3. **Visitor confirmation switch.** Always on; deferred; or `site.json` `notifications.visitorConfirmation` mirrored by publish, with `profile.email` as Reply-To. **The last is chosen.** Publish refuses the switch without a business address.
4. **Bounce webhook.** Dev now and prod at the launch gate; a second Resend team; or Resend Pro. **Dev now, prod at the gate** (production isn't deployed before then).
5. **Staff alerts.** An error log line, plus an email to `STAFF_ALERT_EMAIL` through Resend. The email is skipped when the failure is our own key, domain or quota.

## Decision

- `@alahillah/notifications` holds the two emails as pure functions with no dependency besides `@alahillah/i18n`. The HTML follows the RTL checklist in the research note (section 4). File snapshots in the package are the reference.
- The outbox dispatcher in `apps/api` sends with plain `fetch` (no Resend SDK). The idempotency key is the outbox row id.
- The recipient is decided in the dispatcher: test and demo rows, and every row outside production, go to `TEST_INBOX`.
- Plan §21 now says "plain TypeScript templates (ADR-0017)" instead of React Email.

## Consequences

- Emails are cheap to render on Workers Free and testable in plain Node, and the preview is byte-for-byte what is sent.
- Designers can't use React Email's components or its preview server. Changing an email means editing `render.ts` and its snapshots.
- Arabic rendering in real clients (Outlook desktop, Gmail apps, iOS Mail) is still to be checked on devices. Outlook's handling of `dir` on tables and the Unicode isolates is unverified (research note section 4).
- At the launch gate, the Resend webhook moves to the production Worker (runbook `workers.md` section 10).
- Revisit if the emails grow beyond a few templates, or if the Worker moves to Workers Paid.
