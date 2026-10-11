import { describe, expect, it } from "vitest";
import { imageResolver, ogImage, srcSet, type ImageManifest } from "./manifest.ts";
import { coverWindow, fallbackFormat, focalKey, ogFile, planWidths, publicFolder } from "./plan.ts";

describe("the variant plan", () => {
  it("makes the ladder's widths below the photo's width, then its own width, never more", () => {
    expect(planWidths(4000)).toEqual([480, 768, 1080, 1440, 1920]);
    expect(planWidths(1200)).toEqual([480, 768, 1080, 1200]);
    expect(planWidths(1080)).toEqual([480, 768, 1080]);
    expect(planWidths(300)).toEqual([300]);
  });

  it("falls back to JPEG, or WebP for a photo with transparency (JPEG would turn it black)", () => {
    expect(fallbackFormat(false)).toBe("jpeg");
    expect(fallbackFormat(true)).toBe("webp");
  });

  it("serves variants from a folder named by the original's content hash", () => {
    expect(publicFolder("a".repeat(64))).toBe(`/_img/v1/${"a".repeat(20)}`);
    expect(focalKey({ x: 0.6, y: 0.45 })).toBe("600-450");
    expect(ogFile({ x: 0.5, y: 0.5 })).toBe("og-500-500.jpg");
  });
});

describe("coverWindow (the Open Graph crop)", () => {
  const OG = { width: 1200, height: 630 };

  it("crops what CSS object-fit: cover with the focal point would show", () => {
    // 2400×1600 → a 2400×1260 band; the focal point 0.45 down places it 0.45 of the spare 340 px.
    expect(coverWindow({ width: 2400, height: 1600 }, OG, { x: 0.6, y: 0.45 })).toEqual({
      left: 0,
      top: 153,
      width: 2400,
      height: 1260,
    });
    // A portrait photo keeps its width; a focal point at the bottom keeps the bottom in view.
    expect(coverWindow({ width: 1000, height: 1400 }, OG, { x: 0.5, y: 1 })).toEqual({
      left: 0,
      top: 875,
      width: 1000,
      height: 525,
    });
  });

  it("stays inside the photo at every focal point", () => {
    for (const focal of [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0.5, y: 0.5 },
    ]) {
      const window = coverWindow({ width: 900, height: 300 }, OG, focal);
      expect(window.left).toBeGreaterThanOrEqual(0);
      expect(window.left + window.width).toBeLessThanOrEqual(900);
      expect(window.top + window.height).toBeLessThanOrEqual(300);
    }
  });
});

describe("imageResolver", () => {
  const manifest: ImageManifest = {
    manifestVersion: 1,
    images: {
      "p-1": {
        width: 2400,
        height: 1600,
        src: "/_img/x/1920.jpg",
        fallback: {
          type: "image/jpeg",
          variants: [
            { width: 480, src: "/_img/x/480.jpg" },
            { width: 1920, src: "/_img/x/1920.jpg" },
          ],
        },
        sources: [{ type: "image/avif", variants: [{ width: 480, src: "/_img/x/480.avif" }] }],
        og: { "500-500": { src: "/_img/x/og-500-500.jpg", width: 1200, height: 630 } },
      },
    },
  };

  it("turns a photo reference into <picture> data, keeping alt text and focal point", () => {
    expect(
      imageResolver(manifest)({ photoId: "p-1", alt: " A kitchen ", focal: { x: 0.25, y: 1 } }),
    ).toEqual({
      src: "/_img/x/1920.jpg",
      srcSet: "/_img/x/480.jpg 480w, /_img/x/1920.jpg 1920w",
      sources: [{ type: "image/avif", srcSet: "/_img/x/480.avif 480w" }],
      width: 2400,
      height: 1600,
      alt: "A kitchen",
      position: "25% 100%",
    });
  });

  it("leaves out a photo the build has no variants for", () => {
    expect(imageResolver(manifest)({ photoId: "missing" })).toBeNull();
  });

  it("finds the preview crop for a focal point, centre by default", () => {
    expect(ogImage(manifest, { photoId: "p-1" })?.src).toBe("/_img/x/og-500-500.jpg");
    expect(ogImage(manifest, { photoId: "p-1", focal: { x: 0, y: 0 } })).toBeNull();
    expect(srcSet([])).toBe("");
  });
});
