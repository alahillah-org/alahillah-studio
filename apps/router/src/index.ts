// Site router Worker (plan §19.2, ADR-0003). Read-only: hostname → KV pointer → static files of
// that release in R2. P0-03 spike; P0-04 adds canonical-host redirects, demo expiry and demo
// passwords; P1-12 adds suspended sites, the version-skew fallback, the final security headers,
// a rate limit on the demo unlock and structured logs.
import { DEFAULT_LOCALE, isLocale, type Locale } from "@alahillah/i18n";
import {
  isExpired,
  readCookie,
  safeReturnPath,
  setCookieHeader,
  signCookie,
  UNLOCK_PATH,
  usableSecret,
  verifyCookie,
  verifyPassword,
  type CookieScope,
} from "./demo";
import {
  browserCacheControl,
  devForcesNoindex,
  formsApiOrigin,
  HSTS_DEMO,
  NOINDEX,
  siteCsp,
  withSiteHeaders,
} from "./headers";
import { log } from "./log";
import { unlockAllowed } from "./unlock-limit";
import { builtInPage, passwordPage, type BuiltInPage } from "./pages";
import { resolvePath } from "./paths";
import {
  normalizeHost,
  parsePointer,
  previousPrefix,
  releasePrefix,
  routeKey,
  type Pointer,
  type Route,
} from "./route";
import { serveObject, type Served } from "./serve";

/** R2 rejects longer object keys; such paths can never exist, so they answer 404 (not 503). */
const MAX_KEY_BYTES = 1024;

/**
 * How long each data centre may keep the KV pointer. 30 s is the KV minimum, so a switch or
 * rollback is seen within about 30–60 s everywhere (measured in the P0-03 research note).
 * Not exported: workerd treats every export of the entry module as a handler.
 */
const ROUTE_CACHE_TTL = 30;

/** Longest password the unlock form accepts; PBKDF2 cost grows with the input. */
const MAX_PASSWORD_LENGTH = 256;

/** Largest unlock form body read; the form has two short fields. */
const MAX_UNLOCK_BODY_BYTES = 4096;

/** How long a rate-limited visitor waits; the bindings count per 60 s (wrangler.jsonc). */
const UNLOCK_RETRY_AFTER_S = 60;

/** How long a visitor (or crawler) should wait before asking a suspended site again. */
const SUSPENDED_RETRY_AFTER_S = 3600;

/** Where content-hashed build files live; only these may come from the previous release. */
const SKEW_SAFE_PREFIX = "_next/static/";

type Lookup = { pointer: Pointer } | { pointer: null; problem: "unknown-site" | "unavailable" };

async function lookupPointer(routes: KVNamespace, hostname: string): Promise<Lookup> {
  const value = await routes.get(routeKey(hostname), { type: "json", cacheTtl: ROUTE_CACHE_TTL });
  if (value === null) return { pointer: null, problem: "unknown-site" };
  const pointer = parsePointer(value);
  if (!pointer) {
    log("error", "invalid_route", { hostname });
    return { pointer: null, problem: "unavailable" };
  }
  return { pointer };
}

function builtIn(
  page: BuiltInPage,
  status: number,
  route: Route | null,
  locale: Locale,
  head: boolean,
  retryAfter?: number,
): Response {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  if (retryAfter !== undefined) headers.set("Retry-After", String(retryAfter));
  return new Response(head ? null : builtInPage(page, locale), {
    status,
    headers: withSiteHeaders(headers, route),
  });
}

function redirect(location: string, status: 302 | 308, route: Route): Response {
  const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
  return new Response(null, { status, headers: withSiteHeaders(headers, route) });
}

function finalize(served: Served, key: string, route: Route, env: Env, status?: number): Response {
  const headers = new Headers(served.response.headers);
  const final = status ?? served.response.status;
  // Only real content (and its revalidation) may be cached by browsers; errors never.
  const cacheable = final === 200 || final === 206 || final === 304;
  // A password-protected demo's files must never sit in a shared cache (no Vary: Cookie).
  const control = cacheable ? browserCacheControl(key) : "no-store";
  headers.set(
    "Cache-Control",
    route.demo?.password ? control.replace(/^public\b/, "private") : control,
  );
  headers.set("X-Cache", served.cache);
  return new Response(served.response.body, {
    status: final,
    headers: withSiteHeaders(headers, route, { csp: siteCsp(siteFormsOrigin(env)) }),
  });
}

/** Set once a bad FORMS_API_ORIGIN was logged in this isolate: once, not on every file. */
let formsOriginReported = false;

/** The deployment's forms API origin; a bad value is logged and leaves forms blocked by CSP. */
function siteFormsOrigin(env: Env): string | null {
  const origin = formsApiOrigin(env.FORMS_API_ORIGIN);
  if (origin === null && !formsOriginReported) {
    formsOriginReported = true;
    log("error", "forms_origin_invalid");
  }
  return origin;
}

