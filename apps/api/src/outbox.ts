// The notification outbox dispatcher (plan §20.5, §21; P1-13). submit_request queues rows in its
// own transaction; this sends them, right after a submission (waitUntil) and every 5 minutes.
//
// A run claims due rows (claim_due_notifications: a lease, and the attempt is counted), sends each
// one and records the outcome:
//   sent       → sent, with Resend's id (bounces are matched by it);
//   retry      → failed, next attempt after 1, 5, 15, 60, then 240 minutes; then dead;
//   permanent  → dead at once (Resend refused the email itself);
//   blocked    → our key, domain or quota: the attempt is given back to this row and to the rest of
//                the batch, which waits too; a person must act, so it is alerted.
// A row that ends dead alerts staff. Every attempt of a row uses the same idempotency key (the
// row id), so a resend after a lost answer never delivers twice (Resend keeps a key 24 hours; the
// last retry is about 5.4 hours after the first attempt).
import { LOCALES, type Locale, type Localized } from "@alahillah/i18n";
import { TEMPLATES, type TemplateId } from "@alahillah/notifications";
import type { Rpc } from "@alahillah/data/server";
import { z } from "zod";
import { errorName, type Logger } from "./log";

export type OutboxItem = {
  id: string;
  template: TemplateId;
  locale: Locale;
  /** Null for a test submission: the dispatcher sends it to the agency test inbox. */
  recipient: string | null;
  isTest: boolean;
  /** Attempts made before this one. */
  attempts: number;
  /** Every attempt was used and the last never reported back: give up, don't send. */
  exhausted: boolean;
  /** When the row was queued (Resend's idempotency window counts from the first attempt). */
  queuedAt: Date;
  request: {
    id: string;
    type: "enquiry" | "quote";
    number: number;
    locale: Locale;
    createdAt: Date;
    customerName: string;
    phone: string | null;
    email: string | null;
    message: string | null;
    serviceName: Partial<Localized> | null;
  };
  companyName: Partial<Localized> | null;
  /** The site's reply-to address (site.json profile.email), for the visitor's confirmation. */
  businessEmail: string | null;
};

export type Failure = { error: string; retryAt: Date | null; countAttempt: boolean };

export type OutboxStore = {
  /** Claims up to `limit` due rows. Rows that can't be read are marked dead inside. */
  claimDue(limit: number, maxAttempts: number): Promise<OutboxItem[]>;
  markSent(id: string, providerId: string): Promise<void>;
  /** `retryAt` null: give up (dead). `error` is a short code, never an address. */
  markFailed(id: string, failure: Failure): Promise<void>;
};

export type SendOutcome =
  | { kind: "sent"; providerId: string }
  | { kind: "retry"; error: string; notBefore: Date | null }
  | { kind: "permanent"; error: string }
  | { kind: "blocked"; error: string; retryAt: Date };

export type NotificationSender = { send(item: OutboxItem): Promise<SendOutcome> };

export type StaffAlerts = {
  notificationDead(item: OutboxItem, error: string): Promise<void>;
};

