// External links a button may open (P1-17; research note 2026-10-12 P1-17 §4). One rule for the
// section schema, the editor's field and the Checks panel, so they never disagree.

/** Long-standing safe URL length across browsers and CDNs. */
export const MAX_LINK_URL = 2000;

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * True for an address a public site may link to: `https:` only (no `http:`, `javascript:`,
 * `data:` or relative links), no user name or password, a public host name (not localhost or an
 * IP address), at most 2000 characters, and written the way browsers write it (no spaces, no
 * characters the URL parser would rewrite or drop).
 */
export function isSafeLinkUrl(value: unknown): value is string {
  if (typeof value !== "string" || value === "" || value.length > MAX_LINK_URL) return false;
  // Whitespace and control characters: browsers drop some of them, so the link differs from the text.
  // eslint-disable-next-line no-control-regex -- matching control characters is the point
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return false;
  // Null for anything that isn't an absolute URL (relative links included).
  const url = URL.parse(value);
  if (!url) return false;
  // Only the address as browsers write it (security review P1-17 L1): text the parser would rewrite
  // (`https:evil.com`, `https:\\evil.com`, `https://:@host`, zero-width or bidi characters, `%61`
  // in the host, upper case) could look different from where the link goes.
  if (url.href !== value && url.href !== `${value}/`) return false;
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  const host = url.hostname;
  if (host.startsWith("[") || IPV4.test(host)) return false;
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  return host.includes(".") && !host.endsWith(".");
}
