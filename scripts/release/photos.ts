// Downloads the photo originals a release shows (plan §18.2 step 2), in the job that holds the
// Supabase key, so the build job (which decodes them) holds no secret.
//
//   node scripts/release/photos.ts --site-dir <dir>/sites/<slug> --catalog catalog.json \
//        --out-dir photos/ --hashes photo-hashes.txt [--dry-run]
//
// Which photos: every photo the catalog's services show, plus every uploaded photo the design's
// pages reference (`"photoId": "<uuid>"`; `placeholder:…` ids ship with the sections). The design
// is read as plain JSON: no code from the design commit runs here. Each original is saved as
// `<photo id>.<ext>` (the renderer's SITE_PHOTOS_DIR layout) and its SHA-256 is written to the
// hashes file, one per line, so the image cache can be pulled for exactly these photos.
//
// Environment: SUPABASE_URL, SUPABASE_SECRET_KEY (sent only as `apikey`).
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  catalogFileSchema,
  supabaseTarget,
  type CatalogPhoto,
  type SupabaseTarget,
} from "./supabase.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Same cap as the editors' upload limit, with room to spare (P1-08: 10 MB). */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/** Every uploaded photo id a value references, at any depth. */
export function photoIdsIn(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) photoIdsIn(item, found);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      if (key === "photoId" && typeof child === "string" && UUID.test(child)) found.add(child);
      else photoIdsIn(child, found);
    }
  }
  return found;
}

/** The uploaded photos a site's design files reference (site.json and every page). */
export function designPhotoIds(siteDir: string): Set<string> {
  const ids = photoIdsIn(JSON.parse(readFileSync(join(siteDir, "site.json"), "utf8")));
  for (const name of readdirSync(join(siteDir, "pages"))) {
    if (name.endsWith(".json")) {
      photoIdsIn(JSON.parse(readFileSync(join(siteDir, "pages", name), "utf8")), ids);
    }
  }
  return ids;
}

/**
 * The photos to download. A referenced photo that the company doesn't have (removed, or another
 * company's) stops the release: the page would show a broken image.
 */
export function neededPhotos(
  catalog: { services: { photo?: { id: string } }[]; photos: CatalogPhoto[] },
  designIds: Set<string>,
): CatalogPhoto[] {
  const wanted = new Set(designIds);
  for (const service of catalog.services) if (service.photo) wanted.add(service.photo.id);
  const byId = new Map(catalog.photos.map((photo) => [photo.id, photo]));
  const missing = [...wanted].filter((id) => !byId.has(id)).sort();
  if (missing.length > 0) {
    throw new Error(`the design references photos the company doesn't have: ${missing.join(", ")}`);
  }
  return [...wanted].sort().map((id) => byId.get(id) as CatalogPhoto);
}

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Downloads one original from the private `photos` bucket and checks its size and hash. */
export async function download(target: SupabaseTarget, photo: CatalogPhoto): Promise<Uint8Array> {
  const res = await target.fetch(
    `${target.url}/storage/v1/object/photos/${photo.storagePath.split("/").map(encodeURIComponent).join("/")}`,
    {
      headers: { apikey: target.key, "User-Agent": "alahillah-ci/release" },
      redirect: "error",
    },
  );
  if (!res.ok) throw new Error(`photo ${photo.id}: download failed (HTTP ${res.status})`);
  const length = Number(res.headers.get("content-length") ?? "0");
  if (length > MAX_PHOTO_BYTES)
    throw new Error(`photo ${photo.id} is larger than ${MAX_PHOTO_BYTES} bytes`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES)
    throw new Error(`photo ${photo.id} is larger than ${MAX_PHOTO_BYTES} bytes`);
  if (bytes.length === 0) throw new Error(`photo ${photo.id} is empty`);
  if (photo.sha256 !== null && sha256(bytes) !== photo.sha256) {
    throw new Error(`photo ${photo.id}: the downloaded bytes don't match the recorded SHA-256`);
  }
  return bytes;
}

/** `<id>.<ext>` from the storage path (validated by the catalog schema). */
export function fileName(photo: CatalogPhoto): string {
  const ext = photo.storagePath.slice(photo.storagePath.lastIndexOf(".") + 1);
  return `${photo.id}.${ext}`;
}

async function main(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      "site-dir": { type: "string" },
      catalog: { type: "string" },
      "out-dir": { type: "string" },
      hashes: { type: "string" },
      "dry-run": { type: "boolean", default: false },
    },
    strict: true,
  });
  const siteDir = values["site-dir"];
  const outDir = values["out-dir"];
  if (!siteDir || !values.catalog || !outDir || !values.hashes) {
    throw new Error("--site-dir, --catalog, --out-dir and --hashes are required");
  }
  const catalog = catalogFileSchema.parse(JSON.parse(readFileSync(values.catalog, "utf8")));
  const photos = neededPhotos(catalog, designPhotoIds(siteDir));
  mkdirSync(outDir, { recursive: true });
  if (values["dry-run"]) {
    console.log(JSON.stringify({ dryRun: true, photos: photos.map(fileName) }));
    writeFileSync(values.hashes, "");
    return;
  }
  const target = supabaseTarget(process.env);
  const hashes: string[] = [];
  let bytes = 0;
  for (const photo of photos) {
    const data = await download(target, photo);
    writeFileSync(join(outDir, fileName(photo)), data);
    hashes.push(sha256(data));
    bytes += data.length;
  }
  writeFileSync(
    values.hashes,
    hashes.length > 0 ? `${[...new Set(hashes)].sort().join("\n")}\n` : "",
  );
  console.log(JSON.stringify({ photos: photos.length, bytes }));
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