/**
 * The non-canonical host (for example the apex) answers 301 to the same path on the canonical
 * host. The browser may cache it for a day, not forever, so a mistake can be corrected.
 */
function canonicalRedirect(to: string, url: URL): Response {
  const headers = new Headers({
    Location: `https://${to}${url.pathname}${url.search}`,
    "Cache-Control": "public, max-age=86400",
  });
  return new Response(null, {
    status: 301,
    headers: withSiteHeaders(headers, null, { indexable: true }),
  });
}

/** The locale named by a path's first segment, else the site's default. */
function localeOfPath(pathname: string, route: Route): Locale {
  const first = pathname.split("/")[1] ?? "";
  return isLocale(first) ? first : route.defaultLocale;
}

function localeOf(url: URL, route: Route): Locale {
  return localeOfPath(url.pathname, route);
}

function passwordForm(
  route: Route,
  locale: Locale,
  returnTo: string,
  status: 200 | 403 | 429,
  head: boolean,
): Response {
  const headers = new Headers({
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  if (status === 429) headers.set("Retry-After", String(UNLOCK_RETRY_AFTER_S));
  const error = status === 403 ? "wrong" : status === 429 ? "tooMany" : null;
  const body = passwordPage(locale, { action: UNLOCK_PATH, returnTo, error });
  return new Response(head ? null : body, { status, headers: withSiteHeaders(headers, route) });
}

/**
 * The body as text, or null when it is larger than `max` bytes. Checks a declared length first,
 * then counts while streaming, so an undeclared (chunked) body cannot be large either.
 */
async function readCappedText(request: Request, max: number): Promise<string | null> {
  const declared = request.headers.get("Content-Length");
  if (declared !== null && !(Number(declared) <= max)) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/** True only when the request's Origin is this host (the unlock form posts to its own host). */
function sameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get("Origin");
  if (origin === null) return false;
  try {
    return new URL(origin).host === url.host;
  } catch (_notAUrl) {
    return false; // "null" or garbage: refuse.
  }
}

async function unlock(
  request: Request,
  env: Env,
  url: URL,
  route: Route,
  locale: Locale,
  secret: string,
  scope: CookieScope,
  stored: NonNullable<NonNullable<Route["demo"]>["password"]>,
): Promise<Response> {
  // SameSite=Lax still allows a cross-site top-level POST, so check Origin as well.
  if (!sameOrigin(request, url)) return passwordForm(route, locale, "/", 403, false);
  const limits = { client: env.UNLOCK_LIMIT, host: env.UNLOCK_HOST_LIMIT };
  // The body is deliberately left unread here, so the form comes back without its return path.
  if (!(await unlockAllowed(limits, scope.host, request.headers.get("CF-Connecting-IP")))) {
    return passwordForm(route, locale, "/", 429, false);
  }
  // The form is application/x-www-form-urlencoded with two short fields; refuse anything large.
  const body = await readCappedText(request, MAX_UNLOCK_BODY_BYTES);
  if (body === null) return passwordForm(route, locale, "/", 403, false);
  const form = new URLSearchParams(body);
  const returnTo = safeReturnPath(form.get("return_to"));
  // Show the form again in the language of the page the visitor came from.
  const returnLocale = localeOfPath(returnTo, route);
  const password = form.get("password");
  const valid =
    typeof password === "string" &&
    password.length > 0 &&
    password.length <= MAX_PASSWORD_LENGTH &&
    (await verifyPassword(password, stored));
  if (!valid) return passwordForm(route, returnLocale, returnTo, 403, false);

  const headers = new Headers({
    Location: returnTo,
    "Cache-Control": "no-store",
    "Set-Cookie": setCookieHeader(await signCookie(secret, scope, Date.now())),
  });
  return new Response(null, { status: 303, headers: withSiteHeaders(headers, route) });
}

/**
 * Demo checks before any file is served (plan §19.3): an expired demo answers 410, a password
 * protected one answers the form until a valid cookie is presented. Null means "serve the site".
 */
async function demoGate(
  request: Request,
  env: Env,
  url: URL,
  route: Route,
  isUnlock: boolean,
  head: boolean,
): Promise<Response | null> {
  const demo = route.demo;
  if (!demo) return null;
  const locale = localeOf(url, route);
  if (demo.expiresAt !== undefined && isExpired(demo.expiresAt, Date.now())) {
    return builtIn("expired", 410, route, locale, head);
  }
  if (!demo.password) return null;

  const secret = usableSecret(env.DEMO_COOKIE_SECRET);
  if (secret === null) {
    // Fail closed: without a strong signing secret no visitor can be let in safely.
    log("error", "demo_secret_missing", { hostname: url.hostname });
    return builtIn("unavailable", 503, route, locale, head);
  }
  const scope: CookieScope = {
    host: normalizeHost(url.hostname),
    slug: route.slug,
    passwordSalt: demo.password.salt,
  };
  if (isUnlock) return unlock(request, env, url, route, locale, secret, scope, demo.password);

  const cookie = readCookie(request.headers.get("Cookie"));
  if (cookie !== null && (await verifyCookie(secret, cookie, scope, Date.now()))) return null;
  return passwordForm(route, locale, safeReturnPath(url.pathname + url.search), 200, head);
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
  if (served) return finalize(served, key, route, env, 404);
  return builtIn("notFound", 404, route, locale, request.method === "HEAD");
}

/**
 * Version skew (P1-12): a browser still showing a page of the replaced release asks for that
 * release's build files, which the new release doesn't have. Only content-hashed
 * `_next/static/` files are looked up there: the same name is the same bytes, so the old page
 * gets exactly what it expects. Pages, payloads and images always come from the live release.
 * A hit is cached under the previous release's own key; a miss stays a plain 404.
 */
async function fromPreviousRelease(
  env: Env,
  ctx: ExecutionContext,
  request: Request,
  route: Route,
  key: string,
): Promise<Served | null> {
  const prefix = previousPrefix(route);
  if (prefix === null || !key.startsWith(SKEW_SAFE_PREFIX)) return null;
  const objectKey = prefix + key;
  if (new TextEncoder().encode(objectKey).length > MAX_KEY_BYTES) return null;
  const served = await serveObject(env.SITES, ctx, request, objectKey, true);
  if (served) {
    log("info", "skew_fallback", { slug: route.slug, release: route.previous ?? "", key });
  }
  return served;
}

async function handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const head = request.method === "HEAD";
  const url = new URL(request.url);
  const isUnlock = request.method === "POST" && url.pathname === UNLOCK_PATH;
  if (request.method !== "GET" && !head && !isUnlock) {
    const headers = new Headers({ Allow: "GET, HEAD", "Cache-Control": "no-store" });
    return new Response(null, { status: 405, headers: withSiteHeaders(headers, null) });
  }

  const lookup = await lookupPointer(env.ROUTES, url.hostname);
  if (!lookup.pointer) {
    const status = lookup.problem === "unknown-site" ? 404 : 503;
    return builtIn(
      lookup.problem === "unknown-site" ? "unknownSite" : "unavailable",
      status,
      null,
      DEFAULT_LOCALE,
      head,
    );
  }
  if (lookup.pointer.kind === "redirect") return canonicalRedirect(lookup.pointer.to, url);
  const { route } = lookup.pointer;
  // A suspended site shows only the neutral bilingual page, on every path (plan §19.2).
  if (route.mode === "suspended") {
    return builtIn("suspended", 503, route, localeOf(url, route), head, SUSPENDED_RETRY_AFTER_S);
  }

  const gate = await demoGate(request, env, url, route, isUnlock, head);
  if (gate) return gate;
  // An unlock POST on a site without a password has nothing to unlock.
  if (isUnlock) return builtIn("notFound", 404, route, localeOf(url, route), false);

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
      const current = await serveObject(env.SITES, ctx, request, objectKey, true);
      if (current) return finalize(current, resolved.key, route, env);
      const previous = await fromPreviousRelease(env, ctx, request, route, resolved.key);
      if (!previous) return notFound(env, ctx, request, route, resolved.first);
      const response = finalize(previous, resolved.key, route, env);
      // X-Release names the live release; this file's bytes came from the replaced one.
      response.headers.set("X-Release-Fallback", route.previous ?? "");
      return response;
    }
  }
}

async function respond(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  try {
    return await handle(request, env, ctx);
  } catch (error) {
    // Never show a stack trace; log it for Workers Logs and answer with the neutral page.
    log("error", "router_error", { error: String(error) });
    return builtIn("unavailable", 503, null, DEFAULT_LOCALE, request.method === "HEAD");
  }
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const response = await respond(request, env, ctx);
    // The development deployment serves demos and spikes (ADR-0012): never let a pointer that
    // says "live" make a preview-domain page indexable, and never pin HTTPS there for long.
    // Error pages included. A site's own custom hostname is the one exception (ADR-0020).
    if (
      env.FORCE_NOINDEX === "true" &&
      devForcesNoindex(normalizeHost(new URL(request.url).hostname), env.SERVED_FROM_DEV_HOSTS)
    ) {
      response.headers.set("X-Robots-Tag", NOINDEX);
      response.headers.set("Strict-Transport-Security", HSTS_DEMO);
    }
    return response;
  },
} satisfies ExportedHandler<Env>;
