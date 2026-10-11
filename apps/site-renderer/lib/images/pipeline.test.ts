import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FIXTURE_PHOTOS, sampleSnapshot } from "../../test/fixture.ts";
import { buildImages, ensureOg, ensureVariants, ImageError, inspect } from "./pipeline.ts";

// AVIF encoding is CPU-bound: building the sample site's six photos takes about 4 s alone and
// longer while turbo runs every package's tests at once. That is work, not a hang.
const ENCODING = { timeout: 60_000 };

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "renderer-images-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A generated photo (sharp's create input needs no SVG or file decoder). */
function photo(width: number, height: number, alpha = false) {
  return sharp({
    create: {
      width,
      height,
      channels: alpha ? 4 : 3,
      background: alpha ? { r: 23, g: 59, b: 87, alpha: 0.5 } : { r: 23, g: 59, b: 87 },
    },
  });
}

describe("inspect", () => {
  it("reads the size after EXIF orientation: a sideways phone photo is portrait", async () => {
    const rotated = await photo(300, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    expect(await inspect(rotated)).toEqual({
      format: "jpeg",
      width: 200,
      height: 300,
      hasAlpha: false,
    });
  });

  it("takes the format from the bytes and refuses SVG and GIF uploads", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(inspect(svg)).rejects.toThrow();
    const gif = await photo(10, 10).gif().toBuffer();
    await expect(inspect(gif)).rejects.toThrow();
    const avif = await photo(64, 48).avif().toBuffer();
    expect((await inspect(avif)).format).toBe("avif");
  });

  it("tells real transparency from an unused alpha channel", async () => {
    expect((await inspect(await photo(20, 20, true).png().toBuffer())).hasAlpha).toBe(true);
    const opaque = await photo(20, 20).ensureAlpha(1).png().toBuffer();
    expect((await inspect(opaque)).hasAlpha).toBe(false);
  });
});

