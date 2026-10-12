"use client";

// What the canvas shows besides the design: the company's live catalog and photos from Supabase,
// read with the staff session (plan §15.2 "the canvas shows live catalog data"), and which sections
// the site's modules allow.
import type { SiteFile } from "@alahillah/engine";
import {
  getPhotos,
  listPhotos,
  listServices,
  photoPreviewUrls,
  type DataClient,
} from "@alahillah/data";
import type { Locale } from "@alahillah/i18n";
import { enabledModules, type ServiceItem } from "@alahillah/sections";
import { EDITOR_SECTIONS } from "../../lib/editor/sections";
import type { PhotoLibrary, PhotoRow } from "../../lib/editor/photos";
import { catalogServices, type CatalogRow } from "../../lib/editor/site-context";

export type CatalogPreview = {
  services: (locale: Locale) => ServiceItem[];
  /** The company's photos (P1-17): the picker's choices, the canvas images and Checks' list. */
  photos: PhotoLibrary;
  enabledModules: ReadonlySet<string>;
  /** Section types the palette offers. */
  palette: ReadonlySet<string>;
};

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

/**
 * The company's photos: the newest ones for the picker, plus any older one the design or catalog
 * uses. Removed photos are left out, like the release does (it would refuse them).
 */
async function companyPhotos(
  client: DataClient,
  companyId: string,
  used: ReadonlySet<string>,
): Promise<PhotoRow[]> {
  const listed = await listPhotos(client, companyId);
  const known = new Set(listed.map((photo) => photo.id));
  const older = [...used].filter((id) => !known.has(id));
  // Only the site's own company's photos: another company's id never shows on this canvas.
  const extra = older.length > 0 ? await getPhotos(client, older, companyId) : [];
  return [...listed, ...extra.filter((photo) => photo.deleted_at === null)];
}

export async function loadCatalogPreview(
  client: DataClient,
  site: SiteFile,
  design: unknown,
): Promise<CatalogPreview> {
  const modules: ReadonlySet<string> = enabledModules(site.modules);
  const rows: CatalogRow[] = site.companyId ? await listServices(client, site.companyId) : [];
  const used = designPhotoIds(design);
  for (const row of rows) if (row.photo_id) used.add(row.photo_id);
  const photos = site.companyId ? await companyPhotos(client, site.companyId, used) : [];
  const previews = await photoPreviewUrls(
    client,
    photos.map((photo) => photo.storage_path),
  );
  const byId = new Map(photos.map((photo) => [photo.id, photo]));

  return {
    services: (locale) => catalogServices(rows, locale, (id) => byId.get(id)?.alt ?? null),
    photos: {
      companyId: site.companyId,
      photos: photos.map((row) => ({ row, preview: previews.get(row.storage_path) ?? null })),
    },
    enabledModules: modules,
    palette: paletteOf(site),
  };
}
