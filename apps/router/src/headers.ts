// Response headers. A static export cannot set headers itself (`headers()` in next.config is
// ignored by `output: "export"`), so the router adds them to every response.
import type { Route } from "./route";

/**
 * Spike-level policy (P0-03). P1-12 finalises the CSP for forms (api Worker), Turnstile and maps,
 * and HSTS `includeSubDomains`/preload per customer domain. `'unsafe-inline'` scripts are needed
 * for the inline bootstrap scripts Next.js writes into static HTML (nonces need a server).
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export const NOINDEX = "noindex, nofollow";

/** Browser caching. The edge copy is keyed by release, so only the browser side varies. */
export function browserCacheControl(key: string): string {
  // Content-hashed build assets and image variants (P1-10: _img/<hash of the original>/…) never
  // change under the same name.
  if (key.startsWith("_next/static/") || key.startsWith("_img/")) {
    return "public, max-age=31536000, immutable";
  }
  // Pages and RSC payloads revalidate every time (cheap 304s), so a switch or rollback reaches
  // browsers as soon as KV does.
  if (key.endsWith(".html") || key.endsWith(".txt")) return "public, max-age=0, must-revalidate";
  // Unhashed files from public/ (placeholders, favicon, robots.txt, sitemap.xml).
  return "public, max-age=3600";
}

/**
 * Adds the security headers, and `X-Robots-Tag` unless the site is live: demos, unknown hosts and
 * broken routes must never be indexed (and robots.txt must not block them, or the header is
 * never seen). `X-Release` lets the release workflow and people see which release answered.
 */
export function withSiteHeaders(headers: Headers, route: Route | null): Headers {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  if (route?.mode !== "live") headers.set("X-Robots-Tag", NOINDEX);
  if (route) headers.set("X-Release", route.release);
  return headers;
}
