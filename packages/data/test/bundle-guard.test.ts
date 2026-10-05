// Acceptance criterion 6 (P1-04): the secret-key client can't be bundled into browser code.
// Builds a file that imports @alahillah/data/server with real Vite and the export conditions each
// consumer uses (docs/research/2026-10-05-P1-04-supabase-schema.md section 5):
//   * a browser build (portal; Next.js client bundles resolve "browser" too) gets the stub;
//   * a server build (SSR, Node) and a Workers build (wrangler: workerd, worker, browser) get the
//     real module. These are the positive controls: without them a broken build would pass;
//   * a browser build of the main entry (@alahillah/data) holds no secret-key client: a relative
//     import of src/server.ts inside the package would bypass the export conditions.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { describe, expect, it } from "vitest";

const usesServer = fileURLToPath(new URL("./fixtures/uses-server.ts", import.meta.url));
const usesMain = fileURLToPath(new URL("./fixtures/uses-main.ts", import.meta.url));
const REAL = "alahillah-server-client"; // SERVER_USER_AGENT, only in src/server.ts
const STUB = "is server-only"; // only in src/server.browser.ts

async function bundle(
  target: "browser" | "server" | "workers",
  entry: string = usesServer,
): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root: dirname(entry),
    ...(target === "workers" ? { resolve: { conditions: ["workerd", "worker", "browser"] } } : {}),
    build: {
      write: false,
      minify: false,
      ...(target === "server"
        ? { ssr: entry }
        : { lib: { entry, formats: ["es" as const], fileName: "out" } }),
      // Only our own code matters here.
      rolldownOptions: { external: [/^@supabase\//, /^zod/, /^@alahillah\/modules/] },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  return outputs
    .flatMap((output) => ("output" in output ? output.output : []))
    .map((file) => (file.type === "chunk" ? file.code : ""))
    .join("\n");
}

describe("@alahillah/data/server export conditions", () => {
  it("a browser bundle gets the stub that throws, never the secret-key client", async () => {
    const code = await bundle("browser");
    expect(code).toContain(STUB);
    expect(code).not.toContain(REAL);
  });

  it("a server bundle gets the real client (positive control)", async () => {
    const code = await bundle("server");
    expect(code).toContain(REAL);
    expect(code).not.toContain(STUB);
  });

  it("a Workers bundle gets the real client: workerd/worker win over browser", async () => {
    const code = await bundle("workers");
    expect(code).toContain(REAL);
    expect(code).not.toContain(STUB);
  });
}, 60_000);

describe("@alahillah/data (browser-safe entry)", () => {
  it("a browser bundle of everything it exports holds no secret-key client", async () => {
    const code = await bundle("browser", usesMain);
    expect(code).toContain("createBrowserClient");
    expect(code).not.toContain(REAL);
    expect(code).not.toContain(STUB);
  });
}, 60_000);
