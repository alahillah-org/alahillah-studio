// POST /v1/forms/:type: website form submissions (plan §20.1). In order:
//   0. a per-IP rate limit, before anything reaches the database (decision 2026-10-05);
//   1. the Origin → the site, and the form's module must be on (CORS answers only that origin);
//   2. the honeypot and the minimum fill time;
//   3. the module's Zod schema (submitRequestBody: the visitor's fields only), before Turnstile,
//      so a typo doesn't spend the visitor's single-use token (decision 2026-10-05);
//   4. Turnstile, with the site's widget secret, on exactly that hostname;
//   5. a per-site rate limit;
//   6. submit_request (one transaction: number, request, event, notifications);
//   7. 201 with the reference (QT-0042) and a bilingual thank-you.
// The site and test mode come from the Origin, never from the body.
import {
  REQUEST_TYPE_MODULE,
  requestReference,
  submitRequestArgs,
  submitRequestBody,
  type RequestType,
} from "@alahillah/data";
import { RpcError, type Fetch, type Rpc } from "@alahillah/data/server";
import { MODULES } from "@alahillah/modules";
import { z } from "zod";
import { turnstileSecret, type FormsConfig } from "./config";
import type { Bindings, RateLimiter } from "./env";
import { ApiError, errorResponse, readJson, receivedMessage } from "./http";
import { errorName, type Logger } from "./log";
import type { FormSite, SiteLookup } from "./sites";
import { verifyTurnstile } from "./turnstile";

export const FORM_TYPES = ["enquiry", "quote"] as const satisfies readonly RequestType[];

/** A form body is a few short fields and a 2 KB token: 16 KiB is generous. */
export const MAX_BODY_BYTES = 16 * 1024;
/** People take longer than this to fill a form; scripts don't. */
export const MIN_FILL_MS = 3_000;
/** A form left open for a month is still a person's; anything longer isn't a real duration. */
const MAX_FILL_MS = 30 * 24 * 3_600_000;
/** How long a browser may reuse a preflight answer (a site's hostnames rarely change). */
const PREFLIGHT_MAX_AGE_S = "600";

/** Fields that drive the pipeline and are not part of the request itself. */
const CONTROL_FIELDS = ["turnstile_token", "website", "elapsed_ms"] as const;

// The control fields, each refused with its own answer.
const formObject = z.record(z.string(), z.unknown());
/** The honeypot: a field people never see. Absent or blank. */
const honeypot = z.union([z.undefined(), z.string().trim().length(0)]);
/**
 * How long the form was open, measured by the page itself (ms). A duration, not a time of day: the
 * visitor's clock may be minutes off ours. `performance.now()` differences have fractions: whole
 * milliseconds are kept.
 */
const elapsedMs = z.number().finite().nonnegative().max(MAX_FILL_MS).transform(Math.floor);
const turnstileToken = z.string().min(1).max(2048);

export type FormsServices = {
  config: FormsConfig;
  env: Bindings;
  rpc: Rpc;
  limiters: { ip: RateLimiter; site: RateLimiter };
  /** fetch for Turnstile. */
  fetch: Fetch;
  now: () => number;
};

/** The rate-limit key for a client IP: IPv6 by its /64 network (one household or phone). */
export function ipKey(ip: string | null): string {
  if (ip === null || ip === "") return "ip:unknown";
  if (!ip.includes(":")) return `ip:${ip}`;
  const [head = "", tail] = ip.split("::");
  const front = head === "" ? [] : head.split(":");
  const back = tail === undefined || tail === "" ? [] : tail.split(":");
  const groups =
    tail === undefined
      ? front
      : [
          ...front,
          ...Array<string>(Math.max(8 - front.length - back.length, 0)).fill("0"),
          ...back,
        ];
  return `ip6:${groups
    .slice(0, 4)
    .map((group) => group.toLowerCase().padStart(4, "0"))
    .join(":")}`;
}

function moduleEnabled(site: FormSite, type: RequestType): boolean {
  const key = REQUEST_TYPE_MODULE[type];
  if (MODULES[key].alwaysOn === true) return true;
  const entry = site.modules[key];
  return (
    typeof entry === "object" && entry !== null && "enabled" in entry && entry.enabled === true
  );
}

/** CORS for a registered site's origin only (never `*`). */
function corsHeaders(origin: string): Headers {
  return new Headers({ "Access-Control-Allow-Origin": origin, Vary: "Origin" });
}

