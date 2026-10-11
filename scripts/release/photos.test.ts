import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  designPhotoIds,
  download,
  fileName,
  MAX_PHOTO_BYTES,
  neededPhotos,
  photoIdsIn,
} from "./photos.ts";
import type { CatalogPhoto, SupabaseTarget } from "./supabase.ts";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const COMPANY = "11111111-1111-4111-8111-111111111111";
const photo = (id: string, sha256: string | null = null): CatalogPhoto => ({
  id,
  storagePath: `companies/${COMPANY}/${id}.jpg`,
  sha256,
});

describe("photoIdsIn / designPhotoIds", () => {
  it("finds uploaded photo ids at any depth and skips placeholders", () => {
    const page = {
      puck: {
        content: [
          {
            props: {
              photo: { photoId: A, focal: { x: 0.5, y: 0.5 } },
              items: [{ image: { photoId: "placeholder:hero" } }, { image: { photoId: B } }],
            },
          },
        ],
      },
    };
    expect([...photoIdsIn(page)].sort()).toEqual([A, B]);
  });

  it("reads site.json and every page of a design folder", () => {
    const dir = mkdtempSync(join(tmpdir(), "design-"));
    mkdirSync(join(dir, "pages"));
    writeFileSync(join(dir, "site.json"), JSON.stringify({ profile: { logo: { photoId: C } } }));
    writeFileSync(join(dir, "pages", "home.json"), JSON.stringify({ hero: { photoId: A } }));
    writeFileSync(join(dir, "pages", "notes.txt"), JSON.stringify({ photoId: B }));
    expect([...designPhotoIds(dir)].sort()).toEqual([A, C]);
  });
});

describe("neededPhotos", () => {
  it("joins the catalog's and the design's photos, each once, sorted", () => {
    const catalog = {
      services: [{ photo: { id: B } }, {}, { photo: { id: A } }],
      photos: [photo(A), photo(B), photo(C)],
    };
    expect(neededPhotos(catalog, new Set([A])).map((p) => p.id)).toEqual([A, B]);
  });

  it("stops when the design references a photo the company doesn't have", () => {
    expect(() => neededPhotos({ services: [], photos: [photo(A)] }, new Set([B]))).toThrow(B);
  });
});

describe("download", () => {
  function target(response: Response) {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const t: SupabaseTarget = {
      url: "https://abcdefghijklmnopqrst.supabase.co",
      key: "sb_secret_x",
      fetch: async (url, init) => {
        calls.push({ url, init });
        return response;
      },
    };
    return { t, calls };
  }

  it("reads the private bucket with the key only in apikey and checks the hash", async () => {
    const bytes = new TextEncoder().encode("jpeg bytes");
    const sha = createHash("sha256").update(bytes).digest("hex");
    const { t, calls } = target(new Response(bytes));
    await expect(download(t, photo(A, sha))).resolves.toEqual(bytes);
    expect(calls[0]?.url).toBe(
      `https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/photos/companies/${COMPANY}/${A}.jpg`,
    );
    const headers = new Headers(calls[0]?.init?.headers);
    expect(headers.get("apikey")).toBe("sb_secret_x");
    expect(headers.get("authorization")).toBeNull();
    expect(calls[0]?.init?.redirect).toBe("error");
  });

  it("refuses bytes that don't match the recorded hash, empty files and oversized files", async () => {
    await expect(download(target(new Response("x")).t, photo(A, "0".repeat(64)))).rejects.toThrow(
      "don't match",
    );
    await expect(download(target(new Response("")).t, photo(A))).rejects.toThrow("is empty");
    const big = new Response("x", { headers: { "content-length": String(MAX_PHOTO_BYTES + 1) } });
    await expect(download(target(big).t, photo(A))).rejects.toThrow("larger than");
    await expect(download(target(new Response("no", { status: 404 })).t, photo(A))).rejects.toThrow(
      "HTTP 404",
    );
  });

  it("names the file <id>.<ext>", () => {
    expect(fileName(photo(A))).toBe(`${A}.jpg`);
  });
});
