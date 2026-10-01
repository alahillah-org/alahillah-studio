// Content types by file extension. The table wins over whatever the uploader stored: uploaders
// guess from the runner's MIME database, and with `X-Content-Type-Options: nosniff` a wrong type
// breaks scripts and styles. Text types carry a charset so Arabic text always decodes correctly.
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  // Next.js RSC payloads (`index.txt`, `__next.*.txt`); a static export accepts text/plain.
  txt: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  webmanifest: "application/manifest+json",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  ico: "image/x-icon",
  woff2: "font/woff2",
  woff: "font/woff",
  pdf: "application/pdf",
};

export const FALLBACK_TYPE = "application/octet-stream";

/** Type for an object key; `stored` (the uploader's value) only for unknown extensions. */
export function contentTypeFor(key: string, stored?: string): string {
  const extension = /\.([A-Za-z0-9]+)$/.exec(key)?.[1]?.toLowerCase();
  return (extension && TYPES[extension]) || stored || FALLBACK_TYPE;
}
