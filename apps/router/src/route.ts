// Hostname → live release. The KV value is written only by the release workflows, but it is
// still validated: a malformed slug or release must never widen the R2 prefix the router reads.
import { DEFAULT_LOCALE, isLocale, type Locale } from "@alahillah/i18n";
import { parsePasswordHash, type PasswordHash } from "./demo.ts";

/** `suspended` serves only the neutral "site unavailable" page (plan §19.2). */
export type Mode = "live" | "demo" | "suspended";

/** Demo-only settings (P0-04): when the link stops working, and an optional password. */
export type DemoGate = { expiresAt?: number; password?: PasswordHash & { stored: string } };

export type Route = {
  slug: string;
  release: string;
  mode: Mode;
  defaultLocale: Locale;
  /**
   * The release this one replaced (P1-12). Browsers still holding a page of it may ask for its
   * content-hashed `_next/static/` files, which the router then serves from that release.
   */
  previous?: string;
  demo?: DemoGate;
};

/** A non-canonical host (for example the apex) that only redirects to the canonical one. */
export type Redirect = { redirect: string };

export type Pointer = { kind: "site"; route: Route } | { kind: "redirect"; to: string };

/**
 * A demo expiry: a full ISO 8601 date-time with `Z` or an explicit offset, so "2026-10-15" or
 * "1" can never be read in a surprising time zone.
 */
const EXPIRES_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/** A hostname as stored in pointers: lower case, at least two labels, no port or path. */
export const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Same pattern as the snapshot's site slug (apps/site-renderer/lib/snapshot-schema.ts). */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Release ids: `YYYYMMDDTHHMMSSZ-<sha7>-<run_id>-<attempt>` in practice; no dots or slashes. */
export const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const MODES: readonly string[] = ["live", "demo", "suspended"] satisfies Mode[];

/** KV key for a hostname. */
export function routeKey(hostname: string): string {
  return `host:${normalizeHost(hostname)}`;
}

/** `URL.hostname` is already lower case without a port; also drop a trailing root dot. */
export function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "");
}

/** Returns the route, or null when the value is not a valid route. */
export function parseRoute(value: unknown): Route | null {
  if (typeof value !== "object" || value === null) return null;
  const { slug, release, mode, defaultLocale, previous, expiresAt, passwordHash, redirect } =
    value as Record<string, unknown>;
  if (redirect !== undefined) return null;
  if (typeof slug !== "string" || !SLUG.test(slug)) return null;
  if (typeof release !== "string" || !RELEASE.test(release)) return null;
  if (typeof mode !== "string" || !MODES.includes(mode)) return null;
  let locale: Locale = DEFAULT_LOCALE;
  if (defaultLocale !== undefined) {
    if (typeof defaultLocale !== "string" || !isLocale(defaultLocale)) return null;
    locale = defaultLocale;
  }
  const route: Route = { slug, release, mode: mode as Mode, defaultLocale: locale };
  if (previous !== undefined) {
    // Same rule as `release`: it becomes part of an R2 prefix the router reads.
    if (typeof previous !== "string" || !RELEASE.test(previous) || previous === release) {
      return null;
    }
    route.previous = previous;
  }
  if (expiresAt === undefined && passwordHash === undefined) return route;

  // Expiry and passwords exist for demos only; on a live pointer they are a mistake.
  if (mode !== "demo") return null;
  const demo: DemoGate = {};
  if (expiresAt !== undefined) {
    const ms =
      typeof expiresAt === "string" && EXPIRES_AT.test(expiresAt)
        ? Date.parse(expiresAt)
        : Number.NaN;
    if (!Number.isFinite(ms)) return null;
    demo.expiresAt = ms;
  }
  if (passwordHash !== undefined) {
    const parsed = parsePasswordHash(passwordHash);
    // parsePasswordHash only accepts strings; the typeof check narrows the type for TypeScript.
    if (!parsed || typeof passwordHash !== "string") return null;
    demo.password = { ...parsed, stored: passwordHash };
  }
  return { ...route, demo };
}

/** A site pointer or a redirect pointer; null when the value is neither. */
export function parsePointer(value: unknown): Pointer | null {
  if (typeof value === "object" && value !== null && "redirect" in value) {
    const { redirect, ...rest } = value as Record<string, unknown>;
    if (Object.keys(rest).length > 0) return null;
    if (typeof redirect !== "string" || !HOSTNAME.test(redirect)) return null;
    return { kind: "redirect", to: redirect };
  }
  const route = parseRoute(value);
  return route ? { kind: "site", route } : null;
}

/** R2 prefix of a release. Every object key the router reads starts with it. */
export function releasePrefix(route: Route): string {
  return `sites/${route.slug}/${route.release}/`;
}

/** R2 prefix of the replaced release, or null when the pointer names none. */
export function previousPrefix(route: Route): string | null {
  return route.previous === undefined ? null : `sites/${route.slug}/${route.previous}/`;
}
