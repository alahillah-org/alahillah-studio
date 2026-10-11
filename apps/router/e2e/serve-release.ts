// Serves a site export through the real router Worker for the CSP browser tests (P1-12
// acceptance criterion 2), bound to 127.0.0.1:
//   node e2e/serve-release.ts <export directory> <port>
// The export is copied into the harness's local R2 as one release and 127.0.0.1 points at it, so
// every page, file and header reaches the browser exactly as the router would serve it.
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createTestHarness } from "wrangler";
import { SAMPLE_FORMS_API } from "./sample.ts";

type SeedEnv = {
  ROUTES: { put(key: string, value: string): Promise<void> };
  SITES: { put(key: string, value: Uint8Array): Promise<unknown> };
};

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}

const [exportDir, portText] = process.argv.slice(2);
if (!exportDir || !portText) throw new Error("usage: serve-release.ts <export dir> <port>");

const server = createTestHarness({
  root: fileURLToPath(new URL("..", import.meta.url)),
  workers: [
    {
      configPath: "./wrangler.jsonc",
      env: "dev",
      // The CSP must allow the api this export was built with; noindex is irrelevant here.
      vars: { FORCE_NOINDEX: "false", FORMS_API_ORIGIN: SAMPLE_FORMS_API },
    },
  ],
});
await server.listen();
const env = await server.getWorker<SeedEnv>().getEnv();
await env.ROUTES.put(
  "host:127.0.0.1",
  JSON.stringify({ slug: "sample", release: "e2e", mode: "live", defaultLocale: "en" }),
);
for (const file of files(exportDir)) {
  const key = relative(exportDir, file).split(sep).join("/");
  await env.SITES.put(`sites/sample/e2e/${key}`, readFileSync(file));
}

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers[name] = value;
  }
  const method = req.method ?? "GET";
  const response = await server.fetch(`http://127.0.0.1${req.url ?? "/"}`, {
    method,
    headers,
    redirect: "manual",
    ...(method === "GET" || method === "HEAD" ? {} : { body: Buffer.concat(chunks) }),
  });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(Number(portText), "127.0.0.1", () => {
  console.log(`router serving ${exportDir} on http://127.0.0.1:${portText}`);
});