/** Waits before attempts 2, 3, …: 1 min, 5 min, 15 min, 1 h, 4 h; then the row is dead. */
export const RETRY_DELAYS_MS = [60_000, 300_000, 900_000, 3_600_000, 14_400_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;
/**
 * Rows per cron run. Workers Free allows 50 subrequests per invocation: one claim, then a send and
 * a mark per row, and a staff alert for a row that dies.
 */
export const OUTBOX_BATCH = 15;
/** A run stops sending after this long, well inside claim_due_notifications' 120-second lease. */
export const BATCH_BUDGET_MS = 60_000;
/** Resend keeps an idempotency key 24 hours; a row older than this is never sent again. */
export const IDEMPOTENCY_WINDOW_MS = 23 * 3_600_000;
/** Rows sent right after a submission, inside the form's own invocation. */
export const SUBMIT_BATCH = 5;

/** When to try again after a failed attempt, or null to give up. */
export function nextAttemptAt(attemptsBefore: number, now: number): Date | null {
  const delay = RETRY_DELAYS_MS[attemptsBefore];
  return delay === undefined ? null : new Date(now + delay);
}

export type OutboxSummary = {
  claimed: number;
  sent: number;
  retrying: number;
  dead: number;
  blocked: number;
};

export async function runOutbox(deps: {
  store: OutboxStore;
  sender: NotificationSender;
  alerts: StaffAlerts;
  limit: number;
  now: () => number;
  log: Logger;
}): Promise<OutboxSummary> {
  const { store, sender, alerts, now, log } = deps;
  const started = now();
  const items = await store.claimDue(deps.limit, MAX_ATTEMPTS);
  const summary: OutboxSummary = {
    claimed: items.length,
    sent: 0,
    retrying: 0,
    dead: 0,
    blocked: 0,
  };

  // The database answer is what matters; a failed write leaves the row leased, and the next run
  // after the lease sends it again with the same key (Resend answers with the first id). Returns
  // whether the write went through.
  const record = async (item: OutboxItem, write: () => Promise<void>): Promise<boolean> => {
    try {
      await write();
      return true;
    } catch (error) {
      log("outbox_store_failed", { id: item.id, error: errorName(error) }, "error");
      return false;
    }
  };

  /** Gives up on a row; staff hear about it only once the database has it as dead. */
  const giveUp = async (item: OutboxItem, error: string, countAttempt: boolean) => {
    if (
      !(await record(item, () => store.markFailed(item.id, { error, retryAt: null, countAttempt })))
    ) {
      return;
    }
    summary.dead++;
    log(
      "alert_notification_dead",
      {
        id: item.id,
        template: item.template,
        test: item.isTest,
        attempts: item.attempts + 1,
        error,
      },
      "error",
    );
    try {
      await alerts.notificationDead(item, error);
    } catch (alertError) {
      log("staff_alert_failed", { id: item.id, error: errorName(alertError) }, "error");
    }
  };

  /** Hands the rest of the batch back without counting their attempts. */
  const handBack = async (
    rest: OutboxItem[],
    error: (row: OutboxItem) => string,
    retryAt: Date,
  ) => {
    for (const waiting of rest) {
      await record(waiting, () =>
        store.markFailed(waiting.id, { error: error(waiting), retryAt, countAttempt: false }),
      );
    }
  };

  for (const [index, item] of items.entries()) {
    // Stop well inside the 2-minute lease, so no other run claims a row this one still holds.
    if (now() - started > BATCH_BUDGET_MS) {
      const rest = items.slice(index);
      await handBack(rest, () => "batch_time", new Date(now()));
      log("outbox_batch_time", { rows: rest.length }, "warn");
      break;
    }
    // Its last attempt never reported back (the run stopped mid-send): don't guess, give up.
    if (item.exhausted) {
      await giveUp(item, "lease_expired", false);
      continue;
    }
    // Resend forgets an idempotency key after 24 hours: never risk a second delivery.
    if (item.attempts > 0 && now() - item.queuedAt.getTime() > IDEMPOTENCY_WINDOW_MS) {
      await giveUp(item, "idempotency_window", false);
      continue;
    }

    let outcome: SendOutcome;
    try {
      outcome = await sender.send(item);
    } catch (error) {
      outcome = { kind: "retry", error: `send_${errorName(error).toLowerCase()}`, notBefore: null };
    }

    if (outcome.kind === "sent") {
      const { providerId } = outcome;
      await record(item, () => store.markSent(item.id, providerId));
      summary.sent++;
      continue;
    }

    if (outcome.kind === "blocked") {
      // Not this email's fault, and every other email would fail the same way: give the attempts
      // back and stop until the key, domain or quota is fixed.
      const { error, retryAt } = outcome;
      const rest = items.slice(index);
      await handBack(rest, (row) => (row === item ? error : "blocked"), retryAt);
      summary.blocked = rest.length;
      log(
        "alert_email_blocked",
        { error, rows: rest.length, retryAt: retryAt.toISOString() },
        "error",
      );
      break;
    }

    let retryAt = outcome.kind === "permanent" ? null : nextAttemptAt(item.attempts, now());
    if (retryAt !== null && outcome.kind === "retry" && outcome.notBefore !== null) {
      retryAt = new Date(Math.max(retryAt.getTime(), outcome.notBefore.getTime()));
    }
    const error = outcome.error.slice(0, 200);
    if (retryAt === null) {
      await giveUp(item, error, true);
      continue;
    }
    const retry = retryAt;
    if (
      await record(item, () =>
        store.markFailed(item.id, { error, retryAt: retry, countAttempt: true }),
      )
    ) {
      summary.retrying++;
      log(
        "outbox_retry",
        { id: item.id, template: item.template, attempt: item.attempts + 1, error },
        "warn",
      );
    }
  }
  return summary;
}

// The store: the database functions over the secret key ----------------------------------------------

const localized = z
  .object({ en: z.string().optional(), ar: z.string().optional() })
  .nullable()
  .transform((value) => {
    if (value === null) return null;
    const result: Partial<Localized> = {};
    if (value.en !== undefined) result.en = value.en;
    if (value.ar !== undefined) result.ar = value.ar;
    return result;
  });
const locale = z.enum(LOCALES);
const timestamp = z.string().transform((value, ctx) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) ctx.addIssue({ code: "custom", message: "not a date" });
  return date;
});