describe("ensureVariants", ENCODING, () => {
  it("makes AVIF and JPEG widths, upright, without metadata (GPS never ships)", async () => {
    const original = await photo(1600, 1000)
      .jpeg()
      .withExif({ IFD0: { Copyright: "owner" }, IFD3: { GPSLatitudeRef: "N" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const meta = await ensureVariants(original, dir);
    expect([meta.width, meta.height]).toEqual([1000, 1600]);
    expect(meta.variants.map((variant) => variant.file)).toEqual([
      "480.avif",
      "480.jpg",
      "768.avif",
      "768.jpg",
      "1000.avif",
      "1000.jpg",
    ]);
    const largest = await sharp(readFileSync(join(dir, "v1", meta.sha256, "1000.jpg"))).metadata();
    expect([largest.width, largest.height]).toEqual([1000, 1600]);
    expect(largest.exif).toBeUndefined();
    expect(largest.orientation).toBeUndefined();
  });

  it("gives a photo with transparency a WebP fallback", async () => {
    const meta = await ensureVariants(await photo(400, 200, true).png().toBuffer(), dir);
    expect(meta.variants.map((variant) => variant.type)).toEqual(["image/avif", "image/webp"]);
  });

  it("reuses the cache, and rebuilds a folder whose meta.json never got written", async () => {
    const original = await photo(500, 300).jpeg().toBuffer();
    const first = await ensureVariants(original, dir);
    const folder = join(dir, "v1", first.sha256);
    const written = statSync(join(folder, "500.avif")).mtimeMs;
    expect(await ensureVariants(original, dir)).toEqual(first);
    expect(statSync(join(folder, "500.avif")).mtimeMs).toBe(written);

    rmSync(join(folder, "meta.json"));
    writeFileSync(join(folder, "500.avif"), "half an upload");
    const rebuilt = await ensureVariants(original, dir);
    expect(readFileSync(join(folder, "500.avif")).length).toBe(
      rebuilt.variants.find((variant) => variant.file === "500.avif")?.bytes,
    );
  });

  it("never trusts a tampered cache: a path in meta.json can't publish another file", async () => {
    const original = await photo(500, 300).jpeg().toBuffer();
    const first = await ensureVariants(original, dir);
    const folder = join(dir, "v1", first.sha256);
    // A secret beside the cache, and a meta.json that points at it.
    writeFileSync(join(dir, "secret.txt"), "a private file on the build machine");
    writeFileSync(
      join(folder, "meta.json"),
      JSON.stringify({
        ...first,
        sha256: "a".repeat(20) + "/../../../secret",
        variants: [{ ...first.variants[0], file: "../../secret.txt" }],
      }),
    );
    const rebuilt = await ensureVariants(original, dir);
    expect(rebuilt.sha256).toBe(first.sha256);
    // Rebuilt from the original: the planted path and file are gone from meta.json.
    expect(rebuilt).toEqual(first);
    expect(readFileSync(join(folder, "meta.json"), "utf8")).not.toContain("secret");
  });

  it("rebuilds a cached variant whose bytes don't match meta.json", async () => {
    const original = await photo(500, 300).jpeg().toBuffer();
    const first = await ensureVariants(original, dir);
    const file = join(dir, "v1", first.sha256, "500.jpg");
    const real = readFileSync(file);
    // Same size, different bytes: a size check alone would accept it.
    const swapped = Buffer.from(real);
    swapped[swapped.length - 3] = (swapped[swapped.length - 3] ?? 0) ^ 0xff;
    writeFileSync(file, swapped);
    await ensureVariants(original, dir);
    expect(readFileSync(file).equals(real)).toBe(true);
  });

  it("makes a 1200×630 JPEG preview, and none from a photo narrower than 600 px", async () => {
    const original = await photo(2400, 1600).jpeg().toBuffer();
    const file = await ensureOg(original, await ensureVariants(original, dir), dir, {
      x: 0.5,
      y: 0.5,
    });
    if (file === null) throw new Error("expected a preview");
    const og = await sharp(readFileSync(file)).metadata();
    expect([og.format, og.width, og.height]).toEqual(["jpeg", 1200, 630]);
    // A cached preview that isn't a 1200×630 JPEG is made again.
    writeFileSync(file, "<html>not an image</html>");
    const again = await ensureOg(original, await ensureVariants(original, dir), dir, {
      x: 0.5,
      y: 0.5,
    });
    expect((await sharp(readFileSync(again ?? "")).metadata()).format).toBe("jpeg");
    const small = await photo(500, 400).jpeg().toBuffer();
    const smallMeta = await ensureVariants(small, dir);
    expect(await ensureOg(small, smallMeta, dir, { x: 0.5, y: 0.5 })).toBeNull();
  });
});

describe("buildImages", ENCODING, () => {
  const build = (photosDir: string) =>
    buildImages({
      snapshot: sampleSnapshot(),
      photosDir,
      cacheDir: join(dir, "cache"),
      publicDir: join(dir, "public"),
    });

  it("builds every photo the sample site shows, with previews, into this build's folders only", async () => {
    // A file from an earlier build of another site must not survive.
    mkdirSync(join(dir, "public", "_img", "other-site"), { recursive: true });
    writeFileSync(join(dir, "public", "_img", "other-site", "480.jpg"), "x");
    const manifest = await build(FIXTURE_PHOTOS);
    expect(existsSync(join(dir, "public", "_img", "other-site"))).toBe(false);
    expect(Object.keys(manifest.images)).toHaveLength(13);
    expect(manifest.made).toBe(6);
    const hero = manifest.images["6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"];
    expect(hero?.sources[0]?.type).toBe("image/avif");
    expect(Object.keys(hero?.og ?? {})).toContain("600-450");
    for (const entry of Object.values(manifest.images)) {
      for (const file of [entry.src, ...Object.values(entry.og).map((og) => og.src)]) {
        expect(existsSync(join(dir, "public", file)), file).toBe(true);
      }
    }
    expect(readdirSync(join(dir, "public", "placeholders")).sort()).toEqual([
      "about.svg",
      "gallery-1.svg",
      "gallery-2.svg",
      "gallery-3.svg",
      "gallery-4.svg",
      "gallery-5.svg",
      "gallery-6.svg",
    ]);
  });

  it("fails when a shown photo's original is missing, naming the photo", async () => {
    const empty = join(dir, "originals");
    mkdirSync(empty);
    await expect(build(empty)).rejects.toThrow(ImageError);
    await expect(build(empty)).rejects.toThrow(
      /photo [0-9a-f-]{36} is shown but its original is not in SITE_PHOTOS_DIR/,
    );
  });
});
