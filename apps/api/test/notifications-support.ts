// Fakes for the notification tests: outbox rows, an outbox store that records what the dispatcher
// writes, a fake Resend and a log sink. No network.
import type { EmailConfig } from "../src/config";
import { createLogger } from "../src/log";
import type { Failure, OutboxItem, OutboxStore } from "../src/outbox";

/** 2026-10-05 12:00 in Dubai. */
export const NOW = Date.UTC(2026, 9, 5, 8, 0, 0);

export const OWNER = "owner@example.test";
export const VISITOR = "visitor@example.test";
export const BUSINESS = "info@business.example.test";
export const TEST_INBOX = "test-inbox@alahillah.example";
export const STAFF = "alerts@alahillah.example";

// A key in the real format, assembled at run time (the secrets scanner flags literal ones).
export const RESEND_KEY = ["re", "TESTKEY", "abc123def456"].join("_");

export const EMAIL_CONFIG: EmailConfig = {
  apiKey: RESEND_KEY,
  from: "Al Ahillah <notifications@mail.alahillah.example>",
  testInbox: TEST_INBOX,
  staffAlertEmail: STAFF,
  portalUrl: "https://portal.alahillah.example",
  forceTestInbox: false,
  webhookSecret: null,
};

export function item(id: string, overrides: Partial<OutboxItem> = {}): OutboxItem {
  return {
    id,
    template: "request_received_owner",
    locale: "ar",
    recipient: OWNER,
    isTest: false,
    attempts: 0,
    exhausted: false,
    queuedAt: new Date(NOW - 60_000),
    request: {
      id: "00000000-0000-4000-f000-000000000001",
      type: "quote",
      number: 7,
      locale: "en",
      createdAt: new Date(NOW),
      customerName: "Layla Haddad",
      phone: "+971 50 123 4567",
      email: VISITOR,
      message: "Do you open on Fridays?",
      serviceName: { en: "Haircut", ar: "قص الشعر" },
    },
    companyName: { en: "Company A", ar: "شركة أ" },
    businessEmail: BUSINESS,
    ...overrides,
  };
}

export function fakeStore(items: OutboxItem[], options: { failWrites?: boolean } = {}) {
  const sent: { id: string; providerId: string }[] = [];
  const failed: ({ id: string } & Failure)[] = [];
  const claims: { limit: number; maxAttempts: number }[] = [];
  const store: OutboxStore = {
    async claimDue(limit, maxAttempts) {
      claims.push({ limit, maxAttempts });
      return items.slice(0, limit);
    },
    async markSent(id, providerId) {
      if (options.failWrites) throw new TypeError("database down");
      sent.push({ id, providerId });
    },
    async markFailed(id, failure) {
      if (options.failWrites) throw new TypeError("database down");
      failed.push({ id, ...failure });
    },
  };
  return { store, sent, failed, claims };
}

export type ResendCall = {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
};

/** Resend: answers by the request's idempotency key; `ok` by default. */
export function fakeResend(answers: Record<string, () => Response> = {}) {
  const calls: ResendCall[] = [];
  const ids = { next: () => crypto.randomUUID() };
  const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    calls.push({ url, headers, body });
    const key = headers["idempotency-key"] ?? "";
    const answer = answers[key];
    if (answer) return answer();
    // Resend's ids are unique (the outbox has a unique index on them).
    return Response.json({ id: ids.next() });
  };
  return { calls, fetch };
}

export function fakeLog() {
  const lines: string[] = [];
  return { lines, log: createLogger((line) => lines.push(line)) };
}
