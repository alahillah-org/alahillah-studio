import { describe, expect, it } from "vitest";
import { DataError, NotFoundError } from "@alahillah/data";
import { failureKey, itemLabel, missingArabic, moved, textOf } from "./use-catalog.ts";

const list = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("moved (reorder)", () => {
  it("moves an item one place up or down", () => {
    expect(moved(list, "c", -1).map((item) => item.id)).toEqual(["a", "c", "b"]);
    expect(moved(list, "a", 1).map((item) => item.id)).toEqual(["b", "a", "c"]);
  });

  it("leaves the ends and unknown ids alone, without changing the input", () => {
    expect(moved(list, "a", -1).map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(moved(list, "c", 1).map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(moved(list, "x", 1).map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(list.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("missing Arabic (acceptance criterion 4)", () => {
  it("warns when the Arabic name is missing or blank", () => {
    expect(missingArabic({ en: "Window cleaning" })).toBe(true);
    expect(missingArabic({ en: "Window cleaning", ar: "  " })).toBe(true);
    expect(missingArabic({ en: "Window cleaning", ar: "تنظيف النوافذ" })).toBe(false);
    expect(missingArabic(null)).toBe(true);
  });

  it("reads text of a localized column", () => {
    expect(textOf({ en: "A", ar: "ب" }, "ar")).toBe("ب");
    expect(textOf({ en: "A" }, "ar")).toBe("");
    expect(textOf("not an object", "en")).toBe("");
  });
});

describe("itemLabel (what the editors call an item)", () => {
  it("uses the interface language, else the other name so items stay distinguishable", () => {
    const both = { en: "Sofas", ar: "كنب" };
    expect(itemLabel(both, "ar")).toBe("كنب");
    expect(itemLabel(both, "en")).toBe("Sofas");
    expect(itemLabel({ en: "Sofas" }, "ar")).toBe("Sofas");
    expect(itemLabel({ ar: "كنب", en: "" }, "en")).toBe("كنب");
  });
});

describe("failureKey (what a failed write tells the user)", () => {
  it("says 'not allowed' for RLS refusals and missing rows, and never shows database wording", () => {
    expect(failureKey(new DataError("updateService", { message: "x", code: "42501" }))).toBe(
      "notAllowed",
    );
    expect(failureKey(new NotFoundError("updateService"))).toBe("notAllowed");
    // Storage refusing an upload into another company's folder.
    expect(failureKey(new DataError("uploadPhoto", { message: "denied", code: "403" }))).toBe(
      "notAllowed",
    );
    expect(
      failureKey(
        new DataError("uploadPhoto", {
          message: "new row violates row-level security policy",
          code: "400",
        }),
      ),
    ).toBe("notAllowed");
    expect(
      failureKey(new DataError("createService", { message: 'violates check "name_valid"' })),
    ).toBe("genericError");
    expect(failureKey(new Error("network"))).toBe("genericError");
  });
});
