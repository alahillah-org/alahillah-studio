// A form's Origin → the site it belongs to (plan §20.1 step 1). Never from the body: the site
// decides the company. Production hostnames come from sites.hostnames (mirrored at publish); on the
// dev deployment a demo host `<slug>.<preview domain>` is looked up by slug. Every submission to a
// deployment other than production is a test (security review M1, 2026-10-05): the dev project may
// hold no real personal data, and test rows are purged after 7 days and never mail a real owner.
// Answers (found or not) are cached per isolate for a minute, so a busy form costs one lookup a
// minute and a flood of made-up origins can't reach the database more than once each.
import type { Rpc } from "@alahillah/data/server";

export type FormSite = {
  siteId: string;
  slug: string;
  /** The hostname the form came from (the Origin's). Turnstile must have run on it. */
  hostname: string;
  /** The site's module switches (sites.modules). */
  modules: Record<string, unknown>;
  /** Turnstile widget group; demo hosts always use the preview widget. */
  turnstileGroup: string | null;
  /**
   * Demo host, a site still in demo mode, or any site on a non-production deployment: stored as a
   * test (the database forces it too for demo-mode sites).
   */
  isTest: boolean;
};

export type SiteLookup = {
  /** The Origin header's hostname, or null when the Origin is missing or not acceptable. */
  hostnameOf(origin: string | undefined): string | null;
  find(hostname: string): Promise<FormSite | null>;
};

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HOSTNAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const PREVIEW_TURNSTILE_GROUP = "preview";

const TTL_MS = 60_000;
const MAX_ENTRIES = 1000;

function parseRow(
  value: unknown,
  hostname: string,
  demo: boolean,
  allTests: boolean,
): FormSite | null {
  const row = Array.isArray(value) ? (value[0] as Record<string, unknown> | undefined) : undefined;
  if (row === undefined) return null;
  const { site_id: siteId, slug, mode, modules, turnstile_group: group } = row;
  if (typeof siteId !== "string" || !UUID.test(siteId) || typeof slug !== "string") return null;
  return {
    siteId,
    slug,
    hostname,
    modules:
      typeof modules === "object" && modules !== null && !Array.isArray(modules)
        ? (modules as Record<string, unknown>)
        : {},
    turnstileGroup: demo ? PREVIEW_TURNSTILE_GROUP : typeof group === "string" ? group : null,
    isTest: allTests || demo || mode !== "production",
  };
}

export function createSiteLookup(options: {
  rpc: Rpc;
  /** Demo host suffix (dev and local only), or null. */
  demoHostSuffix: string | null;
  /** Local `wrangler dev`: http origins and ports are accepted. */
  allowHttp: boolean;
  /** Every submission is a test (any deployment but production). */
  allTests: boolean;
  now: () => number;
  /** Shared across requests in one isolate (created once in the app). */
  cache: Map<string, { site: FormSite | null; expires: number }>;
}): SiteLookup {
  const { rpc, demoHostSuffix, allowHttp, allTests, now, cache } = options;

  function demoSlug(hostname: string): string | null {
    if (demoHostSuffix === null || !hostname.endsWith(`.${demoHostSuffix}`)) return null;
    const label = hostname.slice(0, -(demoHostSuffix.length + 1));
    // One level deep only: the preview certificate covers `<slug>.<domain>`, nothing deeper.
    return SLUG.test(label) && label.length <= 63 ? label : null;
  }

  return {
    hostnameOf(origin) {
      if (origin === undefined || origin === "" || origin === "null") return null;
      let url: URL;
      try {
        url = new URL(origin);
      } catch (_notAUrl) {
        return null;
      }
      // An Origin is scheme://host[:port] and nothing else.
      if (url.origin !== origin) return null;
      if (url.protocol !== "https:" && !(allowHttp && url.protocol === "http:")) return null;
      if (url.port !== "" && !allowHttp) return null;
      const hostname = url.hostname;
      // A site is never an IP address, and a DNS name has at most 253 characters (the database
      // refuses longer ones, so they would cost a failed lookup each).
      if (/^[0-9.]+$/.test(hostname) || hostname.length > 253) return null;
      return HOSTNAME.test(hostname) || demoSlug(hostname) !== null ? hostname : null;
    },

    async find(hostname) {
      const cached = cache.get(hostname);
      if (cached !== undefined && cached.expires > now()) return cached.site;

      const slug = demoSlug(hostname);
      const site = parseRow(
        slug === null
          ? await rpc.rpc("form_site", { p_hostname: hostname })
          : await rpc.rpc("form_site", { p_slug: slug }),
        hostname,
        slug !== null,
        allTests,
      );
      cache.delete(hostname);
      if (cache.size >= MAX_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(hostname, { site, expires: now() + TTL_MS });
      return site;
    },
  };
}
