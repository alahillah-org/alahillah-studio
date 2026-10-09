import { serviceCategoryUpdate, serviceUpdate } from "@alahillah/data";
import { describe, expect, it } from "vitest";
import { formProblems } from "./form-problems.ts";

const blank = { name: { en: "", ar: "" } };

describe("formProblems", () => {
  it("names the field and a translatable reason for what the database would refuse", () => {
    const checked = serviceUpdate.safeParse({
      ...blank,
      short_desc: { en: "x".repeat(301), ar: "" },
    });
    expect(checked.success).toBe(false);
    expect(formProblems(checked.error?.issues ?? [])).toEqual([
      { field: "name", kind: "required" },
      { field: "shortDesc", kind: "text" },
    ]);
  });

  it("accepts an Arabic-only name and reports one problem per field", () => {
    expect(serviceCategoryUpdate.safeParse({ name: { en: "", ar: "سجاد" } }).success).toBe(true);
    const tooLong = serviceCategoryUpdate.safeParse({
      name: { en: "x".repeat(201), ar: "y".repeat(201) },
    });
    expect(formProblems(tooLong.error?.issues ?? [])).toEqual([{ field: "name", kind: "text" }]);
  });
});
