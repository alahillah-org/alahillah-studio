// The font pair CSS files in packages/ui/fonts must self-host exactly what the engine's registry
// (FONT_PAIRS in @alahillah/engine) names, or a site would silently render in a fallback font.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  FONT_PAIR_IDS,
  FONT_PAIRS,
  fontPairCssVariables,
  type FontFamily,
  type FontPair,
} from "@alahillah/engine";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const FONTS = new URL("../fonts/", import.meta.url);

type FontFace = { family: string; weights: [number, number]; ranges: [number, number][] };

function read(file: URL | string): string {
  return readFileSync(file, "utf8");
}

/** `@import "<specifier>"` targets, in order. */
function imports(css: string): string[] {
  return [...css.matchAll(/@import\s+"([^"]+)"/g)].map((match) => match[1] ?? "");
}

/** The custom properties declared in the file's `:root` block. */
function rootVariables(css: string): Record<string, string> {
  const block = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1] ?? "",
      (match[2] ?? "").trim(),
    ]),
  );
}

function fontFaces(css: string): FontFace[] {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body = ""]) => {
    const family = /font-family:\s*'([^']+)'/.exec(body)?.[1] ?? "";
    const [low = 0, high = low] = (/font-weight:\s*([\d ]+);/.exec(body)?.[1] ?? "0")
      .trim()
      .split(/\s+/)
      .map(Number);
    const ranges = (/unicode-range:\s*([^;]+);/.exec(body)?.[1] ?? "U+0-10FFFF")
      .split(",")
      .map((range): [number, number] => {
        const [start = "0", end = start] = range.trim().replace("U+", "").split("-");
        return [parseInt(start, 16), parseInt(end, 16)];
      });
    return { family, weights: [low, high], ranges };
  });
}

function covers(faces: FontFace[], codePoint: number): boolean {
  return faces.some((face) =>
    face.ranges.some(([start, end]) => codePoint >= start && codePoint <= end),
  );
}

function familiesOf(id: FontPair): FontFamily[] {
  const { latin, arabic } = FONT_PAIRS[id];
  return [...new Set([latin.body, latin.heading, arabic.body, arabic.heading])];
}

describe.each(FONT_PAIR_IDS)("font pair %s", (id) => {
  const css = read(new URL(`${id}.css`, FONTS));
  const faces = imports(css).flatMap((specifier) => fontFaces(read(require.resolve(specifier))));

  it("imports only the packages of its families", () => {
    const packages = imports(css).map((specifier) => specifier.split("/").slice(0, 2).join("/"));
    expect(new Set(packages)).toEqual(new Set(familiesOf(id).map((family) => family.package)));
  });

  it.each(familiesOf(id).map((family) => [family.family, family] as const))(
    "self-hosts %s in the registry's weight range",
    (_name, family) => {
      const own = faces.filter((face) => face.family === family.family);
      expect(own.length).toBeGreaterThan(0);
      const [min, max] = family.weights;
      expect(Math.min(...own.map((face) => face.weights[0]))).toBeLessThanOrEqual(min);
      expect(Math.max(...own.map((face) => face.weights[1]))).toBeGreaterThanOrEqual(max);
    },
  );

  it("draws Arabic and Latin text with its own families", () => {
    const { latin, arabic } = FONT_PAIRS[id];
    const byFamily = (family: FontFamily) => faces.filter((face) => face.family === family.family);
    for (const family of [arabic.body, arabic.heading]) {
      expect(covers(byFamily(family), 0x0639), `${family.family} has Arabic (ع)`).toBe(true);
    }
    for (const family of [latin.body, latin.heading]) {
      expect(covers(byFamily(family), 0x0061), `${family.family} has Latin (a)`).toBe(true);
    }
  });

  it("defines the CSS variables the engine emits for the pair", () => {
    expect(rootVariables(css)).toEqual(fontPairCssVariables(id));
  });

  // The site renderer preloads these per page language (P1-10). Only the default pair is built in
  // the renderer's tests, so a renamed or missing file of another pair would surface only in a
  // customer's release build without this check.
  it("preloads only files that exist and that its own CSS uses, for both languages", () => {
    const preload = read(new URL(`${id}.preload.ts`, FONTS));
    const files = [...preload.matchAll(/from\s+"([^"]+\.woff2)"/g)].map((match) => match[1] ?? "");
    expect(files.length).toBeGreaterThan(0);
    const used = imports(css)
      .map((specifier) => read(require.resolve(specifier)))
      .join("\n");
    for (const file of files) {
      expect(() => require.resolve(file), file).not.toThrow();
      expect(used, `${file} is used by ${id}.css`).toContain(file.split("/").pop());
    }
    // Both lists are filled.
    expect(preload).toMatch(/en: \[[A-Za-z0-9, ]+\]/);
    expect(preload).toMatch(/ar: \[[A-Za-z0-9, ]+\]/);
  });
});

describe("all-faces.css (the editor canvas)", () => {
  it("imports every pair's faces and sets no variables", () => {
    const css = read(new URL("all-faces.css", FONTS));
    const pairs = FONT_PAIR_IDS.flatMap((id) => imports(read(new URL(`${id}.css`, FONTS))));
    expect(new Set(imports(css))).toEqual(new Set(pairs));
    expect(rootVariables(css)).toEqual({});
  });
});

describe("typography.css", () => {
  const css = read(new URL("typography.css", FONTS));

  it("uses every variable a pair defines, so a renamed variable can't drop a font", () => {
    for (const name of Object.keys(fontPairCssVariables("alexandria-noto-kufi"))) {
      expect(css).toMatch(new RegExp(`var\\(${name}[,)]`));
    }
  });

  it("defines the bubble button corner per reading direction (BUTTON_STYLES.bubble)", () => {
    // border-radius is top-left, top-right, bottom-right, bottom-left: square at the bottom end.
    expect(css).toMatch(/:root,\s*\[dir="ltr"\]\s*\{\s*--btn-bubble: 9999px 9999px 0 9999px;/);
    expect(css).toMatch(/\[dir="rtl"\]\s*\{\s*--btn-bubble: 9999px 9999px 9999px 0;/);
  });
});
