// The HTTP side of the api Worker: health and website forms (plan §20.1). The translate endpoint is
// deferred (decision 2026-10-05). Everything external is injected, so the tests run the real app
// in Node with fakes.
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { Bindings } from "./env";
import { FORM_TYPES, handleSubmission, preflight, type FormsServices } from "./forms";
import { ApiError, errorBody, errorResponse, INTERNAL_ERROR, setSecurityHeaders } from "./http";
import { errorName, type Logger } from "./log";
import { createSiteLookup, type FormSite } from "./sites";

export type ServicesResult =
  { ok: true; services: FormsServices } | { ok: false; problems: string[] };

export type AppOptions = {
  /** Builds the forms services from the Worker's env (index.ts), or fakes (tests). */
  services: (env: Bindings) => ServicesResult;
  log: Logger;
};

const formType = z.enum(FORM_TYPES);
const FORM_PATH = "/v1/forms/:type{[a-z]+}";

export function createApp(options: AppOptions) {
  const { log } = options;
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
      return kind === "preflight"
        ? preflight(c.req.raw, type.data, services, lookup, log)
        : handleSubmission(c.req.raw, type.data, services, lookup, log);
    };

  app.options(FORM_PATH, forms("preflight"));
  app.post(FORM_PATH, forms("submit"));

  app.notFound((c) => c.json(errorBody("not_found"), 404));

  // Anything unexpected: a generic answer, and only the error's class name in the log (messages
  // can quote input, keys or SQL).
  app.onError((error, c) => {
    log("unhandled_error", { error: errorName(error) }, "error");
    return c.json(INTERNAL_ERROR, 500);
  });

  return app;
}