/** A claimed row as claim_due_notifications returns it. */
const claimedRow = z.object({
  outbox_id: z.guid(),
  template: z.enum(TEMPLATES),
  locale,
  recipient: z.string().nullable(),
  is_test: z.boolean(),
  attempts: z.number().int().nonnegative(),
  exhausted: z.boolean(),
  queued_at: timestamp,
  request_id: z.guid(),
  request_type: z.enum(["enquiry", "quote"]),
  request_number: z.number().int().positive(),
  request_locale: locale,
  request_created_at: timestamp,
  customer_name: z.string(),
  customer_phone: z.string().nullable(),
  customer_email: z.string().nullable(),
  message: z.string().nullable(),
  service_name: localized,
  company_name: localized,
  business_email: z.string().nullable(),
});

export function parseClaimedRow(
  row: unknown,
): { ok: true; item: OutboxItem } | { ok: false; id: string | null } {
  const parsed = claimedRow.safeParse(row);
  if (!parsed.success) {
    const id = z.object({ outbox_id: z.guid() }).safeParse(row);
    return { ok: false, id: id.success ? id.data.outbox_id : null };
  }
  const r = parsed.data;
  return {
    ok: true,
    item: {
      id: r.outbox_id,
      template: r.template,
      locale: r.locale,
      recipient: r.recipient,
      isTest: r.is_test,
      attempts: r.attempts,
      exhausted: r.exhausted,
      queuedAt: r.queued_at,
      request: {
        id: r.request_id,
        type: r.request_type,
        number: r.request_number,
        locale: r.request_locale,
        createdAt: r.request_created_at,
        customerName: r.customer_name,
        phone: r.customer_phone,
        email: r.customer_email,
        message: r.message,
        serviceName: r.service_name,
      },
      companyName: r.company_name,
      businessEmail: r.business_email,
    },
  };
}

export function createOutboxStore(rpc: Rpc, log: Logger): OutboxStore {
  return {
    async claimDue(limit, maxAttempts) {
      const rows = await rpc.rpc("claim_due_notifications", {
        p_limit: limit,
        p_max_attempts: maxAttempts,
      });
      const items: OutboxItem[] = [];
      for (const row of Array.isArray(rows) ? rows : []) {
        const parsed = parseClaimedRow(row);
        if (parsed.ok) {
          items.push(parsed.item);
          continue;
        }
        // The database and this code disagree (a bug): never retried, and alerted.
        log("alert_notification_invalid_row", { id: parsed.id }, "error");
        if (parsed.id !== null) {
          // The rest of the batch is already claimed: one failed write must not lose it.
          const id = parsed.id;
          try {
            await rpc.rpc("mark_notification_failed", { p_outbox_id: id, p_error: "invalid_row" });
          } catch (error) {
            log("outbox_store_failed", { id, error: errorName(error) }, "error");
          }
        }
      }
      return items;
    },
    async markSent(id, providerId) {
      await rpc.rpc("mark_notification_sent", {
        p_outbox_id: id,
        p_provider_message_id: providerId,
      });
    },
    async markFailed(id, failure) {
      await rpc.rpc("mark_notification_failed", {
        p_outbox_id: id,
        p_error: failure.error,
        // Left out: give up (dead).
        ...(failure.retryAt === null ? {} : { p_retry_at: failure.retryAt.toISOString() }),
        p_count_attempt: failure.countAttempt,
      });
    },
  };
}
