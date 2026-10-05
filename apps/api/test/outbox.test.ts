// The outbox retry job's contract (the store and sender arrive in P1-13): send what is due, back
// off on failure, give up after the last delay or a permanent failure, never stop the batch.
import { describe, expect, it } from "vitest";
import {
  nextAttemptAt,
  OUTBOX_BATCH,
  RETRY_DELAYS_MS,
  runOutbox,
  type OutboxItem,
  type OutboxStore,
  type SendResult,
} from "../src/outbox";

const NOW = Date.UTC(2026, 9, 5, 8, 0, 0);

function item(id: string, attempts = 0): OutboxItem {
  return {
    id,
    companyId: "00000000-0000-4000-a000-00000000000a",
    requestId: "00000000-0000-4000-f000-000000000001",
    channel: "email",
    template: "request_received_owner",
    recipient: "owner@example.test",
    locale: "ar",
    payload: { type: "quote", number: 7 },
    isTest: false,
    attempts,
  };
}

function fakeStore(items: OutboxItem[]) {
  const sent: string[] = [];
  const failed: { id: string; error: string; retryAt: Date | null }[] = [];
  const limits: number[] = [];
  const store: OutboxStore = {
    async claimDue(limit) {
      limits.push(limit);
      return items;
    },
    async markSent(id) {
      sent.push(id);
    },
    async markFailed(id, failure) {
      failed.push({ id, ...failure });
    },
  };
  return { store, sent, failed, limits };
}

describe("nextAttemptAt", () => {
  it("backs off 1, 5, 15, 60 and 240 minutes, then gives up", () => {
    expect(RETRY_DELAYS_MS.map((_, i) => (nextAttemptAt(i, NOW)?.getTime() ?? 0) - NOW)).toEqual([
      60_000, 300_000, 900_000, 3_600_000, 14_400_000,
    ]);
    expect(nextAttemptAt(RETRY_DELAYS_MS.length, NOW)).toBeNull();
  });
});

describe("runOutbox", () => {
  it("does nothing until P1-13 wires a store and a sender", async () => {
    await expect(
      runOutbox({ store: null, sender: null, now: () => NOW, log: () => {} }),
    ).resolves.toBeNull();
  });

  it("sends due rows, schedules retries and gives up when it must", async () => {
    const results: Record<string, SendResult | Error> = {
      a: { ok: true },
      b: { ok: false, permanent: false, error: "resend_429" },
      c: { ok: false, permanent: true, error: "resend_422_invalid_to" },
      d: { ok: false, permanent: false, error: "resend_500" },
      e: new TypeError("network down"),
    };
    const { store, sent, failed, limits } = fakeStore([
      item("a"),
      item("b", 1),
      item("c"),
      item("d", RETRY_DELAYS_MS.length),
      item("e"),
    ]);
    const logged: { event: string; fields: Record<string, unknown> }[] = [];
    const summary = await runOutbox({
      store,
      sender: {
        async send(next) {
          const result = results[next.id];
          if (result instanceof Error) throw result;
          return result ?? { ok: true };
        },
      },
      now: () => NOW,
      log: (event, fields) => logged.push({ event, fields }),
    });
    expect(limits).toEqual([OUTBOX_BATCH]);
    expect(summary).toEqual({ claimed: 5, sent: 1, retrying: 2, dead: 2 });
    expect(sent).toEqual(["a"]);
    expect(failed).toEqual([
      { id: "b", error: "resend_429", retryAt: new Date(NOW + 300_000) },
      { id: "c", error: "resend_422_invalid_to", retryAt: null },
      { id: "d", error: "resend_500", retryAt: null },
      { id: "e", error: "TypeError", retryAt: new Date(NOW + 60_000) },
    ]);
    // The log names the row and the template, never the recipient.
    expect(JSON.stringify(logged)).not.toContain("owner@example.test");
    expect(logged.map((entry) => entry.event)).toEqual(["outbox_dead", "outbox_dead"]);
  });
});
