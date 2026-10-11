// The email notification services, built from the Worker's settings (P1-13). Shared by the form
// route (send right after a submission), the bounce webhook and the 5-minute cron. index.ts builds
// them with real clients; the tests inject fakes.
import type { Fetch, Rpc } from "@alahillah/data/server";
import { readEmailConfig, readSupabase, type EmailConfig } from "./config";
import { createEmailSender, createStaffAlerts, type StaffAlert } from "./email";
import type { Bindings } from "./env";
import type { Logger } from "./log";
import {
  createOutboxStore,
  runOutbox,
  type NotificationSender,
  type OutboxStore,
  type OutboxSummary,
  type StaffAlerts,
} from "./outbox";

export type NotificationServices = {
  config: EmailConfig;
  rpc: Rpc;
  store: OutboxStore;
  sender: NotificationSender;
  alerts: StaffAlerts & { send(alert: StaffAlert): Promise<void> };
};

/**
 * disabled: email is off on purpose (no RESEND_API_KEY); rows wait as pending. invalid: a key is
 * set but a setting is wrong (`problems` names them, never their values).
 */
export type NotificationsResult =
  | { status: "disabled" }
  | { status: "invalid"; problems: string[] }
  | { status: "ready"; services: NotificationServices };

export function buildNotifications(options: {
  env: Bindings;
  /** The secret-key database client for the env's Supabase settings. */
  rpcFor: (url: string, secretKey: string) => Rpc;
  fetch: Fetch;
  now: () => number;
  log: Logger;
}): NotificationsResult {
  const email = readEmailConfig(options.env);
  if (email.status !== "ready") return email;
  const problems: string[] = [];
  const supabase = readSupabase(options.env, problems);
  if (supabase === null) return { status: "invalid", problems };
  const rpc = options.rpcFor(supabase.url, supabase.secretKey);
  return {
    status: "ready",
    services: {
      config: email.config,
      rpc,
      store: createOutboxStore(rpc, options.log),
      sender: createEmailSender(email.config, options.fetch, options.now),
      alerts: createStaffAlerts(email.config, options.fetch),
    },
  };
}

export async function dispatchNotifications(
  services: NotificationServices,
  limit: number,
  now: () => number,
  log: Logger,
): Promise<OutboxSummary> {
  return runOutbox({
    store: services.store,
    sender: services.sender,
    alerts: services.alerts,
    limit,
    now,
    log,
  });
}
