# @alahillah/notifications

The request emails (plan §21; P1-13; [ADR-0017](../../docs/adr/0017-email-templates-as-typescript-functions.md)), in English and Arabic, as HTML and plain text:

- `request_received_owner`: "You have a new enquiry/quote request", to the business owner, in the company's language, with a link to the request in My Business.
- `request_received_visitor`: "We received your request", to the visitor, in the language of the page they used (only for sites with `notifications.visitorConfirmation`).

`renderEmail(template, locale, data)` is a pure function: the api Worker's outbox dispatcher (`apps/api/src/outbox.ts`, `email.ts`) sends what it returns, and the studio previews the same output at `/dev/emails`. It renders the same bytes every time, which Resend's idempotency key requires on a retry.

Rules the templates keep (research note [React Email and RTL](../../docs/research/2026-10-11-P1-13-react-email.md), section 4):

- `lang` and `dir` on `<html>`, `<body>` and every table and cell; direction and alignment repeated in inline CSS with physical `left`/`right` (Outlook ignores `start`/`end`).
- Left-to-right values (reference, phone, email, URLs) in `<span dir="ltr"><bdi dir="ltr">…</bdi></span>`: the span works in Gmail and Outlook, the `<bdi>` in Apple Mail and Thunderbird. Plain text and subjects use U+2066…U+2069 in Arabic.
- What a visitor typed is escaped, and its bidirectional control characters are removed.
- System fonts only. Every string lives in `src/messages.ts` in both languages; a missing Arabic business name hides the name, never shows the English one.

Changing an email: edit `src/messages.ts` or `src/render.ts`, run `pnpm --filter @alahillah/notifications exec vitest run -u`, and review the diff of `src/__snapshots__/*.html` and `*.txt` (and the page at `/dev/emails`).
