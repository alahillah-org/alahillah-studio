// The HTTP side of the api Worker: health, website forms (plan §20.1) and Resend's bounce webhook
// (P1-13). The translate endpoint is deferred (decision 2026-10-05). Everything external is
// injected, so the tests run the real app in Node with fakes.
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { Bindings } from "./env";
import { FORM_TYPES, handleSubmission, preflight, type FormsServices } from "./forms";
import { ApiError, errorBody, errorResponse, INTERNAL_ERROR, setSecurityHeaders } from "./http";
import { errorName, type Logger } from "./log";
import { dispatchNotifications, type NotificationsResult } from "./notify";
import { SUBMIT_BATCH } from "./outbox";
import { createSiteLookup, type FormSite } from "./sites";
import { handleResendWebhook, WEBHOOK_PATH } from "./webhook";

export type ServicesResult =
  { ok: true; services: FormsServices } | { ok: false; problems: string[] };

export type AppOptions = {
  /** Builds the forms services from the Worker's env (index.ts), or fakes (tests). */
  services: (env: Bindings) => ServicesResult;
  /** Email notifications (P1-13); left out, email is off. */
  notifications?: (env: Bindings) => NotificationsResult;
  /** The clock for the webhook's timestamp check and the outbox (ms). */
  now?: () => number;
  log: Logger;
};

const formType = z.enum(FORM_TYPES);
const FORM_PATH = "/v1/forms/:type{[a-z]+}";

export function createApp(options: AppOptions) {
  const { log } = options;
  const now = options.now ?? (() => Date.now());
  const notifications = (env: Bindings): NotificationsResult =>
    options.notifications?.(env) ?? { status: "disabled" };
  const app = new Hono<{ Bindings: Bindings }>();
  // Origin → site answers, shared by every request this isolate serves.
  const siteCache = new Map<string, { site: FormSite | null; expires: number }>();

  // Outermost: every answer, errors included, gets the API's security headers.
  app.use("*", async (c, next) => {
    await next();
    setSecurityHeaders(c.res.headers);
  });

  app.get("/health", (c) => c.json({ ok: true }));

  const forms =
    (kind: "preflight" | "submit") =>
    async (c: Context<{ Bindings: Bindings }, typeof FORM_PATH>) => {
      const type = formType.safeParse(c.req.param("type"));
      if (!type.success) return errorResponse(new ApiError("not_found"));
      const built = options.services(c.env);
      if (!built.ok) {
        // Names only, never values.
        log("forms_not_configured", { problems: built.problems.join(",") }, "error");
        return errorResponse(new ApiError("unavailable", "not_configured"));
      }
      const { services } = built;
      const lookup = createSiteLookup({
        rpc: services.rpc,
        demoHostSuffix: services.config.demoHostSuffix,
        allowHttp: services.config.apiEnv === "local",
        allTests: services.config.apiEnv !== "production",
        now: services.now,
        cache: siteCache,
      });
      if (kind === "preflight") return preflight(c.req.raw, type.data, services, lookup, log);
      const response = await handleSubmission(c.req.raw, type.data, services, lookup, log);
      // The owner hears within seconds: send what submit_request queued after answering the
      // visitor. The 5-minute cron retries anything this misses.
      const email = notifications(c.env);
      if (response.status === 201 && email.status === "ready") {
        const send = dispatchNotifications(email.services, SUBMIT_BATCH, now, log).then(
          (summary) => log("outbox_after_submit", summary),
          (error: unknown) =>
            log("outbox_after_submit_failed", { error: errorName(error) }, "error"),
        );
        try {
          c.executionCtx.waitUntil(send);
        } catch (error) {
          // No execution context (a test harness): the promise still runs, unawaited.
          log("outbox_no_wait_until", { error: errorName(error) }, "warn");
        }
      }
      return response;
    };

  app.options(FORM_PATH, forms("preflight"));
  app.post(FORM_PATH, forms("submit"));

  // Resend's delivery events (hard bounces and complaints). Signed: see webhook.ts.
  app.post(WEBHOOK_PATH, async (c) => {
    const email = notifications(c.env);
    if (email.status !== "ready" || email.services.config.webhookSecret === null) {
      const problems = email.status === "invalid" ? email.problems.join(",") : email.status;
      log("webhook_not_configured", { problems }, "error");
      return c.body(null, 503);
    }
    try {
      return await handleResendWebhook(c.req.raw, {
        secret: email.services.config.webhookSecret,
        rpc: email.services.rpc,
        alerts: email.services.alerts,
        testInbox: email.services.config.forceTestInbox,
        nowSeconds: () => Math.floor(now() / 1000),
        log,
      });
    } catch (error) {
      if (error instanceof ApiError) return c.body(null, error.status as 400 | 413);
      throw error;
    }
  });

  app.notFound((c) => c.json(errorBody("not_found"), 404));

  // Anything unexpected: a generic answer, and only the error's class name in the log (messages
  // can quote input, keys or SQL).
  app.onError((error, c) => {
    log("unhandled_error", { error: errorName(error) }, "error");
    return c.json(INTERNAL_ERROR, 500);
  });

  return app;
}
