// Site router Worker (plan §19.2, ADR-0003). Read-only: hostname → KV pointer → static files of
// that release in R2. P0-03 spike; P1-12 adds canonical-host redirects, suspended sites, demo
// expiry and passwords.
import { DEFAULT_LOCALE, isLocale, type Locale } from "@alahillah/i18n";
import { browserCacheControl, NOINDEX, withSiteHeaders } from "./headers";
import { builtInPage, type BuiltInPage } from "./pages";
import { resolvePath } from "./paths";
import { parseRoute, releasePrefix, routeKey, type Route } from "./route";
import { serveObject, type Served } from "./serve";

/** R2 rejects longer object keys; such paths can never exist, so they answer 404 (not 503). */
const MAX_KEY_BYTES = 1024;

/**
 * How long each data centre may keep the KV pointer. 30 s is the KV minimum, so a switch or
 * rollback is seen within about 30–60 s everywhere (measured in the P0-03 research note).
 * Not exported: workerd treats every export of the entry module as a handler.
 */
const ROUTE_CACHE_TTL = 30;

type Lookup = { route: Route } | { route: null; problem: "unknown-site" | "unavailable" };

async function lookupRoute(routes: KVNamespace, hostname: string): Promise<Lookup> {
  const value = await routes.get(routeKey(hostname), { type: "json", cacheTtl: ROUTE_CACHE_TTL });
  if (value === null) return { route: null, problem: "unknown-site" };
  const route = parseRoute(value);
  if (!route) {
    console.error(JSON.stringify({ event: "invalid_route", hostname }));
    return { route: null, problem: "unavailable" };
  }
  return { route };
}

function builtIn(
  page: BuiltInPage,
  status: number,
  route: Route | null,
  locale: Locale,
  head: boolean,
): Response {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  return new Response(head ? null : builtInPage(page, locale), {
    status,
    headers: withSiteHeaders(headers, route),
  });
}

function redirect(location: string, status: 302 | 308, route: Route): Response {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  return new Response(null, { status, headers: withSiteHeaders(headers, route) });
}

function finalize(served: Served, key: string, route: Route, status?: number): Response {
  const headers = new Headers(served.response.headers);
  const final = status ?? served.response.status;
  // Only real content (and its revalidation) may be cached by browsers; errors never.
  const cacheable = final === 200 || final === 206 || final === 304;
  headers.set("Cache-Control", cacheable ? browserCacheControl(key) : "no-store");
  headers.set("X-Cache", served.cache);
  return new Response(served.response.body, {
    status: final,
    headers: withSiteHeaders(headers, route),
  });
}

/** The release's own 404 page for the locale (`/<locale>/404/`), else the built-in one. */
async function notFound(
  env: Env,
  ctx: ExecutionContext,
  request: Request,
  route: Route,
  first: string,
): Promise<Response> {
  const locale = isLocale(first) ? first : route.defaultLocale;
  const key = `${locale}/404/index.html`;
  const served = await serveObject(env.SITES, ctx, request, releasePrefix(route) + key, false);
  if (served) return finalize(served, key, route, 404);
  return builtIn("notFound", 404, route, locale, request.method === "HEAD");
}

async function handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const head = request.method === "HEAD";
  if (request.method !== "GET" && !head) {
    const headers = new Headers({ Allow: "GET, HEAD", "Cache-Control": "no-store" });
    return new Response(null, { status: 405, headers: withSiteHeaders(headers, null) });
  }

  const url = new URL(request.url);
  const lookup = await lookupRoute(env.ROUTES, url.hostname);
  if (!lookup.route) {
    const status = lookup.problem === "unknown-site" ? 404 : 503;
    return builtIn(
      lookup.problem === "unknown-site" ? "unknownSite" : "unavailable",
      status,
      null,
      DEFAULT_LOCALE,
      head,
    );
  }
  const { route } = lookup;

  const resolved = resolvePath(url.pathname);
  switch (resolved.kind) {
    case "root":
      return redirect(`/${route.defaultLocale}/${url.search}`, 302, route);
    case "redirect":
      return redirect(resolved.location + url.search, 308, route);
    case "invalid":
      return notFound(env, ctx, request, route, resolved.first);
    case "file": {
      const objectKey = releasePrefix(route) + resolved.key;
      if (new TextEncoder().encode(objectKey).length > MAX_KEY_BYTES) {
        return notFound(env, ctx, request, route, resolved.first);
      }
      // A direct request for the not-found page is answered like any other miss: status 404.
      if (resolved.key === `${resolved.first}/404/index.html`) {
        return notFound(env, ctx, request, route, resolved.first);
      }
      const served = await serveObject(env.SITES, ctx, request, objectKey, true);
      if (!served) return notFound(env, ctx, request, route, resolved.first);
      return finalize(served, resolved.key, route);
    }
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    try {
      const response = await handle(request, env, ctx);
      // The development deployment only ever serves demos and spikes (ADR-0012): never let a
      // pointer that says "live" make one of its pages indexable.
      if (env.FORCE_NOINDEX === "true") response.headers.set("X-Robots-Tag", NOINDEX);
      return response;
    } catch (error) {
      // Never show a stack trace; log it for Workers Logs and answer with the neutral page.
      console.error(JSON.stringify({ event: "router_error", error: String(error) }));
      return builtIn("unavailable", 503, null, DEFAULT_LOCALE, request.method === "HEAD");
    }
  },
} satisfies ExportedHandler<Env>;