async function underLimit(
  limiter: RateLimiter,
  key: string,
  log: Logger,
  scope: string,
): Promise<boolean> {
  try {
    return (await limiter.limit({ key })).success;
  } catch (error) {
    // The limiter is a brake behind Turnstile: an outage of it must not stop every form.
    log("rate_limit_error", { scope, error: errorName(error) }, "error");
    return true;
  }
}

/** The site, or a refusal; a refusal for a registered origin (module off) keeps that origin. */
type Resolved = { origin: string; site: FormSite } | { error: ApiError; origin?: string };

async function resolveSite(
  request: Request,
  type: RequestType,
  services: FormsServices,
  lookup: SiteLookup,
  log: Logger,
): Promise<Resolved> {
  const ip = request.headers.get("CF-Connecting-IP");
  if (!(await underLimit(services.limiters.ip, ipKey(ip), log, "ip"))) {
    return { error: new ApiError("rate_limited", "ip_limit") };
  }
  const origin = request.headers.get("Origin") ?? undefined;
  const hostname = lookup.hostnameOf(origin);
  if (hostname === null || origin === undefined) {
    return { error: new ApiError("origin_not_allowed", "bad_origin") };
  }
  const site = await lookup.find(hostname);
  if (site === null) return { error: new ApiError("origin_not_allowed", "unknown_origin") };
  if (!moduleEnabled(site, type)) {
    return { error: new ApiError("form_unavailable", "module_off"), origin };
  }
  return { origin, site };
}

/** OPTIONS: the browser asks whether this origin may post JSON here. */
export async function preflight(
  request: Request,
  type: RequestType,
  services: FormsServices,
  lookup: SiteLookup,
  log: Logger,
): Promise<Response> {
  let resolved: Resolved;
  try {
    resolved = await resolveSite(request, type, services, lookup, log);
  } catch (error) {
    log("form_site_lookup_failed", { type, error: errorName(error) }, "error");
    return new Response(null, { status: 503, headers: { Vary: "Origin" } });
  }
  // A registered site whose form is off may still post, so its page can show the refusal.
  const origin = resolved.origin;
  if (origin === undefined) {
    const reason = "error" in resolved ? resolved.error.reason : "unknown";
    log("form_preflight_refused", { type, reason }, "warn");
    return new Response(null, { status: 403, headers: { Vary: "Origin" } });
  }
  const headers = corsHeaders(origin);
  headers.set("Access-Control-Allow-Methods", "POST");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Max-Age", PREFLIGHT_MAX_AGE_S);
  return new Response(null, { status: 204, headers });
}

function fieldsOf(issues: readonly { path: readonly PropertyKey[] }[]): string[] {
  return [
    ...new Set(issues.map((issue) => (issue.path.length > 0 ? issue.path.join(".") : "form"))),
  ];
}

/** A database refusal (22023 names the field) → the visitor's answer. */
function fromDatabase(error: RpcError): ApiError {
  const detail = error.message;
  if (error.code !== "22023") return new ApiError("unavailable", `database_${error.status}`);
  if (detail.includes("module not enabled"))
    return new ApiError("form_unavailable", "module_off_db");
  if (detail.includes("unknown site or inactive company")) {
    return new ApiError("origin_not_allowed", "inactive_db");
  }
  const field = /submit_request: invalid ([a-z_]+)/.exec(detail)?.[1];
  if (detail.includes("phone or email required")) {
    return new ApiError("invalid_request", "invalid_db", ["phone"]);
  }
  return new ApiError("invalid_request", "invalid_db", field === undefined ? [] : [field]);
}

