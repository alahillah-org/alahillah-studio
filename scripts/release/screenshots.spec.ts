// One screenshot per page × locale × width (see screenshots.config.ts). Capture mode writes PNGs to
// SHOTS_DIR; compare mode checks each against the PNG of the same name there.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { pagesToShoot, shotName, WIDTHS } from "./screenshot-pages.ts";

const siteDir = resolve(process.env.SHOTS_SITE_DIR ?? "out");
const mode = process.env.SHOTS_MODE === "compare" ? "compare" : "capture";
const shotsDir = resolve(process.env.SHOTS_DIR ?? "shots");

for (const path of pagesToShoot(siteDir)) {
  for (const width of WIDTHS) {
    test(`${path} @ ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      // Only the release's own files: third parties (Turnstile on form pages) would make the shots
      // depend on the network and never let the page settle.
      await page.route(
        (url) => url.hostname !== "127.0.0.1",
        (route) => route.abort(),
      );
      const response = await page.goto(path, { waitUntil: "load" });
      expect(response?.status()).toBe(200);
      await page.evaluate(() => document.fonts.ready);
      const shot = await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" });
      const name = shotName(path, width);
      if (mode === "capture") {
        mkdirSync(shotsDir, { recursive: true });
        writeFileSync(join(shotsDir, name), shot);
      } else {
        expect.soft(shot).toMatchSnapshot(name);
      }
    });
  }
}
