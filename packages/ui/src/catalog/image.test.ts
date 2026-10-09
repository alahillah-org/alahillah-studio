import { describe, expect, it } from "vitest";
import { fitWithin, sniffImage } from "./image.ts";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((part) =>
      typeof part === "string" ? [...part].map((c) => c.charCodeAt(0)) : part,
    ),
  );

describe("sniffImage (acceptance criterion 2: by magic bytes, not the name)", () => {
  it.each([
    ["jpeg", bytes([0xff, 0xd8, 0xff, 0xe0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
    ["png", bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0, 0, 0, 0, 0, 0, 0, 0])],
    ["webp", bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 ")],
    ["heic", bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0])],
    ["heic", bytes([0, 0, 0, 0x18], "ftypmif1", [0, 0, 0, 0])],
    ["avif", bytes([0, 0, 0, 0x18], "ftypavif", [0, 0, 0, 0])],
    ["unknown", bytes("GIF89a", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
    ["unknown", bytes('<svg xmlns="http')],
    ["unknown", bytes("%PDF-1.7", [0, 0, 0, 0, 0, 0, 0, 0])],
    ["unknown", new Uint8Array()],
  ] as const)("recognises %s", (kind, header) => {
    expect(sniffImage(header)).toBe(kind);
  });
});

describe("fitWithin", () => {
  it("downscales to a 2560 px edge and never upscales", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2560, height: 1920 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1920, height: 2560 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
