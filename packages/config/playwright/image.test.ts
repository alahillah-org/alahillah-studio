import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { PLAYWRIGHT_IMAGE, PLAYWRIGHT_VERSION } from "./image.ts";
import { playwrightCoreDir } from "./run.ts";

const require = createRequire(import.meta.url);

function versionOf(manifest: string): string {
  return JSON.parse(readFileSync(manifest, "utf8")).version;
}

describe("pinned Playwright image", () => {
  it("matches the installed @playwright/test and playwright-core", () => {
    expect(versionOf(require.resolve("@playwright/test/package.json"))).toBe(PLAYWRIGHT_VERSION);
    expect(versionOf(`${playwrightCoreDir()}/package.json`)).toBe(PLAYWRIGHT_VERSION);
  });

  it("is pinned by tag and digest", () => {
    expect(PLAYWRIGHT_IMAGE).toMatch(
      new RegExp(
        `^mcr\\.microsoft\\.com/playwright:v${PLAYWRIGHT_VERSION}-noble@sha256:[0-9a-f]{64}$`,
      ),
    );
  });
});
