// Request path → object key relative to the release prefix (`sites/<slug>/<release>/`).
//
// The URL parser already collapses `..`, `%2e%2e` and `\`, but `%2f`, `%5c`, `%00` and `//` reach
// the Worker unchanged, and `%2e%2e%2f` only becomes `../` after decoding. So every segment is
// decoded here and rejected unless it is a plain name. The key is then built only from those
// names, under the validated prefix, so no request can name an object outside its release.

export type Resolution =
  /** `/`: redirect to the site's default locale. */
  | { kind: "root" }
  /** A page path without its trailing slash: redirect to `location`. */
  | { kind: "redirect"; location: string }
  /** An object to read. `key` is relative to the release prefix; `first` is its first segment. */
  | { kind: "file"; key: string; first: string }
  /** Not a path this router serves. */
  | { kind: "invalid"; first: string };

const MAX_PATH = 1024;
const HAS_EXTENSION = /\.[A-Za-z0-9]+$/;

/** A decoded slash, backslash or control character (NUL included) inside one segment. */
function hasForbiddenCharacter(segment: string): boolean {
  for (const char of segment) {
    const code = char.charCodeAt(0);
    if (char === "/" || char === "\\" || code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Decodes and validates one path segment; null if it is not a plain file or folder name. */
export function safeSegment(raw: string): string | null {
  let segment: string;
  try {
    segment = decodeURIComponent(raw);
  } catch (_malformed) {
    return null; // Malformed percent-encoding or UTF-8: answer 404, never guess.
  }
  if (segment === "" || segment === "." || segment === "..") return null;
  if (hasForbiddenCharacter(segment)) return null;
  if (segment.startsWith(".") && segment !== ".well-known") return null;
  return segment;
}

export function resolvePath(pathname: string): Resolution {
  const first = pathname.split("/")[1] ?? "";
  if (pathname === "/") return { kind: "root" };
  if (!pathname.startsWith("/") || pathname.length > MAX_PATH) return { kind: "invalid", first };

  const parts = pathname.slice(1).split("/");
  const trailingSlash = parts.at(-1) === "";
  if (trailingSlash) parts.pop();

  const segments: string[] = [];
  for (const raw of parts) {
    const segment = safeSegment(raw);
    if (segment === null) return { kind: "invalid", first };
    segments.push(segment);
  }

  const path = segments.join("/");
  const decodedFirst = segments[0] ?? "";
  if (trailingSlash) return { kind: "file", key: `${path}/index.html`, first: decodedFirst };
  const last = segments.at(-1) ?? "";
  if (HAS_EXTENSION.test(last)) return { kind: "file", key: path, first: decodedFirst };
  // The export writes `/en/about/index.html` (`trailingSlash: true`), so `/en/about` moves.
  return { kind: "redirect", location: `${pathname}/` };
}
