// POST /v1/webhooks/resend: Resend's delivery events (P1-13). Only a verified hard bounce or spam
// complaint does anything: it is recorded against the outbox row that sent the email
// (record_email_bounce), and staff are alerted so they can fix an owner's address. Resend already
// stops sending to that address (its suppression list).
//
// Signatures follow Svix (docs/research/2026-10-11-P1-13-resend.md section 5): HMAC-SHA256 over
// `${svix-id}.${svix-timestamp}.${raw body}` with the base64 key after `whsec_`; the header holds
// space-separated `v1,<base64>` entries; the timestamp must be within 5 minutes. Deliveries are
// retried with the same svix-id, which the database uses to record each event once. Nothing from
// the body is logged.
import type { Rpc } from "@alahillah/data/server";
import { z } from "zod";
import type { StaffAlert } from "./email";
import { readText } from "./http";
import { errorName, type Logger } from "./log";

export const WEBHOOK_PATH = "/v1/webhooks/resend";
/** Svix's default tolerance; Resend's docs give none. */
export const WEBHOOK_TOLERANCE_S = 300;
/** A delivery event is a few hundred bytes; 64 KiB is generous. */
export const MAX_WEBHOOK_BYTES = 64 * 1024;

const SVIX_ID = /^[A-Za-z0-9_-]{1,100}$/;
const TIMESTAMP = /^[0-9]{1,12}$/;
const PROVIDER_ID = /^[A-Za-z0-9-]{1,100}$/;

export type VerifyResult = { ok: true } | { ok: false; reason: string };

function base64Bytes(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch (_notBase64) {
    return null;
  }
}

export async function verifySvix(options: {
  secret: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
  body: string;
  nowSeconds: number;
}): Promise<VerifyResult> {
  const { id, timestamp, signature } = options;
  if (id === null || !SVIX_ID.test(id)) return { ok: false, reason: "bad_id" };
  if (timestamp === null || !TIMESTAMP.test(timestamp))
    return { ok: false, reason: "bad_timestamp" };
  if (Math.abs(options.nowSeconds - Number(timestamp)) > WEBHOOK_TOLERANCE_S) {
    return { ok: false, reason: "stale_timestamp" };
  }
  if (signature === null || signature.length > 2048) return { ok: false, reason: "no_signature" };

  const keyBytes = base64Bytes(options.secret.replace(/^whsec_/, ""));
  if (keyBytes === null || keyBytes.length === 0) return { ok: false, reason: "bad_secret" };
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${options.body}`);
  // Any v1 entry may match (several during a secret rotation). subtle.verify compares in constant
  // time.
  for (const entry of signature.split(" ")) {
    const [version, value] = entry.split(",", 2);
    if (version !== "v1" || value === undefined) continue;
    const candidate = base64Bytes(value);
    if (candidate === null) continue;
    if (await crypto.subtle.verify("HMAC", key, candidate, signed)) return { ok: true };
  }
  return { ok: false, reason: "bad_signature" };
}

/** The fields we use; everything else in the event is ignored. */
const event = z.looseObject({
  type: z.string().max(100),
  data: z.looseObject({
    email_id: z.string().regex(PROVIDER_ID),
    bounce: z.looseObject({ type: z.string().max(40) }).optional(),
  }),
});

const recordedRow = z.object({
  recorded: z.boolean(),
  matched: z.boolean(),
  template: z.string().nullable(),
  company_slug: z.string().nullable(),
  is_test: z.boolean().nullable(),
});

export type WebhookDeps = {
  secret: string;
  rpc: Rpc;
  alerts: { send(alert: StaffAlert): Promise<void> };
  /** Outside production every email went to the test inbox, whatever its row says. */
  testInbox: boolean;
  nowSeconds: () => number;
  log: Logger;
};

const empty = (status: number) => new Response(null, { status });

export async function handleResendWebhook(request: Request, deps: WebhookDeps): Promise<Response> {
  const { log } = deps;
  const body = await readText(request, MAX_WEBHOOK_BYTES);
  const id = request.headers.get("svix-id");
  const verified = await verifySvix({
    secret: deps.secret,
    id,
    timestamp: request.headers.get("svix-timestamp"),
    signature: request.headers.get("svix-signature"),
    body,
    nowSeconds: deps.nowSeconds(),
  });
  if (!verified.ok || id === null) {
    log("webhook_refused", { reason: verified.ok ? "bad_id" : verified.reason }, "warn");
    return empty(401);
  }

  let parsed: z.infer<typeof event>;
  try {
    const result = event.safeParse(JSON.parse(body) as unknown);
    if (!result.success) {
      log("webhook_unreadable", { id }, "warn");
      // Signed by Resend but not an email event we read: acknowledged, never retried.
      return empty(200);
    }
    parsed = result.data;
  } catch (_notJson) {
    log("webhook_unreadable", { id }, "warn");
    return empty(400);
  }

  // Only a permanent bounce marks an address bad; transient ones are Resend's to retry.
  const kind =
    parsed.type === "email.complained"
      ? "complaint"
      : parsed.type === "email.bounced" && parsed.data.bounce?.type === "Permanent"
        ? "bounce"
        : null;
  if (kind === null) return empty(200);

  let row: z.infer<typeof recordedRow>;
  try {
    const rows = await deps.rpc.rpc("record_email_bounce", {
      p_event_id: id,
      p_provider_message_id: parsed.data.email_id,
      p_kind: kind,
      ...(parsed.data.bounce?.type && /^[A-Za-z]{1,40}$/.test(parsed.data.bounce.type)
        ? { p_bounce_type: parsed.data.bounce.type }
        : {}),
    });
    const first = recordedRow.safeParse(Array.isArray(rows) ? rows[0] : undefined);
    if (!first.success) throw new Error("record_email_bounce: unexpected answer");
    row = first.data;
  } catch (error) {
    // 503: Resend delivers it again later.
    log("webhook_store_failed", { id, error: errorName(error) }, "error");
    return empty(503);
  }

  if (!row.recorded) {
    log("webhook_duplicate", { id });
    return empty(200);
  }
  if (!row.matched) {
    // A staff alert, or mail sent by the other environment (one webhook per Resend team).
    log("email_bounce_unmatched", { id, kind }, "warn");
    return empty(200);
  }
  const fields = {
    id,
    kind,
    template: row.template,
    company: row.company_slug,
    test: row.is_test,
  };
  log("alert_email_bounced", fields, "error");
  try {
    await deps.alerts.send({
      key: `alert-bounce-${id}`,
      subject: `Email ${kind === "bounce" ? "bounced" : "marked as spam"}: ${row.template ?? "unknown"} for ${row.company_slug ?? "unknown"}`,
      lines: [
        kind === "bounce"
          ? "An address refused our email for good (hard bounce). Resend will not send to it again."
          : "A recipient marked our email as spam. Resend will not send to them again.",
        "",
        `Business: ${row.company_slug ?? "unknown"}`,
        `Notification: ${row.template ?? "unknown"}${row.is_test ? " (test)" : ""}`,
        `Event: ${id}`,
        "",
        row.is_test === true || deps.testInbox
          ? "It went to the test inbox (TEST_INBOX): check that mailbox, not the owner's."
          : row.template === "request_received_owner"
            ? "The owner's login address is wrong or full: ask the owner for a working address and update their login."
            : "The visitor's address was wrong; nothing to fix on our side.",
        "What to do: docs/runbooks/workers.md, section 10 (Email notifications).",
      ],
    });
  } catch (error) {
    log("staff_alert_failed", { id, error: errorName(error) }, "error");
  }
  return empty(200);
}
