// The file manifest of a release: every file's path, size and SHA-256 (P0-03 follow-up). The
// upload writes it into the completion marker; rollback and publish compare what the router serves
// against it (acceptance criterion 3: "byte-for-byte").
//
//   node scripts/release/manifest.ts <out-dir>      prints the manifest as JSON
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { z } from "zod";

export const manifestEntrySchema = z.strictObject({
  path: z.string().min(1),
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
});
export type ManifestEntry = z.infer<typeof manifestEntrySchema>;

/** Every regular file under `dir`, sorted by path (byte order). Symbolic links are refused. */
export function buildManifest(dir: string): ManifestEntry[] {
  const entries: ManifestEntry[] = [];
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const full = join(entry.parentPath, entry.name);
    const stat = lstatSync(full);
    if (stat.isSymbolicLink()) throw new Error(`${full} is a symbolic link`);
    if (!stat.isFile()) continue;
    const bytes = readFileSync(full);
    entries.push({
      path: relative(dir, full).split(sep).join("/"),
      size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
  }
  return entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

if (import.meta.main) {
  try {
    const dir = process.argv[2];
    if (!dir) throw new Error("usage: manifest.ts <out-dir>");
    console.log(JSON.stringify(buildManifest(dir)));
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
