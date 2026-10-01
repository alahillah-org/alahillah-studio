// Reads one object of a release from R2, through the Cache API of the data centre.
// The cache key is built from the full object key (`sites/<slug>/<release>/<path>`), so a new
// release never meets an old cached copy and a switch or rollback needs no purge.
//
// Revalidation uses the ETag only. R2's ETag is a hash of the content, so it is a correct
// validator across releases. Dates are not: after a rollback the older release has an older
// upload date, and an If-Modified-Since check would wrongly answer 304 to a browser that
// holds the newer page. So no Last-Modified is sent, and date conditionals are ignored.
import { contentTypeFor } from "./content-type";

/** Edge copy lifetime. It can be long because a release's files never change. */
const EDGE_CACHE_CONTROL = "public, max-age=86400";

/** Named cache for release files (keys are synthetic URLs, never a visitor's URL). */
const CACHE_NAME = "site-releases";

export type Served = { response: Response; cache: "HIT" | "MISS" | "BYPASS" };

export function cacheUrl(objectKey: string): string {
  return `https://router.cache/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
}

/** `Content-Range` for a partial read, or null when R2 returned the whole object. */
export function contentRange(range: R2Range | undefined, size: number): string | null {
  if (!range) return null;
  // R2 returns every key of the range object, some of them undefined, so read the values
  // rather than narrowing on which keys exist.
  const { offset, length, suffix } = range as { offset?: number; length?: number; suffix?: number };
  const wanted =
    typeof suffix === "number" ? Math.min(suffix, size) : (length ?? size - (offset ?? 0));
  const start = typeof suffix === "number" ? size - wanted : (offset ?? 0);
  // The docs allow fewer bytes than asked for, so never claim more than the object has.
  const count = Math.min(wanted, size - start);
  if (start === 0 && count === size) return null;
  return `bytes ${start}-${start + count - 1}/${size}`;
}

function objectHeaders(object: R2Object, key: string): Headers {
  const headers = new Headers();
  headers.set("Content-Type", contentTypeFor(key, object.httpMetadata?.contentType));
  headers.set("ETag", object.httpEtag);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Cache-Control", EDGE_CACHE_CONTROL);
  return headers;
}

/** R2 returns an object without a body when a precondition failed. */
function hasBody(object: R2ObjectBody | R2Object): object is R2ObjectBody {
  return "body" in object;
}

/** One byte range (`bytes=0-99`, `bytes=100-`, `bytes=-50`). Anything else is ignored. */
const SINGLE_BYTE_RANGE = /^bytes=(\d+-\d*|-\d+)$/;

/** True when the If-None-Match list names this ETag (or is `*`). */
function etagListed(header: string | null, etag: string): boolean {
  if (header === null) return false;
  const tags = header.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  return tags.includes("*") || tags.includes(etag);
}

/** Copies the named request headers that are present. */
function pick(request: Request, names: string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = request.headers.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

/**
 * Returns the object as a response (200, 206, 304 or 412), or null when it does not exist.
 * `conditional: false` ignores the request's conditional and range headers (used for 404 pages).
 */
export async function serveObject(
  bucket: R2Bucket,
  ctx: ExecutionContext,
  request: Request,
  objectKey: string,
  conditional: boolean,
): Promise<Served | null> {
  if (request.method === "HEAD") {
    const object = await bucket.head(objectKey);
    if (!object) return null;
    const headers = objectHeaders(object, objectKey);
    const notModified =
      conditional && etagListed(request.headers.get("if-none-match"), object.httpEtag);
    if (!notModified) headers.set("Content-Length", String(object.size));
    return {
      response: new Response(null, { status: notModified ? 304 : 200, headers }),
      cache: "BYPASS",
    };
  }

  // Only a single byte range is honoured, the same way on the cache and the R2 path; other
  // units or multiple ranges are ignored (RFC 9110 §14.2). R2 ignores If-Range, so a Range that
  // comes with If-Range is dropped too: the whole object is served.
  const rangeHeader = request.headers.get("range")?.trim() ?? "";
  const useRange =
    conditional && !request.headers.has("if-range") && SINGLE_BYTE_RANGE.test(rangeHeader);
  const cache = await caches.open(CACHE_NAME);
  // The cache cannot evaluate If-Match, so such (rare) requests go to R2.
  const useCache = !(conditional && request.headers.has("if-match"));
  if (useCache) {
    const keyHeaders = conditional
      ? pick(request, useRange ? ["if-none-match", "range"] : ["if-none-match"])
      : new Headers();
    const hit = await cache.match(new Request(cacheUrl(objectKey), { headers: keyHeaders }));
    if (hit) return { response: hit, cache: "HIT" };
  }

  // Passing `onlyIf` selects the overload that can return an object without a body.
  const range = useRange ? { range: pick(request, ["range"]) } : {};
  const object: R2ObjectBody | R2Object | null = conditional
    ? await bucket.get(objectKey, {
        onlyIf: pick(request, ["if-none-match", "if-match"]),
        ...range,
      })
    : await bucket.get(objectKey);
  if (!object) return null;
  const headers = objectHeaders(object, objectKey);

  if (!hasBody(object)) {
    // A precondition failed: a failed If-Match answers 412, a matching If-None-Match answers
    // 304 (RFC 9110 §13.1.2, If-Match is evaluated first, with strong comparison).
    const ifMatch = request.headers.get("if-match");
    const tags = ifMatch?.split(",").map((tag) => tag.trim()) ?? [];
    const matchFailed = ifMatch !== null && !tags.includes("*") && !tags.includes(object.httpEtag);
    const status = matchFailed ? 412 : 304;
    return { response: new Response(null, { status, headers }), cache: "MISS" };
  }

  const partial = contentRange(object.range, object.size);
  if (partial) {
    headers.set("Content-Range", partial);
    return { response: new Response(object.body, { status: 206, headers }), cache: "MISS" };
  }

  const response = new Response(object.body, { status: 200, headers });
  ctx.waitUntil(cache.put(new Request(cacheUrl(objectKey)), response.clone()));
  return { response, cache: "MISS" };
}
