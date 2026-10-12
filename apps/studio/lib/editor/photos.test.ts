import { FIELD_ROLE, getSection, SECTIONS } from "@alahillah/sections";
import type { Field, Fields } from "@puckeditor/core";
import { describe, expect, it } from "vitest";
import { merge, project, type PageData } from "../bilingual";
import { withStudioFields } from "./config";
import {
  companyPhotoIds,
  libraryResolver,
  placeholderName,
  withPhoto,
  type LibraryPhoto,
  type PhotoLibrary,
} from "./photos";
import { editorSchema } from "./schema";

const OWN = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const NEW = "7a2b3c4d-5e6f-4a70-9b8c-0d1e2f3a4b5c";

const photo = (id: string, preview: string | null = `https://signed.example/${id}`) =>
  ({
    row: {
      id,
      company_id: "c0000000-0000-4000-8000-000000000001",
      storage_path: `companies/c/${id}.webp`,
      alt: { en: "A van", ar: "شاحنة" },
      width: 1600,
      height: 900,
      focal_x: 0.25,
      focal_y: 0.75,
      deleted_at: null,
      created_at: "2026-10-12T08:00:00Z",
    },
    preview,
  }) as LibraryPhoto;

const library: PhotoLibrary = {
  companyId: "c0000000-0000-4000-8000-000000000001",
  photos: [photo(OWN)],
};

/** Every field at any depth, with its path. */
function walk(fields: Fields, prefix = ""): [string, Field][] {
  return Object.entries(fields).flatMap(([key, field]) => {
    const path = `${prefix}${key}`;
    if (field.type === "object")
      return [[path, field], ...walk(field.objectFields as Fields, `${path}.`)];
    if (field.type === "array")
      return [[path, field], ...walk(field.arrayFields as Fields, `${path}[].`)];
    return [[path, field]];
  });
}

describe("withStudioFields (P1-17 photo picker)", () => {
  it("turns every section's photo fields, Gallery items included, into the picker", () => {
    const converted: string[] = [];
    for (const section of SECTIONS) {
      const before = walk(section.fields).filter(
        ([, field]) => field.metadata?.[FIELD_ROLE] === "photo",
      );
      const after = new Map(walk(withStudioFields(section.fields)));
      for (const [path] of before) {
        expect(after.get(path)?.type, `${section.type}.${path}`).toBe("custom");
        converted.push(`${section.type}.${path}`);
      }
    }
    expect(converted).toEqual(
      expect.arrayContaining(["Header.logo", "Hero.image", "About.image", "Gallery.items[].photo"]),
    );
    // No typed photo id is left anywhere.
    for (const section of SECTIONS) {
      const paths = walk(withStudioFields(section.fields)).map(([path]) => path);
      expect(paths.filter((path) => path.endsWith(".photoId"))).toEqual([]);
    }
  });

  it("leaves other fields, the link address included, as the section defines them", () => {
    const hero = getSection("Hero");
    const fields = withStudioFields(hero?.fields ?? {});
    expect(fields["title"]).toBe(hero?.fields["title"]);
    const action = fields["primaryAction"];
    expect(action?.type === "object" && action.objectFields["url"]?.metadata?.[FIELD_ROLE]).toBe(
      "linkUrl",
    );
  });

  it("empties the other language's alt text when the picture changes, keeps it otherwise", () => {
    const schema = editorSchema(SECTIONS);
    const stored: PageData = {
      root: {},
      content: [
        {
          type: "Hero",
          props: {
            id: "hero",
            _v: 1,
            variant: "split",
            title: { en: "Hi", ar: "أهلا" },
            image: { photoId: "placeholder:hero", alt: { en: "Sample", ar: "نموذج" } },
          },
        },
      ],
    };
    const projected = project(stored, "en", schema);
    const props = projected.content[0]?.props ?? { id: "hero" };
    // What the picker hands Puck: the new id, this language's alt, a focal point.
    props["image"] = { photoId: OWN, alt: "Our van", focal: { x: 0.2, y: 0.4 } };
    const merged = merge(stored, projected, "en", schema, () => "x");
    expect(merged.content[0]?.props["image"]).toEqual({
      photoId: OWN,
      // The Arabic text described the old picture: Checks now asks for a new one.
      alt: { en: "Our van", ar: "" },
      focal: { x: 0.2, y: 0.4 },
    });
    // Same picture, new focal point and English alt: the Arabic alt stays.
    const again = project(merged, "en", schema);
    const props2 = again.content[0]?.props ?? { id: "hero" };
    props2["image"] = { photoId: OWN, alt: "Our blue van", focal: { x: 0.5, y: 0.5 } };
    merged.content[0]!.props["image"] = { photoId: OWN, alt: { en: "Our van", ar: "شاحنتنا" } };
    expect(merge(merged, again, "en", schema, () => "x").content[0]?.props["image"]).toEqual({
      photoId: OWN,
      alt: { en: "Our blue van", ar: "شاحنتنا" },
      focal: { x: 0.5, y: 0.5 },
    });
  });
});

describe("photo library", () => {
  it("resolves placeholders and company photos, with the section's focal point first", () => {
    const resolve = libraryResolver(library);
    expect(resolve({ photoId: "placeholder:hero", alt: "x" })?.src).toBe(
      "/section-placeholders/hero.svg",
    );
    expect(resolve({ photoId: OWN, alt: "A van" })).toEqual({
      src: `https://signed.example/${OWN}`,
      width: 1600,
      height: 900,
      alt: "A van",
      position: "25% 75%",
    });
    expect(resolve({ photoId: OWN, focal: { x: 0.5, y: 0.1 } })?.position).toBe("50% 10%");
    expect(resolve({ photoId: NEW })).toBeNull();
  });

  it("adds an upload first, so the canvas, the picker and Checks see it at once", () => {
    const grown = withPhoto(library, photo(NEW, "blob:local"));
    expect(grown.photos.map((item) => item.row.id)).toEqual([NEW, OWN]);
    expect(companyPhotoIds(grown)).toEqual(new Set([NEW, OWN]));
    expect(libraryResolver(grown)({ photoId: NEW })?.src).toBe("blob:local");
  });

  it("accepts no uploaded photo for a site without a company", () => {
    expect(companyPhotoIds({ companyId: null, photos: [photo(OWN)] })).toEqual(new Set());
  });

  it("names placeholders", () => {
    expect(placeholderName("placeholder:about")).toBe("about");
    expect(placeholderName(OWN)).toBeNull();
  });
});