async function submit(
  request: Request,
  type: RequestType,
  services: FormsServices,
  site: FormSite,
  log: Logger,
): Promise<{ number: number; reference: string }> {
  const body = formObject.safeParse(await readJson(request, MAX_BODY_BYTES));
  if (!body.success) throw new ApiError("invalid_request", "not_an_object", ["form"]);
  const record = body.data;

  // 2. Honeypot (a field people never see) and minimum fill time.
  if (!honeypot.safeParse(record.website).success) throw new ApiError("rejected", "honeypot");
  const elapsed = elapsedMs.safeParse(record.elapsed_ms);
  if (!elapsed.success) throw new ApiError("rejected", "no_fill_time");
  if (elapsed.data < MIN_FILL_MS) throw new ApiError("rejected", "too_fast");

  // 3. The visitor's fields. The type comes from the path; a body may not name it.
  const fields = Object.fromEntries(
    Object.entries(record).filter(([key]) => !(CONTROL_FIELDS as readonly string[]).includes(key)),
  );
  if ("type" in fields) throw new ApiError("invalid_request", "type_in_body", ["type"]);
  const parsed = submitRequestBody.safeParse({ ...fields, type });
  if (!parsed.success) {
    throw new ApiError("invalid_request", "schema", fieldsOf(parsed.error.issues));
  }

  // 4. Turnstile, with the site's widget secret, on exactly the Origin's hostname.
  const group = site.turnstileGroup;
  if (group === null) {
    log("forms_not_configured", { site: site.slug, problem: "turnstile_group" }, "error");
    throw new ApiError("unavailable", "no_turnstile_group");
  }
  const secret = turnstileSecret(services.env, group, services.config.turnstileTestMode);
  if (!secret.ok) {
    log("forms_not_configured", { site: site.slug, problem: secret.problem }, "error");
    throw new ApiError("unavailable", "no_turnstile_secret");
  }
  const turnstile = await verifyTurnstile({
    fetch: services.fetch,
    secret: secret.secret,
    token: turnstileToken.safeParse(record.turnstile_token).data ?? null,
    remoteIp: request.headers.get("CF-Connecting-IP"),
    expectedHostname: site.hostname,
    expectedAction: type,
    testMode: services.config.turnstileTestMode,
  });
  if (!turnstile.ok) {
    if (turnstile.kind === "unavailable") {
      log("turnstile_unavailable", { site: site.slug, reason: turnstile.reason }, "error");
      throw new ApiError("unavailable", turnstile.reason);
    }
    throw new ApiError("verification_failed", turnstile.reason);
  }

  // 5. Per site, after Turnstile: only real visitors use up a site's allowance.
  if (!(await underLimit(services.limiters.site, `site:${site.siteId}`, log, "site"))) {
    throw new ApiError("rate_limited", "site_limit");
  }

  // 6. One transaction in the database. Its answer decides the number and whether it's a test.
  let result: unknown;
  try {
    result = await services.rpc.rpc(
      "submit_request",
      submitRequestArgs(parsed.data, { siteId: site.siteId, isTest: site.isTest }),
    );
  } catch (error) {
    if (error instanceof RpcError) throw fromDatabase(error);
    throw error;
  }
  const row = Array.isArray(result)
    ? (result[0] as Record<string, unknown> | undefined)
    : undefined;
  const number = row?.request_number;
  const isTest = row?.request_is_test;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 1) {
    throw new ApiError("unavailable", "no_number");
  }
  if (typeof isTest !== "boolean") throw new ApiError("unavailable", "no_test_flag");
  return { number, reference: requestReference({ type, number, isTest }) };
}

/** POST: the whole pipeline. Every answer to a registered origin carries its CORS header. */
export async function handleSubmission(
  request: Request,
  type: RequestType,
  services: FormsServices,
  lookup: SiteLookup,
  log: Logger,
): Promise<Response> {
  const started = services.now();
  let resolved: Resolved;
  try {
    resolved = await resolveSite(request, type, services, lookup, log);
  } catch (error) {
    log("form_site_lookup_failed", { type, error: errorName(error) }, "error");
    return errorResponse(new ApiError("unavailable", "lookup_failed"));
  }
  if ("error" in resolved) {
    log(
      "form_refused",
      { type, reason: resolved.error.reason, status: resolved.error.status },
      "warn",
    );
    const response = errorResponse(resolved.error);
    // A registered site's own refusal (module off) is readable by its page; others get no CORS.
    if (resolved.origin !== undefined) {
      response.headers.set("Access-Control-Allow-Origin", resolved.origin);
    }
    response.headers.set("Vary", "Origin");
    return response;
  }

  const { origin, site } = resolved;
  let response: Response;
  try {
    const { number, reference } = await submit(request, type, services, site, log);
    log("form_submitted", {
      site: site.slug,
      type,
      test: reference.startsWith("TEST-"),
      ms: services.now() - started,
    });
    response = new Response(
      JSON.stringify({ number, reference, message: receivedMessage(reference) }),
      { status: 201, headers: { "Content-Type": "application/json; charset=utf-8" } },
    );
  } catch (caught) {
    // A refusal on purpose, or anything else (the database unreachable): a generic 503.
    const error =
      caught instanceof ApiError
        ? caught
        : new ApiError("unavailable", `error_${errorName(caught)}`);
    // invalid_db: the database refused what the schema accepted, so they disagree (a bug).
    log(
      "form_refused",
      { site: site.slug, type, reason: error.reason, status: error.status },
      error.status >= 500 || error.reason === "invalid_db" ? "error" : "warn",
    );
    response = errorResponse(error);
  }
  for (const [name, value] of corsHeaders(origin)) response.headers.set(name, value);
  return response;
}
