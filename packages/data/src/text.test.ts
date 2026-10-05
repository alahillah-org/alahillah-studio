// The same cases as supabase/tests/database/21-text-rules.test.sql, so the Zod side and the
// database side agree on every one.
import { describe, expect, it } from "vitest";
import { codePoints, hasFormatChars, isPlainText, normalizeNewlines, trimText } from "./text.ts";

describe("isPlainText (private.is_plain_text)", () => {
  it.each([
    ["Haircut", false, true],
    ["قص الشعر", false, true],
    ["", false, false],
    [" \t\u00a0\u2003\u3000 ", false, false],
    ["x".repeat(200), false, true],
    ["x".repeat(201), false, false],
    ["😀".repeat(200), false, true],
    ["a\nb", false, false],
    ["a\nb\tc", true, true],
    ["a\u2028b", false, false],
    ["a\u2029b", false, false],
    ["a\u2028b\u2029c", true, true],
    ["a\rb", true, false],
    ["a\u0007b", true, false],
    ["a\u0085b", true, false],
    ["a\u007fb", true, false],
    ["a\u202eb", true, false],
    ["a\u2067b", true, false],
    ["a\u200fb", true, true],
  ] as const)("%j (multi-line %s) -> %s", (value, multiline, expected) => {
    expect(isPlainText(value, 200, multiline)).toBe(expected);
  });
});

describe("hasFormatChars (private.has_format_chars)", () => {
  it.each(["a\u200bb", "a\u200db", "\u200fAhmed", "a\ufeffb", "a\u061cb"])(
    "finds one in %j",
    (value) => {
      expect(hasFormatChars(value)).toBe(true);
    },
  );
  it("finds none in ordinary names", () => {
    expect(hasFormatChars("Layla Hassan ليلى")).toBe(false);
  });
});

describe("trimText and friends", () => {
  it("trims Unicode white space at both ends, including U+0085, and keeps inner spaces", () => {
    expect(trimText("\u00a0 Layla \u3000\n")).toBe("Layla");
    expect(trimText("\u0085x\u0085")).toBe("x");
    expect(trimText("a \u00a0 b")).toBe("a \u00a0 b");
  });
  it("normalises line breaks to \\n", () => {
    expect(normalizeNewlines("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
  });
  it("counts code points, as Postgres length() does", () => {
    expect(codePoints("😀a")).toBe(2);
    expect("😀a".length).toBe(3);
  });
});
