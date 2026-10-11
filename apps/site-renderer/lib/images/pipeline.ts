// Image variants for one build (plan §18.2 step 2): sharp turns each photo original into AVIF and
// JPEG widths (plan.ts), caches them by the original's content hash, and copies what this site
// uses into public/_img/. Node only: scripts/prepare.ts runs it before `next build`; pages never
// import it. Research: docs/research/2026-10-06-P1-10-images-lighthouse.md.
//
// Cache (the interface with P1-11, which syncs it with R2):
//   <cache>/v1/<sha256 of the original>/        write-once: built in a temp folder, then renamed
//     <width>.avif, <width>.jpg (or .webp)      the variants
//     meta.json                                  written last; lists every file with size and hash
//   <cache>/v1/<sha256>/og/<fx>-<fy>.jpg          Open Graph crops, one write-once file each
//
// Originals are untrusted bytes (owners upload them): the format comes from the content, only the
// JPEG, PNG, WebP and AVIF decoders are reachable, pixel counts are capped, EXIF orientation is
// applied and all metadata (GPS included) is dropped.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Snapshot } from "@alahillah/engine";
import sharp, { type Sharp } from "sharp";
import { z } from "zod";
import { contentRoutes, publishedLocales } from "../routes.ts";
import type { ImageEntry, ImageManifest, Variant } from "./manifest.ts";
import {
  coverWindow,
  ENCODE,
  fallbackFormat,
  focalKey,
  MEDIA_TYPE,
  OG,
  OG_MIN_SOURCE_WIDTH,
  planWidths,
  publicFolder,
  SPEC_VERSION,
  variantFile,
  type Format,
} from "./plan.ts";
import { placeholderName, previewPhoto, referencedPhotoIds } from "./references.ts";

// AVIF bytes depend on the thread count; a fixed count keeps laptops and CI alike.
sharp.concurrency(2);
// Only the four photo decoders are reachable (no SVG, GIF, TIFF, PDF… from an upload).
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({
  operation: [
    "VipsForeignLoadJpegBuffer",
    "VipsForeignLoadPngBuffer",
    "VipsForeignLoadWebpBuffer",
    "VipsForeignLoadHeifBuffer",
  ],
});

const LIMITS = { limitInputPixels: 100_000_000, failOn: "warning" } as const;
const TIMEOUT = { seconds: 120 };
const PHOTO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ORIGINAL = /^([0-9a-f-]{36})\.(jpe?g|png|webp|avif)$/;

export class ImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageError";
  }
}

export type CachedFile = {
  file: string;
  type: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
};
export type PhotoMeta = {
  spec: string;
  sha256: string;
  format: "jpeg" | "png" | "webp" | "avif";
  width: number;
  height: number;
  hasAlpha: boolean;
  variants: CachedFile[];
};

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

/** Checks an original and returns its size after EXIF orientation. Never trusts names or the DB. */
export async function inspect(bytes: Buffer) {
  const meta = await sharp(bytes, LIMITS).metadata();
  // AVIF is reported as HEIF with AV1 compression; HEIC (HEVC) is not accepted.
  const format =
    meta.format === "heif"
      ? meta.compression === "av1" && meta.mediaType === "image/avif"
        ? "avif"
        : null
      : meta.format;
  if (format !== "jpeg" && format !== "png" && format !== "webp" && format !== "avif") {
    throw new ImageError(`unsupported image format: ${meta.format ?? "unknown"}`);
  }
  if ((meta.pages ?? 1) > 1)
    throw new ImageError("animated or multi-page images are not supported");
  const oriented = meta.autoOrient;
  const width = oriented.width;
  const height = oriented.height;
  if (!width || !height) throw new ImageError("image has no size");
  const hasAlpha = meta.hasAlpha ? !(await sharp(bytes, LIMITS).stats()).isOpaque : false;
  return { format, width, height, hasAlpha } as const;
}

function encoder(image: Sharp, format: Format): Sharp {
  if (format === "avif") return image.avif(ENCODE.avif);
  if (format === "webp") return image.webp(ENCODE.webp);
  return image.jpeg(ENCODE.jpeg);
}

const HEX64 = /^[0-9a-f]{64}$/;
const size = z.number().int().positive();

/**
 * meta.json as this pipeline writes it. The cache is shared through R2 (P1-11), so nothing in it
 * is trusted: file names are fixed patterns (no path can leave the folder), the original's hash
 * must be the one computed here, and every file must hash to what meta.json lists.
 */
const photoMetaSchema = z.strictObject({
  spec: z.literal(SPEC_VERSION),
  sha256: z.string().regex(HEX64),
  format: z.enum(["jpeg", "png", "webp", "avif"]),
  width: size,
  height: size,
  hasAlpha: z.boolean(),
  variants: z
    .array(
      z.strictObject({
        file: z.string().regex(/^[0-9]{1,4}\.(?:avif|jpg|webp)$/),
        type: z.enum([MEDIA_TYPE.avif, MEDIA_TYPE.jpeg, MEDIA_TYPE.webp]),
        width: size,
        height: size,
        bytes: size,
        sha256: z.string().regex(HEX64),
      }),
    )
    .min(1),
});

