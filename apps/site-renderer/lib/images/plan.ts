// The image variant plan (plan §18.2 step 2, §24; research note
// 2026-10-06-P1-10-images-lighthouse.md). Pure: which widths and files a photo gets, where they
// are served from and how a crop keeps the focal point. pipeline.ts runs it with sharp.
//
// Formats (decision 2026-10-06): AVIF in a <source> for every browser that has it, and a JPEG
// fallback <img> (mozjpeg); a photo with real transparency (a logo) gets WebP instead of JPEG.

/** Bump on any change to widths, formats, quality or the sharp minor: it is part of the cache key. */
export const SPEC_VERSION = "v1";

export const LADDER = [480, 768, 1080, 1440, 1920] as const;

export const ENCODE = {
  avif: { quality: 60, effort: 3 },
  jpeg: { quality: 80, mozjpeg: true },
  webp: { quality: 80, effort: 4 },
} as const;

/** Open Graph images: 1200×630 JPEG (crawlers don't document AVIF/WebP), under about 300 KB. */
export const OG = { width: 1200, height: 630, maxBytes: 300_000, qualities: [78, 70, 62, 55] };
/** Below this the large preview card isn't offered (Facebook's minimum is 600×315). */
export const OG_MIN_SOURCE_WIDTH = 600;

export type Format = "avif" | "jpeg" | "webp";

/** Widths to make: the ladder below the source width, then the top rung. Never upscales. */
export function planWidths(sourceWidth: number): number[] {
  const last = LADDER[LADDER.length - 1] ?? 1920;
  const top = Math.min(sourceWidth, last);
  return [...LADDER.filter((width) => width < top), top];
}

/** The fallback format: JPEG, or WebP when the photo has real transparency. */
export function fallbackFormat(hasAlpha: boolean): Format {
  return hasAlpha ? "webp" : "jpeg";
}

export const EXTENSION: Record<Format, string> = { avif: "avif", jpeg: "jpg", webp: "webp" };
export const MEDIA_TYPE: Record<Format, string> = {
  avif: "image/avif",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function variantFile(width: number, format: Format): string {
  return `${width}.${EXTENSION[format]}`;
}

/** A focal point in a file name: thousandths, so 0.5 → 500. */
export function focalKey(focal: { x: number; y: number }): string {
  return `${Math.round(focal.x * 1000)}-${Math.round(focal.y * 1000)}`;
}

export function ogFile(focal: { x: number; y: number }): string {
  return `og-${focalKey(focal)}.jpg`;
}

/**
 * Public folder of a photo's variants: its content hash, so a new photo is a new URL and the
 * files can be cached forever (router: `_img/` is immutable).
 */
export function publicFolder(sha256: string): string {
  // The spec version is part of the name: new encoder settings are new URLs, never stale caches.
  return `/_img/${SPEC_VERSION}/${sha256.slice(0, 20)}`;
}

/** A height for `width` that keeps the source's aspect ratio. */
export function scaledHeight(source: { width: number; height: number }, width: number): number {
  return Math.max(1, Math.round((source.height * width) / source.width));
}

/**
 * The crop window that CSS `object-fit: cover` with `object-position: fx fy` would show, for an
 * output of outW × outH: the same picture as the page shows, and the focal point stays in view.
 */
export function coverWindow(
  source: { width: number; height: number },
  out: { width: number; height: number },
  focal: { x: number; y: number },
) {
  const ratio = out.width / out.height;
  const wider = source.width / source.height > ratio;
  const width = wider ? Math.round(source.height * ratio) : source.width;
  const height = wider ? source.height : Math.round(source.width / ratio);
  const clamp = (value: number, max: number) => Math.min(Math.max(Math.round(value), 0), max);
  return {
    left: clamp(focal.x * (source.width - width), source.width - width),
    top: clamp(focal.y * (source.height - height), source.height - height),
    width,
    height,
  };
}
