// Photos (plan §16, §23; P1-08). Files live in the private `photos` bucket at
// companies/<company id>/<random id>.<ext>: the key is chosen here, never by the user, and storage
// policies only let a member write their own company's folder (agency staff need aal2). The row in
// public.photos holds the alt text and focal point; the build re-encodes every image (plan §23).
import type { z } from "zod";
import type { DataClient } from "../client.ts";
import { DataError } from "../errors.ts";
import { photoCreate, photoUpdate } from "../schemas.ts";
import { many, one } from "./result.ts";

export const PHOTO_BUCKET = "photos";
export const PHOTO_COLUMNS =
  "id, company_id, storage_path, alt, width, height, focal_x, focal_y, deleted_at, created_at" as const;

/** The image types the editors accept (the bucket also allows AVIF, decision 2026-10-07). */
export const PHOTO_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;
export type PhotoExtension = keyof typeof PHOTO_TYPES;

/** 10 MiB, the bucket's file_size_limit. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export type PhotoUpload = {
  companyId: string;
  file: Blob;
  /** From the file's bytes (sniffed), never from its name or declared type. */
  extension: PhotoExtension;
  width: number;
  height: number;
  sha256?: string;
  alt?: z.input<typeof photoCreate>["alt"];
};

function storageError(
  operation: string,
  error: { message: string; statusCode?: string | undefined },
) {
  return new DataError(operation, {
    message: error.message,
    ...(error.statusCode ? { code: error.statusCode } : {}),
  });
}

/** Uploads a photo and records it. If the record can't be saved, the uploaded file is removed. */
export async function uploadPhoto(client: DataClient, upload: PhotoUpload) {
  if (upload.file.size > MAX_PHOTO_BYTES) {
    throw new DataError("uploadPhoto", { message: "The photo is larger than 10 MB." });
  }
  const path = `companies/${upload.companyId}/${crypto.randomUUID()}.${upload.extension}`;
  const row = photoCreate.parse({
    company_id: upload.companyId,
    storage_path: path,
    width: upload.width,
    height: upload.height,
    ...(upload.sha256 ? { sha256: upload.sha256 } : {}),
    ...(upload.alt ? { alt: upload.alt } : {}),
  });
  const stored = await client.storage.from(PHOTO_BUCKET).upload(path, upload.file, {
    contentType: PHOTO_TYPES[upload.extension],
    upsert: false,
    cacheControl: "3600",
  });
  if (stored.error) throw storageError("uploadPhoto", stored.error);
  try {
    return one("uploadPhoto", await client.from("photos").insert(row).select(PHOTO_COLUMNS));
  } catch (error) {
    // No row, no file: never leave an unreferenced object in the company's folder.
    const removed = await client.storage.from(PHOTO_BUCKET).remove([path]);
    if (removed.error)
      console.error("uploadPhoto: could not remove the orphaned file", removed.error);
    throw error;
  }
}

/**
 * Photos by id. With `companyId`, only that company's: a design referring to another company's
 * photo then doesn't resolve (staff can read every company; security review P1-09 L3).
 */
export async function getPhotos(client: DataClient, ids: readonly string[], companyId?: string) {
  if (ids.length === 0) return [];
  const query = client
    .from("photos")
    .select(PHOTO_COLUMNS)
    .in("id", [...ids]);
  return many("getPhotos", await (companyId ? query.eq("company_id", companyId) : query));
}

/** At most this many photos are listed for a picker (newest first). */
export const PHOTO_LIST_LIMIT = 200;

/**
 * One company's photos, newest first, without removed ones: what the studio's section photo picker
 * offers (P1-17). Read with the caller's session, so RLS decides (agency staff, or the company's
 * own members).
 */
export async function listPhotos(client: DataClient, companyId: string, limit = PHOTO_LIST_LIMIT) {
  return many(
    "listPhotos",
    await client
      .from("photos")
      .select(PHOTO_COLUMNS)
      .eq("company_id", companyId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(limit),
  );
}

export async function updatePhoto(
  client: DataClient,
  id: string,
  patch: z.input<typeof photoUpdate>,
) {
  const changes = photoUpdate.parse(patch);
  return one(
    "updatePhoto",
    await client.from("photos").update(changes).eq("id", id).select(PHOTO_COLUMNS),
  );
}

/** Short-lived links to show photos of the private bucket in the editors. */
export async function photoPreviewUrls(
  client: DataClient,
  paths: readonly string[],
  seconds = 3600,
): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await client.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls([...paths], seconds);
  if (error) throw storageError("photoPreviewUrls", error);
  return new Map(
    (data ?? []).flatMap((item) =>
      item.path && item.signedUrl && !item.error ? [[item.path, item.signedUrl]] : [],
    ),
  );
}
