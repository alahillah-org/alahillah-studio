// Photos in sections. A section stores a reference; the host resolves it to files (the renderer to
// pre-generated variants in P1-10, the studio to the placeholder set below).
import type { LocalizedPhoto, SectionContext } from "./context.ts";
import PLACEHOLDERS from "./placeholders.json" with { type: "json" };

export type PlaceholderName = keyof typeof PLACEHOLDERS;
export const PLACEHOLDER_NAMES = Object.keys(PLACEHOLDERS) as PlaceholderName[];

function altText(alt: LocalizedPhoto["alt"]): string {
  return typeof alt === "string" ? alt.trim() : "";
}

function position(photo: LocalizedPhoto): string {
  const { x, y } = photo.focal ?? { x: 0.5, y: 0.5 };
  return `${Math.round(x * 100)}% ${Math.round(y * 100)}%`;
}

/**
 * Resolves `placeholder:<name>` photos to the SVGs in `packages/sections/placeholders/`, served at
 * `baseUrl` (no trailing slash). Other photo ids resolve to null until P1-10's image pipeline.
 */
export function placeholderResolver(baseUrl: string): SectionContext["resolveImage"] {
  return (photo) => {
    const name = /^placeholder:([a-z0-9-]+)$/.exec(photo.photoId)?.[1];
    if (!name || !(name in PLACEHOLDERS)) return null;
    const size = PLACEHOLDERS[name as PlaceholderName];
    return {
      src: `${baseUrl}/${name}.svg`,
      width: size.width,
      height: size.height,
      alt: altText(photo.alt),
      position: position(photo),
    };
  };
}

type PhotoProps = {
  photo: LocalizedPhoto | undefined;
  ctx: SectionContext;
  className?: string | undefined;
  /** Above the fold: load eagerly. */
  priority?: boolean;
  sizes?: string | undefined;
  /** "cover" fills its box around the focal point (default); "contain" keeps the whole image (logos). */
  fit?: "cover" | "contain";
};

/** An `<img>` that fills its box with object-fit cover around the focal point. */
export function Photo({
  photo,
  ctx,
  className,
  priority = false,
  sizes,
  fit = "cover",
}: PhotoProps) {
  const image = photo ? ctx.resolveImage(photo) : null;
  if (!image) return null;
  return (
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      style={{ objectPosition: image.position }}
      className={`${fit === "cover" ? "size-full object-cover" : "h-full w-auto object-contain"} ${className ?? ""}`}
    />
  );
}
