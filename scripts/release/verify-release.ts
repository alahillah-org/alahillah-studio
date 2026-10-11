// Proves that a hostname serves a release byte for byte (acceptance criterion 3; P0-03 follow-up):
// every file in the release's completion marker is fetched through the router and its SHA-256
// compared with the marker's manifest, and every answer must name the release in `X-Release`.
// Run after wait-for-release.ts has seen the switch.
//
//   node scripts/release/verify-release.ts --host <hostname> --release <id> --marker <marker.json>
//
// Needs no credentials. Prints one JSON line; exits 1 on any mismatch.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { HOSTNAME, RELEASE } from "@alahillah/router/route";
import { z } from "zod";
import { manifestEntrySchema, type ManifestEntry } from "./manifest.ts";

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export const markerSchema = z.looseObject({
  slug: z.string(),
  release: z.string().regex(RELEASE),
  defaultLocale: z.enum(["en", "ar"]),
  manifest: z.array(manifestEntrySchema).min(1),
});
export type Marker = z.infer<typeof markerSchema>;

/** The URL path the router serves a file at: `<dir>/index.html` is the folder URL. */
export function urlPath(file: string): string {
  if (file === "index.html") return "/";
  if (file.endsWith("/index.html")) return `/${file.slice(0, -"index.html".length)}`;
  return `/${file}`;
}

/** Per-locale not-found pages are served with status 404 (P1-10); everything else with 200. */
function expectedStatus(file: string): number[] {
  return /^(en|ar)\/404\/index\.html$/.test(file) ? [200, 404] : [200];
}

export type Mismatch = { path: string; reason: string };

export async function verifyRelease(args: {
  fetch: Fetch;
  host: string;
  release: string;
  manifest: ManifestEntry[];
  concurrency?: number;
}): Promise<{ checked: number; mismatches: Mismatch[] }> {
  if (!HOSTNAME.test(args.host)) throw new Error("invalid host");
  if (!RELEASE.test(args.release)) throw new Error("invalid release id");
  const queue = [...args.manifest];
  const mismatches: Mismatch[] = [];
  let checked = 0;

  async function check(entry: ManifestEntry): Promise<void> {
    const url = `https://${args.host}${urlPath(entry.path).split("/").map(encodeURIComponent).join("/")}`;
    let lastError = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await args.fetch(url, { redirect: "manual" });
        const bytes = new Uint8Array(await res.arrayBuffer());
        checked++;
        if (!expectedStatus(entry.path).includes(res.status)) {
          mismatches.push({ path: entry.path, reason: `HTTP ${res.status}` });
        } else if (res.headers.get("x-release") !== args.release) {
          mismatches.push({
            path: entry.path,
            reason: `X-Release ${res.headers.get("x-release") ?? "-"}`,
          });
        } else if (createHash("sha256").update(bytes).digest("hex") !== entry.sha256) {
          mismatches.push({ path: entry.path, reason: `content differs (${bytes.length} bytes)` });
        }
        return;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
    }
    checked++;
    mismatches.push({ path: entry.path, reason: `request failed: ${lastError}` });
  }

  const workers = Array.from({ length: args.concurrency ?? 8 }, async () => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) await check(entry);
  });
  await Promise.all(workers);
  mismatches.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { checked, mismatches };
}

async function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      host: { type: "string" },
      release: { type: "string" },
      marker: { type: "string" },
    },
    strict: true,
  });
  if (!values.host || !values.release || !values.marker) {
    throw new Error("usage: verify-release.ts --host <host> --release <id> --marker <marker.json>");
  }
  const marker = markerSchema.parse(JSON.parse(readFileSync(values.marker, "utf8")));
  if (marker.release !== values.release) throw new Error("the marker is for another release");
  const result = await verifyRelease({
    fetch,
    host: values.host,
    release: values.release,
    manifest: marker.manifest,
  });
  console.log(JSON.stringify({ host: values.host, release: values.release, ...result }));
  if (result.mismatches.length > 0) {
    for (const m of result.mismatches.slice(0, 20))
      console.error(`::error::${m.path}: ${m.reason}`);
    process.exit(1);
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
