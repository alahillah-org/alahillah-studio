// From an outbox row to an email, and the staff alerts (P1-13; plan §21).
//
// The recipient is decided HERE, not when the row was queued: a test or demo row (and, outside
// production, every row) goes to the agency test inbox, whatever the row holds, so no module and no
// stray address can mail a real person in test mode. Reply-To is the visitor on the owner's alert
// and the business on the visitor's confirmation. One sender address for everything: the agency's
// sending domain, never a customer's.
import { requestReference } from "@alahillah/data";
import { escapeHtml, renderEmail, type RenderedEmail } from "@alahillah/notifications";
import type { Fetch } from "@alahillah/data/server";
import { isEmailAddress, type EmailConfig } from "./config";
import type { NotificationSender, OutboxItem, SendOutcome, StaffAlerts } from "./outbox";
import { sendEmail, type OutgoingEmail, type ResendResult } from "./resend";

/** Who receives a row's email. Test rows and every row outside production: the test inbox. */
export function recipientFor(
  item: Pick<OutboxItem, "isTest" | "recipient">,
  config: Pick<EmailConfig, "testInbox" | "forceTestInbox">,
): string | null {
  if (item.isTest || config.forceTestInbox) return config.testInbox;
  return item.recipient;
}

/**
 * Who a reply reaches: the visitor (owner's alert) or the business (visitor's confirmation). None
 * for an email that goes to the test inbox, so a reply from there can't reach a real visitor, and
 * none for an address that isn't a plain one.
 */
export function replyToFor(
  item: OutboxItem,
  config: Pick<EmailConfig, "forceTestInbox">,
): string | null {
  if (item.isTest || config.forceTestInbox) return null;
  const address =
    item.template === "request_received_owner" ? item.request.email : item.businessEmail;
  return address !== null && isEmailAddress(address) ? address : null;
}

export function renderItem(
  item: OutboxItem,
  config: Pick<EmailConfig, "portalUrl" | "forceTestInbox">,
): RenderedEmail {
  const portalUrl = config.portalUrl;
  return renderEmail(item.template, item.locale, {
    reference: requestReference({
      type: item.request.type,
      number: item.request.number,
      isTest: item.isTest,
    }),
    type: item.request.type,
    receivedAt: item.request.createdAt,
    websiteLocale: item.request.locale,
    businessName: item.companyName,
    customer: {
      name: item.request.customerName,
      phone: item.request.phone,
      email: item.request.email,
    },
    message: item.request.message,
    serviceName: item.request.serviceName,
    portalUrl:
      item.template === "request_received_owner" && portalUrl !== null
        ? `${portalUrl}/requests/${item.request.id}`
        : null,
    canReply: replyToFor(item, config) !== null,
    isTest: item.isTest,
  });
}

/** The first moment of the next UTC day, plus 5 minutes (Resend's daily quota resets at 00:00 UTC). */
export function nextUtcDay(now: number): Date {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 5));
}

/** How long to wait when our own key or domain is refused: the next cron tick tries again. */
const CONFIG_RETRY_MS = 5 * 60_000;
/** The monthly quota can't be read from the answer: try again in 6 hours. */
const MONTHLY_QUOTA_RETRY_MS = 6 * 3_600_000;

export function outcomeOf(result: ResendResult, now: number): SendOutcome {
  switch (result.kind) {
    case "sent":
      return { kind: "sent", providerId: result.id };
    case "retry":
      return {
        kind: "retry",
        error: result.error,
        notBefore: result.retryAfterMs === null ? null : new Date(now + result.retryAfterMs),
      };
    case "permanent":
      return { kind: "permanent", error: result.error };
    case "config":
      return { kind: "blocked", error: result.error, retryAt: new Date(now + CONFIG_RETRY_MS) };
    case "quota":
      return {
        kind: "blocked",
        error: result.error,
        retryAt:
          result.scope === "daily" ? nextUtcDay(now) : new Date(now + MONTHLY_QUOTA_RETRY_MS),
      };
  }
}

export function createEmailSender(
  config: EmailConfig,
  fetchFn: Fetch,
  now: () => number,
): NotificationSender {
  return {
    async send(item) {
      const to = recipientFor(item, config);
      // The database refuses a real row without an address; this is the last line.
      if (to === null) return { kind: "permanent", error: "no_recipient" };
      // The forms' pattern is looser than an address Resend should see (`a@x.com?x`, `"a"@x`).
      if (!isEmailAddress(to)) return { kind: "permanent", error: "invalid_recipient" };
      const email = renderItem(item, config);
      const outgoing: OutgoingEmail = {
        from: config.from,
        to,
        replyTo: replyToFor(item, config),
        ...email,
        idempotencyKey: item.id,
        tags: [
          { name: "outbox_id", value: item.id },
          { name: "template", value: item.template },
        ],
      };
      return outcomeOf(await sendEmail(fetchFn, config.apiKey, outgoing), now());
    },
  };
}

// Staff alerts -------------------------------------------------------------------------------------
// In English (the studio and staff tools are English, plan §22), to the agency's alert inbox. Ids,
// codes and the business name only: never the visitor's details. The idempotency key makes a
// repeated alert for the same event a no-op. A failure is the caller's to log.

export type StaffAlert = { key: string; subject: string; lines: string[] };

export function createStaffAlerts(
  config: EmailConfig,
  fetchFn: Fetch,
): StaffAlerts & { send(alert: StaffAlert): Promise<void> } {
  const send = async (alert: StaffAlert) => {
    const text = `${alert.lines.join("\n")}\n`;
    const result = await sendEmail(fetchFn, config.apiKey, {
      from: config.from,
      to: config.staffAlertEmail,
      replyTo: null,
      subject: `[Al Ahillah alert] ${alert.subject}`,
      html: `<!DOCTYPE html><html lang="en" dir="ltr"><body><pre style="font-family:monospace;white-space:pre-wrap;">${escapeHtml(text)}</pre></body></html>`,
      text,
      idempotencyKey: alert.key,
      tags: [{ name: "template", value: "staff_alert" }],
    });
    if (result.kind !== "sent") throw new Error(`staff alert not sent: ${result.error}`);
  };
  return {
    send,
    async notificationDead(item, error) {
      const reference = requestReference({
        type: item.request.type,
        number: item.request.number,
        isTest: item.isTest,
      });
      await send({
        key: `alert-dead-${item.id}`,
        subject: `Notification not delivered: ${item.template} for ${reference}`,
        lines: [
          "A notification was given up after its last attempt.",
          "",
          `Business: ${item.companyName?.en ?? item.companyName?.ar ?? "unknown"}`,
          `Request: ${reference} (${item.request.id})`,
          `Notification: ${item.id} (${item.template}, attempt ${item.attempts + 1})`,
          `Test: ${item.isTest ? "yes" : "no"}`,
          `Error: ${error}`,
          "",
          "What to do: docs/runbooks/workers.md, section 10 (Email notifications).",
        ],
      });
    },
  };
}
