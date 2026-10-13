import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadSite } from "./loader.ts";
import { parseSnapshot, snapshotLocales } from "./snapshot-schema.ts";
import { buildSnapshot, serializeSnapshot, SnapshotError, type Snapshot } from "./snapshot.ts";
import { createSectionRegistry } from "./upgrades.ts";

const sectionRegistry = createSectionRegistry([], { allowUnknown: true });
const loaded = loadSite(join(import.meta.dirname, "..", "fixtures", "sites", "valid-site"), {
  sectionRegistry,
});
const serviceId = "00000000-0000-4000-8000-000000000001";
const photoId = "00000000-0000-4000-8000-000000000002";

function built(): Snapshot {
  return buildSnapshot({
    site: {
      ...loaded.site,
      profile: { ...loaded.site.profile, businessType: "ClothingStore" },
    },
    pages: loaded.pages,
    catalog: {
      services: [
        {
          id: serviceId,
          name: { en: "Alterations", ar: "تعديلات" },
          photo: { id: photoId, alt: { en: "Needle", ar: "إبرة" }, focal: { x: 0.5, y: 0.4 } },
          category: null,
          featured: true,
          sort: 1,
        },
      ],
    },
    engineVersion: "fd7e95b",
    sectionRegistry,
  });
}

/** The snapshot as the renderer reads it: through its bytes. */
function asRead(snapshot: Snapshot): Record<string, unknown> {
  return JSON.parse(serializeSnapshot(snapshot)) as Record<string, unknown>;
}

type Path = readonly (string | number)[];

/** Walks a parsed JSON value; every step must exist (a typo in a test path fails loudly). */
function at(value: unknown, path: Path): Record<string | number, unknown> {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null || !(key in current)) {
      throw new Error(`test path ${path.join(".")} not found`);
    }
    current = (current as Record<string | number, unknown>)[key];
  }
  if (typeof current !== "object" || current === null) throw new Error("not an object");
  return current as Record<string | number, unknown>;
}

/** The built snapshot's JSON with one property set (`undefined` deletes it). */
function edited(path: Path, value: unknown): unknown {
  const json = asRead(built());
  const parent = at(json, path.slice(0, -1));
  const key = path[path.length - 1];
  if (key === undefined) throw new Error("empty path");
  if (value === undefined) delete parent[key];
  else parent[key] = value;
  return json;
}

describe("parseSnapshot", () => {
  it("accepts what buildSnapshot writes, unchanged", () => {
    const snapshot = built();
    expect(parseSnapshot(asRead(snapshot))).toEqual(asRead(snapshot));
    expect(snapshotLocales(snapshot)).toEqual(["en", "ar"]);
    expect(snapshot.locales.ar?.profile["businessType"]).toBe("ClothingStore");
  });

  it("fails on another snapshot version, with a readable message", () => {
    const old = edited(["snapshotVersion"], 2);
    expect(() => parseSnapshot(old)).toThrow(SnapshotError);
    expect(() => parseSnapshot(old)).toThrow(/snapshotVersion/);
  });

  it("fails when theme variables don't match the theme values (no arbitrary CSS)", () => {
    const tampered = edited(
      ["site", "theme", "cssVariables", "--color-primary"],
      "red; background: url(//evil)",
    );
    expect(() => parseSnapshot(tampered)).toThrow(/do not match the theme values/);
  });

  it("refuses token variables the theme doesn't set, and unknown floating buttons (P1-19)", () => {
    const injected = edited(
      ["site", "theme", "cssVariables", "--btn-radius"],
      "0;background:url(//evil)",
    );
    expect(() => parseSnapshot(injected)).toThrow(/do not match the theme values/);
    const floating = edited(["site", "floatingContact"], "sms");
    expect(() => parseSnapshot(floating)).toThrow(SnapshotError);
  });

  it("fails on a locale without a home page, or a default locale that isn't published", () => {
    const pages = asRead(built());
    const enPages = at(pages, ["locales", "en"])["pages"] as { slug: string }[];
    const noHome = edited(
      ["locales", "en", "pages"],
      enPages.filter((p) => p.slug !== ""),
    );
    expect(() => parseSnapshot(noHome)).toThrow(/no home page/);
    const defaultGone = edited(["locales", "ar"], undefined);
    expect(() => parseSnapshot(defaultGone)).toThrow(/must be a published locale/);
    const none = edited(["locales"], {});
    expect(() => parseSnapshot(none)).toThrow(/no locale is published/);
  });

  it("fails on blank text, unknown keys, bad photo ids and duplicate slugs", () => {
    expect(() => parseSnapshot(edited(["locales", "ar", "profile", "name"], "  "))).toThrow(
      /must not be blank/,
    );
    expect(() => parseSnapshot(edited(["locales", "en", "secret"], "x"))).toThrow(SnapshotError);
    expect(() =>
      parseSnapshot(
        edited(["locales", "en", "catalog", "services", 0, "photo", "photoId"], "../../etc/passwd"),
      ),
    ).toThrow(/a photo id or placeholder/);
    expect(() => parseSnapshot(edited(["locales", "en", "pages", 1, "slug"], ""))).toThrow(
      /duplicate slug/,
    );
  });

  it("fails on a page section missing from the type@_v manifest (it would vanish silently)", () => {
    const stray = edited(["locales", "en", "pages", 0, "content", 0, "type"], "Carousel3D");
    expect(() => parseSnapshot(stray)).toThrow(/Carousel3D@1 is not in the snapshot's sections/);
    const other = edited(["locales", "ar", "pages", 0, "content", 0, "props", "_v"], 2);
    expect(() => parseSnapshot(other)).toThrow(/@2 is not in the snapshot's sections/);
  });

  it("refuses a business type outside the schema.org list", () => {
    const unknown = edited(["locales", "en", "profile", "businessType"], "Casino");
    expect(() => parseSnapshot(unknown)).toThrow(/businessType/);
  });
});
