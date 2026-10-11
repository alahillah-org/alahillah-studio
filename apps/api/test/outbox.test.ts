// The outbox dispatcher's state machine (acceptance criterion 3): send what is due, back off on a
// passing failure, give up after the last delay or a permanent failure (and alert staff), give the
// attempt back when the failure is ours (key, domain, quota), never stop the batch for one email,
// and never log an address.
import { describe, expect, it } from "vitest";
import {
  MAX_ATTEMPTS,
  nextAttemptAt,
  parseClaimedRow,
  RETRY_DELAYS_MS,
  runOutbox,
  type OutboxItem,
  type SendOutcome,
} from "../src/outbox";
import { fakeLog, fakeStore, item, NOW, OWNER, VISITOR } from "./notifications-support";

function sender(results: Record<string, SendOutcome | Error>) {
  const seen: string[] = [];
  return {
    seen,
    sender: {
      async send(next: OutboxItem): Promise<SendOutcome> {
        seen.push(next.id);
        const result = results[next.id];
        if (result instanceof Error) throw result;
        return result ?? { kind: "sent", providerId: `id-${next.id}` };
      },
    },
  };
}

function alerts() {
  const dead: { id: string; error: string }[] = [];
  return {
    dead,
    alerts: {
      async notificationDead(next: OutboxItem, error: string) {
        dead.push({ id: next.id, error });
      },
    },
  };
}

describe("nextAttemptAt", () => {
  it("backs off 1, 5, 15, 60 and 240 minutes, then gives up", () => {
    expect(RETRY_DELAYS_MS.map((_, i) => (nextAttemptAt(i, NOW)?.getTime() ?? 0) - NOW)).toEqual([
      60_000, 300_000, 900_000, 3_600_000, 14_400_000,
    ]);
    expect(nextAttemptAt(RETRY_DELAYS_MS.length, NOW)).toBeNull();
    expect(MAX_ATTEMPTS).toBe(6);
  });

  it("finishes every retry well inside Resend's 24-hour idempotency window", () => {
    const total = RETRY_DELAYS_MS.reduce((sum, delay) => sum + delay, 0);
    expect(total).toBeLessThan((24 * 3_600_000) / 2);
  });
});

