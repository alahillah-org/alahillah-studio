// The site's company photos in the editor (P1-17): what the photo picker offers, what the canvas
// shows and what Checks accepts. Loaded with the staff session (RLS), and grown by uploads.
import type { DataClient, listPhotos } from "@alahillah/data";
import { placeholderResolver, type ResolvedImage, type SectionContext } from "@alahillah/sections";
import { createContext, useContext } from "react";

export type PhotoRow = Awaited<ReturnType<typeof listPhotos>>[number];

/** A company photo with a short-lived link to show it (null when the link couldn't be made). */
export type LibraryPhoto = { row: PhotoRow; preview: string | null };

export type PhotoLibrary = {
  /** The site's company, or null for a site without one (only placeholders can be used). */
  companyId: string | null;
  /** Newest first. */
  photos: readonly LibraryPhoto[];
};

/** Where the studio serves the section placeholders (app/section-placeholders). */
export const PLACEHOLDER_BASE = "/section-placeholders";
const PLACEHOLDERS = placeholderResolver(PLACEHOLDER_BASE);

/** `placeholder:<name>` → `<name>`, else null. */
export function placeholderName(photoId: string): string | null {
  return /^placeholder:([a-z0-9-]+)$/.exec(photoId)?.[1] ?? null;
}

/** Canvas images: placeholders from the studio, company photos from their signed links. */
export function libraryResolver(library: PhotoLibrary): SectionContext["resolveImage"] {
  const byId = new Map(library.photos.map((photo) => [photo.row.id, photo]));
  return (photo) => {
    const placeholder = PLACEHOLDERS(photo);
    if (placeholder) return placeholder;
    const stored = byId.get(photo.photoId);
    const { row, preview } = stored ?? { row: null, preview: null };
    if (!row || !preview || !row.width || !row.height) return null;
    const focal = photo.focal ?? { x: Number(row.focal_x), y: Number(row.focal_y) };
    const image: ResolvedImage = {
      src: preview,
      width: row.width,
      height: row.height,
      alt: typeof photo.alt === "string" ? photo.alt : "",
      position: `${Math.round(focal.x * 100)}% ${Math.round(focal.y * 100)}%`,
    };
    return image;
  };
}

/** The ids Checks accepts: the company's photos (none for a site without a company). */
export function companyPhotoIds(library: PhotoLibrary): ReadonlySet<string> {
  return new Set(library.companyId ? library.photos.map((photo) => photo.row.id) : []);
}

/** A new upload goes first (newest first); uploading the same row again replaces it. */
export function withPhoto(library: PhotoLibrary, photo: LibraryPhoto): PhotoLibrary {
  return {
    ...library,
    photos: [photo, ...library.photos.filter((other) => other.row.id !== photo.row.id)],
  };
}

export type PhotoPickerContext = {
  library: PhotoLibrary;
  client: DataClient;
  /** Records an uploaded photo, so the canvas, the picker and Checks see it at once. */
  addPhoto: (photo: LibraryPhoto) => void;
};

const PickerContext = createContext<PhotoPickerContext | null>(null);
export const PhotoPickerProvider = PickerContext.Provider;

export function usePhotoPicker(): PhotoPickerContext {
  const context = useContext(PickerContext);
  if (!context) throw new Error("usePhotoPicker outside the editor");
  return context;
}
