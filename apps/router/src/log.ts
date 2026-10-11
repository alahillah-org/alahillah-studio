// Structured logs for Workers Logs (P1-12). One JSON line per notable event. Invocation logs are
// off (wrangler.jsonc), so these lines are the router's only logs. Only the fields below can be
// logged: never a client IP, a cookie, a Referer, a query string or any other visitor data.

export type LogEvent =
  | "router_error"
  | "invalid_route"
  | "demo_secret_missing"
  | "unlock_rate_limited"
  | "rate_limit_failed"
  | "skew_fallback"
  | "forms_origin_invalid";

export type LogFields = {
  /** The site's hostname (a business domain, not personal data). */
  hostname?: string;
  slug?: string;
  release?: string;
  /** A path inside the release, never with its query string. */
  key?: string;
  /** An error's message, for router_error and rate_limit_failed. */
  error?: string;
};

export function log(level: "info" | "warn" | "error", event: LogEvent, fields: LogFields = {}) {
  const line = JSON.stringify({ event, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}
