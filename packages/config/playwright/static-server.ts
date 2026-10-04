// Serves a static export for e2e tests, bound to 127.0.0.1:
//   node static-server.ts <directory> <port>
// Next.js refuses `next start` for `output: "export"`, and this avoids an unpinned `npx serve`.
// `/en/about/` serves en/about/index.html (the export uses `trailingSlash: true`).
import { createReadStream, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { extname, join, normalize, resolve, sep } from "node:path";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false; // missing or unreadable: try the next candidate
  }
}

/** The file a URL path maps to inside `root`, or null. Never resolves outside `root`. */
export function resolveFile(root: string, urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0] ?? "");
  } catch {
    return null; // malformed percent-encoding
  }
  if (decoded.includes("\0")) return null;
  const base = resolve(root);
  const inside = (path: string) => path === base || path.startsWith(base + sep);
  const candidate = normalize(join(base, decoded));
  // Each option is checked, not just the candidate: for "/." the `.html` fallback of the root
  // itself would be <parent>/out.html.
  const options = [candidate, join(candidate, "index.html"), `${candidate}.html`];
  return options.find((path) => inside(path) && isFile(path)) ?? null;
}

export function createStaticServer(root: string): Server {
  return createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405, { allow: "GET, HEAD" }).end();
      return;
    }
    const file = resolveFile(root, request.url ?? "/");
    if (!file) {
      response.writeHead(404, { "content-type": TYPES[".txt"] }).end("Not found");
      return;
    }
    const type = TYPES[extname(file)] ?? "application/octet-stream";
    response.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    if (request.method === "HEAD") response.end();
    else createReadStream(file).pipe(response);
  });
}

if (import.meta.main) {
  const [directory, port] = process.argv.slice(2);
  if (!directory || !port || !/^\d+$/.test(port)) {
    console.error("Usage: node static-server.ts <directory> <port>");
    process.exit(2);
  }
  const server = createStaticServer(directory).listen(Number(port), "127.0.0.1", () => {
    console.log(`Serving ${resolve(directory)} on http://127.0.0.1:${port}/`);
  });
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => {
      server.close(() => process.exit(0));
      server.closeAllConnections(); // keep-alive connections would hold close() open
    });
  }
}
