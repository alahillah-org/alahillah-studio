"use client";

// What the canvas shows besides the design: the company's live catalog and photos from Supabase,
// read with the staff session (plan §15.2 "the canvas shows live catalog data"), and which sections
// the site's modules allow.
import type { SiteFile } from "@alahillah/engine";
import { getPhotos, listServices, photoPreviewUrls, type DataClient } from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import {
  enabledModules,
  placeholderResolver,
  type ResolvedImage,
  type SectionContext,
  type ServiceItem,
} from "@alahillah/sections";
import { EDITOR_SECTIONS } from "../../lib/editor/sections";
import { catalogServices, type CatalogRow } from "../../lib/editor/site-context";

export type CatalogPreview = {
  services: (locale: Locale) => ServiceItem[];
  resolveImage: SectionContext["resolveImage"];
  enabledModules: ReadonlySet<string>;
  /** Section types the palette offers. */
  palette: ReadonlySet<string>;
};

const PLACEHOLDERS = placeholderResolver("/section-placeholders");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Company photo ids the design refers to (placeholders are served by the studio). */
function designPhotoIds(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => designPhotoIds(item, found));
  else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      if (key === "photoId" && typeof child === "string" && UUID.test(child)) found.add(child);
      else designPhotoIds(child, found);
    }
  }
  return found;
}

export function paletteOf(site: SiteFile): ReadonlySet<string> {
  const on = enabledModules(site.modules);
  return new Set(
    EDITOR_SECTIONS.filter(
      (section) => !section.hidden && section.requiresModules.every((key) => on.has(key)),
    ).map((section) => section.type),
  );
}

export async function loadCatalogPreview(
  client: DataClient,
  site: SiteFile,
  design: unknown,
): Promise<CatalogPreview> {
  const modules: ReadonlySet<string> = enabledModules(site.modules);
  const rows: CatalogRow[] = site.companyId ? await listServices(client, site.companyId) : [];
  const ids = designPhotoIds(design);
  for (const row of rows) if (row.photo_id) ids.add(row.photo_id);
  // Only the site's own company's photos: another company's id never shows on this canvas.
  const photos =
    ids.size > 0 && site.companyId ? await getPhotos(client, [...ids], site.companyId) : [];
  const previews = await photoPreviewUrls(
    client,
    photos.map((photo) => photo.storage_path),
  );
  const byId = new Map(photos.map((photo) => [photo.id, photo]));

  const resolveImage: SectionContext["resolveImage"] = (photo) => {
    const placeholder = PLACEHOLDERS(photo);
    if (placeholder) return placeholder;
    const stored = byId.get(photo.photoId);
    const src = stored ? previews.get(stored.storage_path) : undefined;
    if (!stored || !src || !stored.width || !stored.height) return null;
    const focal = photo.focal ?? { x: Number(stored.focal_x), y: Number(stored.focal_y) };
    const image: ResolvedImage = {
      src,
      width: stored.width,
      height: stored.height,
      alt: typeof photo.alt === "string" ? photo.alt : "",
      position: `${Math.round(focal.x * 100)}% ${Math.round(focal.y * 100)}%`,
    };
    return image;
  };

  return {
    services: (locale) => catalogServices(rows, locale, (id) => byId.get(id)?.alt ?? null),
    resolveImage,
    enabledModules: modules,
    palette: paletteOf(site),
  };
}
