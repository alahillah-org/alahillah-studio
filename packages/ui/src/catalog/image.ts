// Photo checks in the browser before upload (P1-08; research note 2026-10-07 catalog editors).
// The type comes from the file's first bytes, never its name or declared type. Accepted photos are
// downscaled to a 2560 px edge and re-encoded (WebP, JPEG where the browser can't encode WebP),
// which also drops EXIF data such as the GPS location of phone photos (decision 2026-10-07).
// This is for the user's sake: storage policies and the build's re-encoding are the real guards.
import { MAX_PHOTO_BYTES, type PhotoExtension } from "@alahillah/data";

export type ImageKind = "jpeg" | "png" | "webp" | "heic" | "avif" | "unknown";

const ascii = (bytes: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...bytes.subarray(from, to));

/** The image type from the first 16 bytes of a file. */
export function sniffImage(bytes: Uint8Array): ImageKind {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => bytes[index] === byte)) return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  // ISO-BMFF ("....ftyp<brand>"): HEIC/HEIF from iPhones, or AVIF.
  if (ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    if (brand === "avif" || brand === "avis") return "avif";
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(brand))
      return "heic";
  }
  return "unknown";
}

export type PhotoProblem = "size" | "heic" | "type" | "decode";

/** The `catalog.photo.*` message for each problem (shared by the catalog and the studio's picker). */
export const PHOTO_PROBLEM_KEYS: Record<
  PhotoProblem,
  "tooLarge" | "heic" | "wrongType" | "unreadable"
> = {
  size: "tooLarge",
  heic: "heic",
  type: "wrongType",
  decode: "unreadable",
};

export type PreparedPhoto = {
  file: Blob;
  extension: PhotoExtension;
  width: number;
  height: number;
  sha256: string;
};

export const MAX_EDGE = 2560;

/** The size a photo is downscaled to (never upscaled). */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function sha256(blob: Blob): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

/** Checks a chosen file and turns it into the image to upload, or says what is wrong with it. */
export async function preparePhoto(
  file: File,
): Promise<{ ok: true; photo: PreparedPhoto } | { ok: false; problem: PhotoProblem }> {
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, problem: "size" };
  const kind = sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (kind === "heic") return { ok: false, problem: "heic" };
  if (kind !== "jpeg" && kind !== "png" && kind !== "webp") return { ok: false, problem: "type" };
  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF orientation (imageOrientation "from-image" is the default).
    bitmap = await createImageBitmap(file);
  } catch (error) {
    console.warn("preparePhoto: the image could not be decoded", error);
    return { ok: false, problem: "decode" };
  }
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return { ok: false, problem: "decode" }; // never upload a blank image
  }
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  // Safari may not encode WebP (it returns PNG): fall back to JPEG then, on white, because JPEG
  // has no transparency and would turn transparent pixels black.
  let blob = await encode(canvas, "image/webp");
  let extension: PhotoExtension = "webp";
  if (!blob || blob.type !== "image/webp") {
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size.width, size.height);
    blob = await encode(canvas, "image/jpeg");
    extension = "jpg";
  }
  bitmap.close();
  if (!blob || blob.size > MAX_PHOTO_BYTES) return { ok: false, problem: blob ? "size" : "decode" };
  return { ok: true, photo: { file: blob, extension, ...size, sha256: await sha256(blob) } };
}
