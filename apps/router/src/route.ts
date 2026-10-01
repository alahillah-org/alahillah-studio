// Hostname → live release. The KV value is written only by the release workflows, but it is
// still validated: a malformed slug or release must never widen the R2 prefix the router reads.
import { DEFAULT_LOCALE, isLocale, type Locale } from "@alahillah/i18n";

export type Mode = "live" | "demo";

export type Route = { slug: string; release: string; mode: Mode; defaultLocale: Locale };

/** Same pattern as the snapshot's site slug (apps/site-renderer/lib/snapshot-schema.ts). */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Release ids: `YYYYMMDDTHHMMSSZ-<sha7>-<run_id>-<attempt>` in practice; no dots or slashes. */
export const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const MODES: readonly string[] = ["live", "demo"] satisfies Mode[];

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
  const { slug, release, mode, defaultLocale } = value as Record<string, unknown>;
  if (typeof slug !== "string" || !SLUG.test(slug)) return null;
  if (typeof release !== "string" || !RELEASE.test(release)) return null;
  if (typeof mode !== "string" || !MODES.includes(mode)) return null;
  let locale: Locale = DEFAULT_LOCALE;
  if (defaultLocale !== undefined) {
    if (typeof defaultLocale !== "string" || !isLocale(defaultLocale)) return null;
    locale = defaultLocale;
  }
  return { slug, release, mode: mode as Mode, defaultLocale: locale };
}

/** R2 prefix of a release. Every object key the router reads starts with it. */
export function releasePrefix(route: Route): string {
  return `sites/${route.slug}/${route.release}/`;
}
