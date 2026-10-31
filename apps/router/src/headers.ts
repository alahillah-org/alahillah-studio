// Response headers. A static export cannot set headers itself (`headers()` in next.config is
// ignored by `output: "export"`), so the router adds them to every response.
// Policy and sources: docs/research/2026-10-11-P1-12-router-worker.md section 3.
import type { Route } from "./route";

/** Turnstile's documented CSP needs: script-src and frame-src (P1-10 forms). */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

/** The click-to-load map embed (hours-contact-map section). Its tiles load inside the frame. */
export const MAP_EMBED_ORIGIN = "https://www.openstreetmap.org";

/**
 * CSP of a site page. `'unsafe-inline'` scripts are needed for the inline bootstrap scripts
 * Next.js writes into static HTML: nonces need a server, and Next's hash option covers only
 * external files (research section 3). `formsApiOrigin` is the api Worker the release's forms
 * post to with fetch(); null leaves forms blocked rather than opening connect-src wider.
 */
export function siteCsp(formsApiOrigin: string | null): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${TURNSTILE_ORIGIN}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    formsApiOrigin ? `connect-src 'self' ${formsApiOrigin}` : "connect-src 'self'",
    `frame-src ${TURNSTILE_ORIGIN} ${MAP_EMBED_ORIGIN}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

/** sha256 of pages.ts PAGE_STYLE, base64 (checked by a unit test). */
export const PAGE_STYLE_HASH = "sha256-4XWW+FZ2JTTtMlb70QKl6PZU/Dvg+s2Uup0MKU6TG5c=";

/**
 * CSP of the router's own pages (404, 410, 503, the demo password form) and of redirects:
 * nothing but their one stylesheet and the unlock form posting to this host.
 */
export const PAGE_CSP = [
  "default-src 'none'",
  `style-src '${PAGE_STYLE_HASH}'`,
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * The forms API origin from the deployment's FORMS_API_ORIGIN var: an https origin with no path
 * or port, or null when it is missing or malformed (forms then fail closed on CSP, and it is logged).
 */
export function formsApiOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    // Same rule as the renderer's PUBLIC_FORMS_API_URL: https, no path, no port.
    if (url.protocol !== "https:" || url.port !== "" || url.origin !== value) return null;
    return url.origin;
  } catch (_notAUrl) {
    return null;
  }
}

/** One year for sites; a day for demos, so the preview domain is never pinned for long. */
export const HSTS_LIVE = "max-age=31536000";
export const HSTS_DEMO = "max-age=86400";

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

export const NOINDEX = "noindex, nofollow";

/**
 * The dev deployment forces noindex and a short HSTS on every host (ADR-0012), except the hosts
 * listed in SERVED_FROM_DEV_HOSTS (comma-separated): a site's own domains served from dev before
 * the launch gate (ADR-0020), whose pointer decides, as in production. Fails closed: any other
 * host, including workers.dev and any unlisted custom hostname, is forced.
 */
export function devForcesNoindex(
  hostname: string,
  servedFromDevHosts: string | undefined,
): boolean {
  const listed = (servedFromDevHosts ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host !== "");
  return !listed.includes(hostname);
}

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

export type HeaderOptions = {
  /** The CSP to send; the strict built-in page policy unless a site file is served. */
  csp?: string;
  /** A canonical-host redirect is neither a site page nor a demo: no X-Robots-Tag. */
  indexable?: boolean;
};

/**
 * Adds the security headers, and `X-Robots-Tag` unless the site is live: demos, suspended and
 * unknown hosts and broken routes must never be indexed (and robots.txt must not block them, or
 * the header is never seen). `X-Release` lets the release workflow and people see which release
 * answered; it is an opaque id (kept on live sites, P1-12 decision).
 */
export function withSiteHeaders(
  headers: Headers,
  route: Route | null,
  options: HeaderOptions = {},
): Headers {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  headers.set("Content-Security-Policy", options.csp ?? PAGE_CSP);
  headers.set("Strict-Transport-Security", route?.mode === "demo" ? HSTS_DEMO : HSTS_LIVE);
  if (route?.mode !== "live" && !options.indexable) headers.set("X-Robots-Tag", NOINDEX);
  if (route) headers.set("X-Release", route.release);
  return headers;
}