/** A plain file (never a link) whose bytes hash to `expected`. */
function fileMatches(path: string, expected: string): boolean {
  if (!existsSync(path) || !lstatSync(path).isFile()) return false;
  return sha256(readFileSync(path)) === expected;
}

/**
 * The cached variants of the original with this hash, or null to rebuild them: a folder without
 * a valid meta.json (half written, another spec, or tampered with) is never used.
 */
function readCached(folder: string, hash: string): PhotoMeta | null {
  const metaFile = join(folder, "meta.json");
  if (!existsSync(metaFile) || !lstatSync(metaFile).isFile()) return null;
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(metaFile, "utf8"));
  } catch {
    return null; // not JSON: rebuilt below
  }
  const parsed = photoMetaSchema.safeParse(json);
  if (!parsed.success || parsed.data.sha256 !== hash) return null;
  for (const variant of parsed.data.variants) {
    if (!fileMatches(join(folder, variant.file), variant.sha256)) return null;
  }
  return parsed.data;
}

/** The variants of one original, from the cache or made now (into the cache). */
export async function ensureVariants(bytes: Buffer, cacheDir: string): Promise<PhotoMeta> {
  const hash = sha256(bytes);
  const folder = join(cacheDir, SPEC_VERSION, hash);
  const cached = readCached(folder, hash);
  if (cached) return cached;

  const info = await inspect(bytes);
  const fallback = fallbackFormat(info.hasAlpha);
  const temp = join(cacheDir, SPEC_VERSION, `.tmp-${hash}-${process.pid}`);
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const variants: CachedFile[] = [];
  for (const width of planWidths(info.width)) {
    for (const format of ["avif", fallback] as const) {
      const out = await encoder(
        sharp(bytes, LIMITS)
          .autoOrient()
          .resize({ width, withoutEnlargement: true })
          .timeout(TIMEOUT),
        format,
      ).toBuffer({ resolveWithObject: true });
      const file = variantFile(width, format);
      writeFileSync(join(temp, file), out.data);
      variants.push({
        file,
        type: MEDIA_TYPE[format],
        width: out.info.width,
        height: out.info.height,
        bytes: out.data.length,
        sha256: sha256(out.data),
      });
    }
  }
  const meta: PhotoMeta = { spec: SPEC_VERSION, sha256: hash, ...info, variants };
  writeFileSync(join(temp, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);
  // Another build may have finished the same photo meanwhile (a shared cache): keep its folder.
  const finished = readCached(folder, hash);
  if (finished) {
    rmSync(temp, { recursive: true, force: true });
    return finished;
  }
  rmSync(folder, { recursive: true, force: true }); // incomplete or not valid (readCached)
  try {
    renameSync(temp, folder);
  } catch (error) {
    // Lost the race to another build between the check and the rename: use its folder.
    rmSync(temp, { recursive: true, force: true });
    const other = readCached(folder, hash);
    if (other) return other;
    throw error;
  }
  return meta;
}

/** The 1200×630 preview crop around a focal point, from the cache or made now. */
export async function ensureOg(
  bytes: Buffer,
  meta: PhotoMeta,
  cacheDir: string,
  focal: { x: number; y: number },
): Promise<string | null> {
  if (meta.width < OG_MIN_SOURCE_WIDTH) return null;
  // The original's computed hash (ensureVariants checked meta.sha256 equals it) names the folder.
  const file = join(cacheDir, SPEC_VERSION, sha256(bytes), "og", `${focalKey(focal)}.jpg`);
  if (await isPreview(file)) return file;
  const window = coverWindow(meta, OG, focal);
  let data: Buffer | null = null;
  for (const quality of OG.qualities) {
    data = await sharp(bytes, LIMITS)
      .autoOrient()
      .extract(window)
      .resize(OG.width, OG.height)
      .jpeg({ quality, mozjpeg: true })
      .timeout(TIMEOUT)
      .toBuffer();
    if (data.length <= OG.maxBytes) break;
  }
  if (!data) return null;
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}`;
  writeFileSync(temp, data);
  renameSync(temp, file);
  return file;
}

/** A cached preview is used only if it really is a 1200×630 JPEG file (else it is made again). */
async function isPreview(file: string): Promise<boolean> {
  if (!existsSync(file) || !lstatSync(file).isFile()) return false;
  try {
    const meta = await sharp(readFileSync(file), LIMITS).metadata();
    return meta.format === "jpeg" && meta.width === OG.width && meta.height === OG.height;
  } catch {
    return false; // not an image: made again
  }
}

/** Original files by photo id. Only plain files named `<uuid>.<image extension>`. */
function originals(photosDir: string | null): Map<string, string> {
  const found = new Map<string, string>();
  if (photosDir === null || !existsSync(photosDir)) return found;
  for (const name of readdirSync(photosDir)) {
    const match = ORIGINAL.exec(name);
    const path = join(photosDir, name);
    // Never follow a link: it could point outside the folder the workflow filled.
    if (match?.[1] && PHOTO_ID.test(match[1]) && lstatSync(path).isFile()) {
      if (found.has(match[1])) throw new ImageError(`two originals for photo ${match[1]}`);
      found.set(match[1], path);
    }
  }
  return found;
}

const PLACEHOLDER_SIZE = /<svg\b[^>]*\swidth="([0-9]+)"[^>]*\sheight="([0-9]+)"/;

/** A template placeholder SVG from @alahillah/sections, copied as is (our own file, no upload). */
function placeholder(name: string, publicDir: string): ImageEntry {
  let source: string;
  try {
    source = fileURLToPath(import.meta.resolve(`@alahillah/sections/placeholders/${name}.svg`));
  } catch {
    throw new ImageError(`unknown placeholder "${name}"`);
  }
  if (!existsSync(source)) throw new ImageError(`unknown placeholder "${name}"`);
  const size = PLACEHOLDER_SIZE.exec(readFileSync(source, "utf8"));
  if (!size?.[1] || !size[2]) throw new ImageError(`placeholder "${name}" has no size`);
  const target = join(publicDir, "placeholders", `${name}.svg`);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  return {
    width: Number(size[1]),
    height: Number(size[2]),
    src: `/placeholders/${name}.svg`,
    sources: [],
    og: {},
  };
}

/** Copies a cached file (named by this pipeline, under the hash computed here) into public/. */
function publish(hash: string, cacheDir: string, publicDir: string, file: string, as = file) {
  const target = join(publicDir, publicFolder(hash).slice(1), as);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(cacheDir, SPEC_VERSION, hash, file), target);
  return `${publicFolder(hash)}/${as}`;
}

export type ImageBuild = {
  snapshot: Snapshot;
  photosDir: string | null;
  cacheDir: string;
  /** The app's public/ folder. Its _img/ and placeholders/ are this build's alone (cleared first). */
  publicDir: string;
};

/** Makes every image the snapshot shows and returns the manifest the pages read. */
export async function buildImages(build: ImageBuild): Promise<ImageManifest & { made: number }> {
  const { snapshot, cacheDir, publicDir } = build;
  // Another site's images must never ship with this one.
  rmSync(join(publicDir, "_img"), { recursive: true, force: true });
  rmSync(join(publicDir, "placeholders"), { recursive: true, force: true });

  const files = originals(build.photosDir);
  const images: Record<string, ImageEntry> = {};
  const metas = new Map<string, { meta: PhotoMeta; bytes: Buffer; hash: string }>();
  let made = 0;
  for (const photoId of referencedPhotoIds(snapshot)) {
    const name = placeholderName(photoId);
    if (name !== null) {
      images[photoId] = placeholder(name, publicDir);
      continue;
    }
    const original = files.get(photoId);
    if (!original) {
      throw new ImageError(`photo ${photoId} is shown but its original is not in SITE_PHOTOS_DIR`);
    }
    const bytes = readFileSync(original);
    const hash = sha256(bytes);
    const before = existsSync(join(cacheDir, SPEC_VERSION, hash, "meta.json"));
    let meta: PhotoMeta;
    try {
      meta = await ensureVariants(bytes, cacheDir);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new ImageError(`photo ${photoId}: ${reason}`);
    }
    if (!before) made += 1;
    metas.set(photoId, { meta, bytes, hash });
    const variants = (type: string): Variant[] =>
      meta.variants
        .filter((variant) => variant.type === type)
        .map((variant) => ({
          width: variant.width,
          src: publish(hash, cacheDir, publicDir, variant.file),
        }));
    const fallbackType = MEDIA_TYPE[fallbackFormat(meta.hasAlpha)];
    const fallback = variants(fallbackType);
    const largest = fallback[fallback.length - 1];
    if (!largest) throw new ImageError(`photo ${photoId}: no variants`);
    images[photoId] = {
      width: meta.width,
      height: meta.height,
      src: largest.src,
      fallback: { type: fallbackType, variants: fallback },
      sources: [{ type: MEDIA_TYPE.avif, variants: variants(MEDIA_TYPE.avif) }],
      og: {},
    };
  }

  // Link previews: one crop per (photo, focal point) a page uses.
  for (const locale of publishedLocales(snapshot)) {
    for (const route of contentRoutes(snapshot, locale)) {
      const use = previewPhoto(snapshot, route);
      const source = use ? metas.get(use.photoId) : undefined;
      const entry = use ? images[use.photoId] : undefined;
      if (!use || !source || !entry) continue;
      const key = focalKey(use.focal);
      if (entry.og[key]) continue;
      const cached = await ensureOg(source.bytes, source.meta, cacheDir, use.focal);
      if (!cached) continue;
      entry.og[key] = {
        src: publish(source.hash, cacheDir, publicDir, `og/${key}.jpg`, `og-${key}.jpg`),
        width: OG.width,
        height: OG.height,
      };
    }
  }
  return { manifestVersion: 1, images, made };
}
