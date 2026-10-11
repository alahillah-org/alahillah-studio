// Photos in sections. A section stores a reference; the host resolves it to files (the renderer to
// pre-generated variants in P1-10, the studio to the placeholder set below).
import type { LocalizedPhoto, ResolvedImage, SectionContext } from "./context.ts";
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

/**
 * An image with its better formats first: `<picture>` with one `<source>` per format (AVIF) and
 * the fallback `<img>`. Without extra formats (placeholders) it is the bare `<img>`. Layout and
 * accessibility are the `<img>`'s: the default inline `<picture>` changes neither (P1-10 note).
 */
export function Picture({
  image,
  sizes,
  priority = false,
  className,
}: {
  image: ResolvedImage;
  sizes?: string | undefined;
  /** The page's largest image near the top: fetched first, never lazily. */
  priority?: boolean;
  className?: string | undefined;
}) {
  const img = (
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={image.srcSet ? sizes : undefined}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding={priority ? undefined : "async"}
      style={{ objectPosition: image.position }}
      className={className}
    />
  );
  if (!image.sources || image.sources.length === 0) return img;
  return (
    <picture>
      {image.sources.map((source) => (
        <source key={source.type} type={source.type} srcSet={source.srcSet} sizes={sizes} />
      ))}
      {img}
    </picture>
  );
}

/** An image that fills its box with object-fit cover around the focal point. */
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
    <Picture
      image={image}
      sizes={sizes}
      priority={priority}
      className={`${fit === "cover" ? "size-full object-cover" : "h-full w-auto object-contain"} ${className ?? ""}`}
    />
  );
}
