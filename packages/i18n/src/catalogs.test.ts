import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOCALES, MESSAGE_NAMESPACES, type Locale } from "./index.ts";
import { checkParity, placeholders, type ParityOptions } from "./parity.ts";

/** `{ <namespace>: <json> }` for one locale folder of a catalog directory. */
function loadLocale(root: URL, locale: Locale): Record<string, unknown> {
  const dir = new URL(`${locale}/`, root);
  const catalogs: Record<string, unknown> = {};
  for (const file of readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()) {
    catalogs[file.replace(/\.json$/, "")] = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
  }
  return catalogs;
}

function checkDirectory(root: URL, options?: ParityOptions): string[] {
  return checkParity(loadLocale(root, "en"), loadLocale(root, "ar"), options);
}

const MESSAGES = new URL("../messages/", import.meta.url);
const FIXTURES = new URL("../test/fixtures/", import.meta.url);

// Each language's name is written in that language, so it is the same in both catalogs.
const REAL_OPTIONS: ParityOptions = {
  latinInArabic: ["common.language.en"],
  arabicInEnglish: ["common.language.ar"],
};

describe("the real message catalogs", () => {
  it("have one file per namespace in every locale", () => {
    for (const locale of LOCALES) {
      expect(Object.keys(loadLocale(MESSAGES, locale))).toEqual([...MESSAGE_NAMESPACES].sort());
    }
  });

  // Formats every message in both languages (ICU parsing): about half a second alone, and over
  // 5 seconds under a full `pnpm verify`, where every package's tests run at once (P1-13).
  it("have the same keys and placeholders in English and Arabic, and no empty message", () => {
    expect(checkDirectory(MESSAGES, REAL_OPTIONS)).toEqual([]);
  }, 30_000);

  it("name each language in that language, for the language switch", () => {
    for (const locale of LOCALES) {
      expect(loadLocale(MESSAGES, locale).common).toMatchObject({
        language: { en: "English", ar: "العربية" },
      });
    }
  });
});

describe("checkParity", () => {
  it("fails when a key is missing in Arabic (fixture)", () => {
    expect(checkDirectory(new URL("missing-ar-key/", FIXTURES))).toEqual([
      "common.greeting.title: missing in ar",
    ]);
  });

  it("fails when Arabic has a key English doesn't", () => {
    expect(checkParity({ c: { a: "Close" } }, { c: { a: "إغلاق", b: "زيادة" } })).toEqual([
      "c.b: missing in en",
    ]);
  });

  it("fails on an empty or blank message", () => {
    expect(checkParity({ c: { a: "Close" } }, { c: { a: "  " } })).toEqual(["c.a: empty in ar"]);
  });

  it("fails when a value is not a string", () => {
    expect(checkParity({ c: { a: "Close" } }, { c: { a: 3 } })).toEqual([
      "c.a: ar value is not a string",
    ]);
  });

  it("fails when the placeholders differ", () => {
    expect(checkParity({ c: { a: "Hello {name}" } }, { c: { a: "مرحبًا {nmae}" } })).toEqual([
      "c.a: placeholders differ (en: name; ar: nmae)",
      expect.stringMatching(/^c\.a: does not format in ar/),
    ]);
  });

  it("fails when an Arabic message is not translated, or English contains Arabic", () => {
    expect(
      checkParity({ c: { a: "Close", b: "إغلاق" } }, { c: { a: "Close", b: "إغلاق" } }),
    ).toEqual([
      "c.a: the Arabic message has no Arabic letter (untranslated?)",
      "c.b: the English message contains Arabic letters",
    ]);
  });

  it("allows listed keys to keep their own script", () => {
    const names = { c: { en: "English", ar: "العربية" } };
    expect(
      checkParity(names, names, { latinInArabic: ["c.en"], arabicInEnglish: ["c.ar"] }),
    ).toEqual([]);
  });

  it("fails on an Arabic message that does not parse", () => {
    expect(
      checkParity(
        { c: { a: "{count, plural, one {# day} other {# days}}" } },
        {
          c: {
            // The closing brace of the plural is missing.
            a: "{count, plural, zero {لا أيام} one {يوم واحد} two {يومان} few {# أيام} many {# يومًا} other {# يوم}",
          },
        },
      ),
    ).toEqual([expect.stringMatching(/^c\.a: does not format in ar/)]);
  });

  it("accepts Arabic plural categories English doesn't have", () => {
    expect(
      checkParity(
        { c: { a: "{count, plural, one {# day} other {# days}}" } },
        {
          c: {
            a: "{count, plural, zero {لا أيام} one {يوم واحد} two {يومان} few {# أيام} many {# يومًا} other {# يوم}}",
          },
        },
      ),
    ).toEqual([]);
  });

  it("fails when an Arabic plural lacks a category Arabic needs", () => {
    expect(
      checkParity(
        { c: { a: "{count, plural, one {# day} other {# days}}" } },
        { c: { a: "{count, plural, one {يوم واحد} other {# يوم}}" } },
      ),
    ).toEqual(["c.a: the Arabic plural lacks zero, two, few, many"]);
  });
});

describe("placeholders", () => {
  it("finds arguments and rich-text tags, not plural branches", () => {
    expect(
      placeholders("<b>{count, plural, one {# request} other {# requests}}</b> by {name}"),
    ).toEqual({ args: ["count", "name"], tags: ["b"] });
  });

  it("reads single-word select and plural branches as text, not arguments", () => {
    expect(placeholders("{status, select, new {New} done {Done} other {Other}}")).toEqual({
      args: ["status"],
      tags: [],
    });
    expect(placeholders("{count, plural, =0 {none} one {day} other {{count} days}}")).toEqual({
      args: ["count"],
      tags: [],
    });
  });

  it("finds arguments nested in branches and skips formatted styles and quoted braces", () => {
    expect(
      placeholders(
        "{count, plural, other {{name} has {amount, number, ::currency/AED}}} '{literal}'",
      ),
    ).toEqual({ args: ["amount", "count", "name"], tags: [] });
  });
});

describe("checkParity with select", () => {
  it("accepts translated select branches", () => {
    expect(
      checkParity(
        { c: { s: "{status, select, new {New} done {Done} other {Other}}" } },
        { c: { s: "{status, select, new {جديد} done {مكتمل} other {أخرى}}" } },
      ),
    ).toEqual([]);
  });
});
