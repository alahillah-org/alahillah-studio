// What the image step (scripts/prepare.ts) made for this build, and how a section's photo
// reference becomes `<picture>` markup. The page code reads only this manifest: it never sees the
// originals or sharp. Pure.
import { focalKey } from "./plan.ts";

export type Variant = { width: number; src: string };

export type ImageEntry = {
  /** Intrinsic size after EXIF orientation (an uploaded photo), or the placeholder's size. */
  width: number;
  height: number;
  /** The fallback: largest variant, with its srcset (JPEG, or WebP for transparency). */
  src: string;
  fallback?: { type: string; variants: Variant[] };
  /** Better formats first (AVIF). */
  sources: { type: string; variants: Variant[] }[];
  /** Open Graph crops (1200×630 JPEG), by focal key. */
  og: Record<string, { src: string; width: number; height: number }>;
};

export type ImageManifest = { manifestVersion: 1; images: Record<string, ImageEntry> };

export function srcSet(variants: readonly Variant[]): string {
  return variants.map((variant) => `${variant.src} ${variant.width}w`).join(", ");
}

/** A photo reference as sections pass it (alt text already in the page's language). */
export type PhotoRef = {
  photoId: string;
  alt?: unknown;
  focal?: { x: number; y: number } | undefined;
};

export type Resolved = {
  src: string;
  srcSet?: string;
  sources?: { type: string; srcSet: string }[];
  width: number;
  height: number;
  alt: string;
  position: string;
};

function position(focal: PhotoRef["focal"]): string {
  const { x, y } = focal ?? { x: 0.5, y: 0.5 };
  return `${Math.round(x * 100)}% ${Math.round(y * 100)}%`;
}

/**
 * The section context's `resolveImage`: a photo the build made variants for, or null (the section
 * then leaves the image out). Alt text that isn't plain text (never on a site) counts as none.
 */
export function imageResolver(manifest: ImageManifest) {
  return (photo: PhotoRef): Resolved | null => {
    const entry = manifest.images[photo.photoId];
    if (!entry) return null;
    const alt = typeof photo.alt === "string" ? photo.alt.trim() : "";
    return {
      src: entry.src,
      ...(entry.fallback ? { srcSet: srcSet(entry.fallback.variants) } : {}),
      ...(entry.sources.length > 0
        ? {
            sources: entry.sources.map((source) => ({
              type: source.type,
              srcSet: srcSet(source.variants),
            })),
          }
        : {}),
      width: entry.width,
      height: entry.height,
      alt,
      position: position(photo.focal),
    };
  };
}

/** The Open Graph crop made for a photo at a focal point, if any. */
export function ogImage(
  manifest: ImageManifest,
  photo: { photoId: string; focal?: { x: number; y: number } | undefined },
) {
  const entry = manifest.images[photo.photoId];
  return entry?.og[focalKey(photo.focal ?? { x: 0.5, y: 0.5 })] ?? null;
}
