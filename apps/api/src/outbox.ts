// Notification outbox retries (plan §20.5, §21): every 5 minutes, send what is due and schedule the
// next attempt for what failed. submit_request queues rows in its own transaction; P1-13 adds the
// sender (Resend) and the database functions behind OutboxStore. Until then nothing is wired and
// the job does nothing. Test submissions carry no recipient: the sender delivers them to the agency
// test inbox (plan §21), so no module can mail a real person in test mode.

export type OutboxItem = {
  id: string;
  companyId: string;
  requestId: string;
  channel: "email";
  template: string;
  /** Null for a test submission: the sender uses the agency test inbox. */
  recipient: string | null;
  locale: "en" | "ar";
  payload: Record<string, unknown>;
  isTest: boolean;
  /** Attempts made before this one. */
  attempts: number;
};

export type OutboxStore = {
  /** Claims up to `limit` due rows (pending, or failed with next_attempt_at reached). */
  claimDue(limit: number): Promise<OutboxItem[]>;
  markSent(id: string): Promise<void>;
  /** `retryAt` null: give up (status `dead`). `error` is a short code, never the recipient. */
  markFailed(id: string, failure: { error: string; retryAt: Date | null }): Promise<void>;
};

export type SendResult = { ok: true } | { ok: false; permanent: boolean; error: string };

export type NotificationSender = { send(item: OutboxItem): Promise<SendResult> };

/** Waits before attempts 2, 3, …: 1 min, 5 min, 15 min, 1 h, 4 h; then the row is dead. */
export const RETRY_DELAYS_MS = [60_000, 300_000, 900_000, 3_600_000, 14_400_000] as const;
/** Rows per run: each send is one subrequest (Workers Free: 50 per invocation). */
export const OUTBOX_BATCH = 20;

/** When to try again after a failed attempt, or null to give up. */
export function nextAttemptAt(attemptsBefore: number, now: number): Date | null {
  const delay = RETRY_DELAYS_MS[attemptsBefore];
  return delay === undefined ? null : new Date(now + delay);
}

export type OutboxSummary = { claimed: number; sent: number; retrying: number; dead: number };

export async function runOutbox(deps: {
  store: OutboxStore | null;
  sender: NotificationSender | null;
  now: () => number;
  log: (event: string, fields: Record<string, string | number | boolean | null>) => void;
}): Promise<OutboxSummary | null> {
  const { store, sender, now, log } = deps;
  // Nothing to send with until P1-13.
  if (store === null || sender === null) return null;

  const items = await store.claimDue(OUTBOX_BATCH);
  const summary: OutboxSummary = { claimed: items.length, sent: 0, retrying: 0, dead: 0 };
  for (const item of items) {
    let result: SendResult;
    try {
      result = await sender.send(item);
    } catch (error) {
      result = {
        ok: false,
        permanent: false,
        error: error instanceof Error ? error.name : "unknown",
      };
    }
    if (result.ok) {
      await store.markSent(item.id);
      summary.sent++;
      continue;
    }
    const retryAt = result.permanent ? null : nextAttemptAt(item.attempts, now());
    await store.markFailed(item.id, { error: result.error.slice(0, 200), retryAt });
    if (retryAt === null) {
      summary.dead++;
      log("outbox_dead", {
        id: item.id,
        template: item.template,
        error: result.error.slice(0, 200),
      });
    } else summary.retrying++;
  }
  return summary;
}