describe("runOutbox", () => {
  it("sends due rows, schedules retries and gives up when it must", async () => {
    const { store, sent, failed, claims } = fakeStore([
      item("a"),
      item("b", { attempts: 1 }),
      item("c"),
      item("d", { attempts: RETRY_DELAYS_MS.length }),
      item("e"),
      item("f"),
    ]);
    const { sender: s } = sender({
      b: { kind: "retry", error: "resend_500", notBefore: null },
      c: { kind: "permanent", error: "resend_422_validation_error" },
      d: { kind: "retry", error: "resend_500", notBefore: null },
      e: new TypeError("network down"),
      // Retry-After later than the backoff wins.
      f: { kind: "retry", error: "resend_429", notBefore: new Date(NOW + 120_000) },
    });
    const { dead, alerts: a } = alerts();
    const { lines, log } = fakeLog();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: a,
      limit: 15,
      now: () => NOW,
      log,
    });

    expect(claims).toEqual([{ limit: 15, maxAttempts: 6 }]);
    expect(summary).toEqual({ claimed: 6, sent: 1, retrying: 3, dead: 2, blocked: 0 });
    expect(sent).toEqual([{ id: "a", providerId: "id-a" }]);
    expect(failed).toEqual([
      { id: "b", error: "resend_500", retryAt: new Date(NOW + 300_000), countAttempt: true },
      { id: "c", error: "resend_422_validation_error", retryAt: null, countAttempt: true },
      { id: "d", error: "resend_500", retryAt: null, countAttempt: true },
      { id: "e", error: "send_typeerror", retryAt: new Date(NOW + 60_000), countAttempt: true },
      { id: "f", error: "resend_429", retryAt: new Date(NOW + 120_000), countAttempt: true },
    ]);
    // Every dead row alerts staff, and is logged at error level.
    expect(dead).toEqual([
      { id: "c", error: "resend_422_validation_error" },
      { id: "d", error: "resend_500" },
    ]);
    expect(lines.filter((line) => line.includes('"event":"alert_notification_dead"'))).toHaveLength(
      2,
    );
    // The log names the row and the template, never an address.
    expect(lines.join("\n")).not.toContain(OWNER);
    expect(lines.join("\n")).not.toContain(VISITOR);
  });

  it("stops the batch and gives every attempt back when our key, domain or quota is the problem", async () => {
    const retryAt = new Date(NOW + 300_000);
    const { store, sent, failed } = fakeStore([item("a"), item("b"), item("c"), item("d")]);
    const { sender: s, seen } = sender({
      b: { kind: "blocked", error: "resend_403_validation_error", retryAt },
    });
    const { dead, alerts: a } = alerts();
    const { lines, log } = fakeLog();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: a,
      limit: 15,
      now: () => NOW,
      log,
    });

    expect(seen).toEqual(["a", "b"]);
    expect(summary).toEqual({ claimed: 4, sent: 1, retrying: 0, dead: 0, blocked: 3 });
    expect(sent.map((row) => row.id)).toEqual(["a"]);
    expect(failed).toEqual([
      { id: "b", error: "resend_403_validation_error", retryAt, countAttempt: false },
      { id: "c", error: "blocked", retryAt, countAttempt: false },
      { id: "d", error: "blocked", retryAt, countAttempt: false },
    ]);
    expect(dead).toEqual([]);
    expect(lines.some((line) => line.includes('"event":"alert_email_blocked"'))).toBe(true);
  });

  it("keeps going when a database write fails, and alerts staff only once a row is really dead", async () => {
    const { store } = fakeStore([item("a"), item("b")], { failWrites: true });
    const { sender: s, seen } = sender({ b: { kind: "permanent", error: "resend_422" } });
    const { dead, alerts: a } = alerts();
    const { lines, log } = fakeLog();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: a,
      limit: 15,
      now: () => NOW,
      log,
    });
    expect(seen).toEqual(["a", "b"]);
    // b's dead write failed: it comes back after its lease, so nobody is told it gave up yet.
    expect(summary.dead).toBe(0);
    expect(dead).toEqual([]);
    expect(lines.filter((line) => line.includes('"event":"outbox_store_failed"'))).toHaveLength(2);
  });

  it("logs a staff alert that can't be sent, and goes on", async () => {
    const { store } = fakeStore([item("a"), item("b")]);
    const { sender: s, seen } = sender({ a: { kind: "permanent", error: "resend_422" } });
    const { lines, log } = fakeLog();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: {
        async notificationDead() {
          throw new Error("resend down");
        },
      },
      limit: 15,
      now: () => NOW,
      log,
    });
    expect(seen).toEqual(["a", "b"]);
    expect(summary).toMatchObject({ dead: 1, sent: 1 });
    expect(lines.some((line) => line.includes('"event":"staff_alert_failed"'))).toBe(true);
  });

  it("gives up on a row whose last attempt never reported back, without sending it", async () => {
    const { store, failed } = fakeStore([item("a", { attempts: 6, exhausted: true })]);
    const { sender: s, seen } = sender({});
    const { dead, alerts: a } = alerts();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: a,
      limit: 15,
      now: () => NOW,
      log: () => {},
    });
    expect(seen).toEqual([]);
    expect(failed).toEqual([
      { id: "a", error: "lease_expired", retryAt: null, countAttempt: false },
    ]);
    expect(dead).toEqual([{ id: "a", error: "lease_expired" }]);
    expect(summary.dead).toBe(1);
  });

  it("never re-sends a row older than Resend's 24-hour idempotency window", async () => {
    const old = item("a", { attempts: 1, queuedAt: new Date(NOW - 23 * 3_600_000 - 1) });
    const fresh = item("b", { queuedAt: new Date(NOW - 30 * 3_600_000) }); // never tried: safe
    const { store, failed, sent } = fakeStore([old, fresh]);
    const { sender: s, seen } = sender({});
    const { dead, alerts: a } = alerts();
    await runOutbox({ store, sender: s, alerts: a, limit: 15, now: () => NOW, log: () => {} });
    expect(seen).toEqual(["b"]);
    expect(sent.map((row) => row.id)).toEqual(["b"]);
    expect(failed).toEqual([
      { id: "a", error: "idempotency_window", retryAt: null, countAttempt: false },
    ]);
    expect(dead).toEqual([{ id: "a", error: "idempotency_window" }]);
  });

  it("stops inside the lease and hands the rest back without counting their attempts", async () => {
    let clock = NOW;
    const { store, failed } = fakeStore([item("a"), item("b"), item("c")]);
    const slow = {
      async send(next: OutboxItem): Promise<SendOutcome> {
        clock += 61_000; // a slow send
        return { kind: "sent", providerId: `id-${next.id}` };
      },
    };
    const { alerts: a } = alerts();
    const { lines, log } = fakeLog();
    const summary = await runOutbox({
      store,
      sender: slow,
      alerts: a,
      limit: 15,
      now: () => clock,
      log,
    });
    expect(summary).toMatchObject({ claimed: 3, sent: 1 });
    expect(failed).toEqual([
      { id: "b", error: "batch_time", retryAt: new Date(NOW + 61_000), countAttempt: false },
      { id: "c", error: "batch_time", retryAt: new Date(NOW + 61_000), countAttempt: false },
    ]);
    expect(lines.some((line) => line.includes('"event":"outbox_batch_time"'))).toBe(true);
  });

  it("claims only the batch it was given", async () => {
    const { store, claims } = fakeStore([]);
    const { sender: s } = sender({});
    const { alerts: a } = alerts();
    const summary = await runOutbox({
      store,
      sender: s,
      alerts: a,
      limit: 5,
      now: () => NOW,
      log: () => {},
    });
    expect(claims).toEqual([{ limit: 5, maxAttempts: 6 }]);
    expect(summary).toEqual({ claimed: 0, sent: 0, retrying: 0, dead: 0, blocked: 0 });
  });
});

