import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStaticServer, resolveFile } from "./static-server.ts";

let base: string;
let root: string;
let server: Server;
let port: number;

/** Raw request: the path is sent exactly as given (fetch would normalise `..`). */
function get(
  path: string,
  method = "GET",
): Promise<{ status: number; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (body += chunk));
      res.on("end", () =>
        resolve({ status: res.statusCode ?? 0, type: String(res.headers["content-type"]), body }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

beforeAll(async () => {
  base = mkdtempSync(join(tmpdir(), "static-server-"));
  root = join(base, "out");
  mkdirSync(join(root, "en", "about"), { recursive: true });
  writeFileSync(join(root, "en", "index.html"), "<h1>Home</h1>");
  writeFileSync(join(root, "en", "about", "index.html"), "<h1>About</h1>");
  writeFileSync(join(root, "logo.svg"), "<svg/>");
  writeFileSync(join(base, "secret.txt"), "outside the export");
  // Next to the export folder: "/." would map to the root, and its ".html" fallback to this file.
  writeFileSync(join(base, "out.html"), "outside the export");
  server = createStaticServer(root);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(base, { recursive: true, force: true });
});

describe("static server", () => {
  it("serves directory index pages with an HTML content type", async () => {
    expect(await get("/en/")).toMatchObject({ status: 200, body: "<h1>Home</h1>" });
    const about = await get("/en/about/?utm=1");
    expect(about).toMatchObject({ status: 200, body: "<h1>About</h1>" });
    expect(about.type).toBe("text/html; charset=utf-8");
    expect((await get("/logo.svg")).type).toBe("image/svg+xml");
  });

  it("answers 404 for unknown paths and 405 for writes", async () => {
    expect((await get("/fr/")).status).toBe(404);
    expect((await get("/en/", "POST")).status).toBe(405);
  });

  it.each([
    "/../secret.txt",
    "/en/../../secret.txt",
    "/%2e%2e/secret.txt",
    "/..%2fsecret.txt",
    "/.",
    "/en/..",
    "/%2e",
    "/en/%2e%2e",
  ])("never serves files outside the export: %s", async (path) => {
    const response = await get(path);
    expect(response.status).toBe(404);
    expect(response.body).not.toContain("outside the export");
  });

  it("rejects malformed encodings and NUL bytes", () => {
    expect(resolveFile(root, "/%E0%A4%A")).toBeNull();
    expect(resolveFile(root, "/en/%00")).toBeNull();
  });
});
