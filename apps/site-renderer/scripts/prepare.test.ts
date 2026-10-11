// prepare.ts writes the favicon into public/. On a fresh checkout public/ doesn't exist until an
// image is processed, so a site without photos failed its first build (P1-11 demo rehearsal).
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { writeFavicon } from "./prepare.ts";

describe("writeFavicon", () => {
  it("creates the public folder when it doesn't exist yet", () => {
    const publicDir = join(mkdtempSync(join(tmpdir(), "prepare-")), "public");
    expect(existsSync(publicDir)).toBe(false);
    writeFavicon(publicDir, "#173B57");
    expect(readFileSync(join(publicDir, "favicon.svg"), "utf8")).toContain('fill="#173B57"');
  });
});