describe("parseClaimedRow", () => {
  const row = {
    outbox_id: "00000000-0000-4000-8000-000000000001",
    template: "request_received_visitor",
    locale: "ar",
    recipient: null,
    is_test: true,
    attempts: 2,
    exhausted: false,
    queued_at: "2026-10-05T08:00:00+00:00",
    request_id: "00000000-0000-4000-f000-000000000001",
    request_type: "quote",
    request_number: 3,
    request_locale: "ar",
    request_created_at: "2026-10-05T08:00:00+00:00",
    customer_name: "Layla",
    customer_phone: null,
    customer_email: "layla@example.test",
    message: null,
    service_name: { en: "Haircut", ar: "قص الشعر" },
    company_name: { ar: "شركة أ" },
    business_email: null,
  };

  it("reads what claim_due_notifications returns", () => {
    const parsed = parseClaimedRow(row);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.item).toMatchObject({
      id: row.outbox_id,
      template: "request_received_visitor",
      recipient: null,
      isTest: true,
      attempts: 2,
      request: { type: "quote", number: 3, createdAt: new Date(NOW) },
      companyName: { ar: "شركة أ" },
    });
  });

  it("refuses an unknown template or locale, keeping the id so the row can be marked dead", () => {
    expect(parseClaimedRow({ ...row, template: "request_received_staff" })).toEqual({
      ok: false,
      id: row.outbox_id,
    });
    expect(parseClaimedRow({ ...row, locale: "fr" })).toEqual({ ok: false, id: row.outbox_id });
    expect(parseClaimedRow({ nonsense: true })).toEqual({ ok: false, id: null });
  });
});
