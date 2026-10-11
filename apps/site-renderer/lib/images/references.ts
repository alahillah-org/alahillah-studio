// Which photos a snapshot shows, and which one stands for each page in link previews. Pure; the
// image step makes exactly these files and the pages ask for exactly these.
import type { Snapshot, SnapshotSection } from "@alahillah/engine";
import { homeRoute, publishedLocales, type Route } from "../routes.ts";

export type PhotoUse = { photoId: string; focal: { x: number; y: number } };

const CENTER = { x: 0.5, y: 0.5 };
const PLACEHOLDER = /^placeholder:([a-z0-9-]+)$/;

export function isPlaceholder(photoId: string): boolean {
  return PLACEHOLDER.test(photoId);
}

export function placeholderName(photoId: string): string | null {
  return PLACEHOLDER.exec(photoId)?.[1] ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function focalOf(value: unknown): { x: number; y: number } {
  if (isRecord(value) && typeof value["x"] === "number" && typeof value["y"] === "number") {
    return { x: value["x"], y: value["y"] };
  }
  return CENTER;
}

/** Every photo reference inside a value, in document order (props hold them at any depth). */
function photosIn(value: unknown, found: PhotoUse[] = []): PhotoUse[] {
  if (Array.isArray(value)) {
    for (const item of value) photosIn(item, found);
  } else if (isRecord(value)) {
    if (typeof value["photoId"] === "string") {
      found.push({ photoId: value["photoId"], focal: focalOf(value["focal"]) });
    } else {
      for (const child of Object.values(value)) photosIn(child, found);
    }
  }
  return found;
}

/** Every photo any published page or service shows, each id once. */
export function referencedPhotoIds(snapshot: Snapshot): string[] {
  const ids = new Set<string>();
  for (const locale of publishedLocales(snapshot)) {
    const data = snapshot.locales[locale];
    if (!data) continue;
    for (const page of data.pages) for (const use of photosIn(page.content)) ids.add(use.photoId);
    for (const service of data.catalog.services) {
      if (service.photo) ids.add(service.photo.photoId);
    }
  }
  return [...ids].sort();
}

/** The first uploaded photo in sections, skipping the header (its logo is no page preview). */
function firstPhoto(content: readonly SnapshotSection[]): PhotoUse | null {
  for (const section of content) {
    if (section.type === "Header") continue;
    const photo = photosIn(section.props).find((use) => !isPlaceholder(use.photoId));
    if (photo) return photo;
  }
  return null;
}

/**
 * The photo that previews a page in shared links (og:image): the page's first photo, a service's
 * own photo, else the home page's first. Placeholders (SVG) can't be previews.
 */
export function previewPhoto(snapshot: Snapshot, route: Route): PhotoUse | null {
  if (route.kind === "not-found") return null;
  const own =
    route.kind === "service"
      ? route.service.photo && !isPlaceholder(route.service.photo.photoId)
        ? { photoId: route.service.photo.photoId, focal: route.service.photo.focal }
        : firstPhoto(route.page.content)
      : firstPhoto(route.page.content);
  if (own) return own;
  const home = homeRoute(snapshot, route.locale);
  return home ? firstPhoto(home.page.content) : null;
}
