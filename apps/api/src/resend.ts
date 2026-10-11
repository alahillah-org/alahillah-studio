// Sends one email through Resend's HTTP API with plain fetch (no SDK: it hides the status and
// retry-after we need; docs/research/2026-10-11-P1-13-resend.md sections 1 to 3). The answer is
// sorted for the outbox: sent, worth retrying, never going to work, or blocked by something that
// isn't the email's fault (our key or domain, the sending quota).
//
// Nothing here logs or returns an address or Resend's error message (it can quote one): only the
// HTTP status and Resend's error name.

import type { Fetch } from "@alahillah/data/server";

export const RESEND_EMAILS_URL = "https://api.resend.com/emails";
/** One send, at most (a timeout is retried with the same key: never a duplicate). */
export const SEND_TIMEOUT_MS = 10_000;

export type OutgoingEmail = {
  from: string;
  to: string;
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
  /** Resend keeps a key 24 hours: the same key and body never send twice. */
  idempotencyKey: string;
  /** ASCII letters, digits, _ and - only (Resend's rule); never an address. */
  tags: { name: string; value: string }[];
};

export type ResendResult =
  | { kind: "sent"; id: string }
  | { kind: "retry"; error: string; retryAfterMs: number | null }
  | { kind: "permanent"; error: string }
  /** Our key, domain or permission (401, 403): every email fails until a person fixes it. */
  | { kind: "config"; error: string }
  /** The daily or monthly sending quota: nothing goes out until it resets. */
  | { kind: "quota"; error: string; scope: "daily" | "monthly" };

const PROVIDER_ID = /^[A-Za-z0-9-]{1,100}$/;
const TAG_TEXT = /^[A-Za-z0-9_-]{1,256}$/;

/** `resend_422_validation_error`: safe to store and log. */
function errorCode(status: number, name: string | null): string {
  const clean = (name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 60);
  return clean === "" ? `resend_${status}` : `resend_${status}_${clean}`;
}

async function errorName(res: Response): Promise<string | null> {
  try {
    const body = (await res.json()) as { name?: unknown };
    return typeof body.name === "string" ? body.name : null;
  } catch (_notJson) {
    return null;
  }
}

/** Retry-After in seconds (Resend sends seconds), capped at an hour. */
function retryAfterMs(res: Response): number | null {
  const value = res.headers.get("retry-after");
  if (value === null || !/^\d{1,6}$/.test(value)) return null;
  return Math.min(Number(value), 3600) * 1000;
}

export async function sendEmail(
  fetchFn: Fetch,
  apiKey: string,
  email: OutgoingEmail,
): Promise<ResendResult> {
  if (email.idempotencyKey.length < 1 || email.idempotencyKey.length > 256) {
    return { kind: "permanent", error: "invalid_idempotency_key" };
  }
  if (!email.tags.every((tag) => TAG_TEXT.test(tag.name) && TAG_TEXT.test(tag.value))) {
    return { kind: "permanent", error: "invalid_tag" };
  }

  let res: Response;
  try {
    res = await fetchFn(RESEND_EMAILS_URL, {
      method: "POST",
      // A hung call must not hold the batch past its lease (the timeout is a retry).
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
        "User-Agent": "alahillah-api",
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        ...(email.replyTo === null ? {} : { reply_to: email.replyTo }),
        subject: email.subject,
        html: email.html,
        text: email.text,
        tags: email.tags,
      }),
    });
  } catch (_network) {
    // The message of a network error can hold the URL; nothing else is useful.
    return { kind: "retry", error: "resend_network", retryAfterMs: null };
  }

  if (res.status === 200 || res.status === 201) {
    try {
      const body = (await res.json()) as { id?: unknown };
      if (typeof body.id === "string" && PROVIDER_ID.test(body.id)) {
        return { kind: "sent", id: body.id };
      }
    } catch (_notJson) {
      // Falls through: accepted, but without an id we can't match bounces. Retrying with the same
      // key returns the original answer, so this never sends twice.
    }
    return { kind: "retry", error: `resend_${res.status}_no_id`, retryAfterMs: null };
  }

  const name = await errorName(res);
  const error = errorCode(res.status, name);
  switch (res.status) {
    case 429:
      if (name === "daily_quota_exceeded") return { kind: "quota", error, scope: "daily" };
      if (name === "monthly_quota_exceeded") return { kind: "quota", error, scope: "monthly" };
      return { kind: "retry", error, retryAfterMs: retryAfterMs(res) };
    case 409:
      // The same key with a different body is refused for good; a key still in flight is not.
      return name === "concurrent_idempotent_requests"
        ? { kind: "retry", error, retryAfterMs: null }
        : { kind: "permanent", error };
    case 401:
    case 403:
      return { kind: "config", error };
    case 400:
    case 404:
    case 405:
    case 413:
    case 422:
      return { kind: "permanent", error };
    default:
      return { kind: "retry", error, retryAfterMs: retryAfterMs(res) };
  }
}
