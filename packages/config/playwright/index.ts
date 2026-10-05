// Shared Playwright preset (docs/testing.md). Each app's playwright.config.ts calls
// defineE2EConfig() and imports `test`/`expect` from here.
import { fileURLToPath } from "node:url";
import { LOCALES, type Locale } from "@alahillah/i18n";
import { defineConfig, type PlaywrightTestConfig } from "@playwright/test";
import type { SiteOptions } from "./fixtures.ts";

export { expect, test, type SiteOptions } from "./fixtures.ts";
export { expectLangDir, expectNoHorizontalOverflow, findHorizontalOverflow } from "./layout.ts";
export {
  expectAccessible,
  expectVisibleFocus,
  settle,
  WCAG_TAGS,
  type AccessibleOptions,
} from "./a11y.ts";

export const VIEWPORTS = {
  mobile: { width: 360, height: 800 },
  desktop: { width: 1280, height: 800 },
} as const;

const BROWSER_LOCALE: Record<Locale, string> = { en: "en-AE", ar: "ar-AE" };

/**
 * True when `pnpm e2e` connected the tests to the browser in the pinned Docker image
 * (playwright/run.ts). Only that browser may compare or write screenshot baselines.
 */
export const pinnedBrowser = Boolean(
  process.env["E2E_PINNED_BROWSER"] && process.env["PW_TEST_CONNECT_WS_ENDPOINT"],
);

export type E2EConfigOptions = {
  /** Origin the tests open, e.g. http://127.0.0.1:3110. */
  baseURL?: string;
  /** Locales to create projects for (default: both). The studio UI is English only (plan §15.4). */
  locales?: readonly Locale[];
  /** Default ./e2e. */
  testDir?: string;
  webServer?: PlaywrightTestConfig["webServer"];
};

/** Projects `<locale>-mobile` (360 px) and `<locale>-desktop` (1280 px) for each locale. */
export function defineE2EConfig(options: E2EConfigOptions = {}) {
  const { baseURL, locales = LOCALES, testDir = "./e2e", webServer } = options;
  const ci = Boolean(process.env["CI"]);
  // In CI a missing connection would turn every screenshot assertion into a silent pass.
  if (ci && !pinnedBrowser) {
    throw new Error("In CI, run browser tests with `pnpm e2e` (the pinned browser).");
  }
  if (!pinnedBrowser && process.env["TEST_WORKER_INDEX"] === undefined) {
    console.warn(
      "Not connected to the pinned browser: screenshot assertions are skipped. Run `pnpm e2e` (Docker) to check them.",
    );
  }
  return defineConfig<SiteOptions>({
    testDir,
    // One baseline per project, no platform suffix: baselines only ever come from the pinned image.
    snapshotPathTemplate: "{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}",
    fullyParallel: true,
    forbidOnly: ci,
    // Flaky tests are fixed or quarantined with an issue, never retried silently (docs/testing.md).
    retries: 0,
    reporter: [ci ? ["github"] : ["list"], ["html", { open: "never" }]],
    ignoreSnapshots: !pinnedBrowser,
    // A missing baseline fails; `pnpm e2e:update` passes --update-snapshots to write it.
    updateSnapshots: "none",
    expect: { toHaveScreenshot: { animations: "disabled", caret: "hide", scale: "css" } },
    use: {
      ...(baseURL ? { baseURL } : {}),
      browserName: "chromium",
      timezoneId: "Asia/Dubai",
      colorScheme: "light",
      trace: "retain-on-failure",
    },
    projects: locales.flatMap((locale) =>
      (["mobile", "desktop"] as const).map((size) => ({
        name: `${locale}-${size}`,
        // Tag a test @desktop-only when it needs laptop-sized chrome (say why in the test).
        ...(size === "mobile" ? { grepInvert: /@desktop-only/ } : {}),
        use: {
          siteLocale: locale,
          locale: BROWSER_LOCALE[locale],
          viewport: VIEWPORTS[size],
          deviceScaleFactor: 1,
          isMobile: false,
          hasTouch: false,
        },
      })),
    ),
    ...(webServer ? { webServer } : {}),
  });
}

/**
 * Command that serves a static export (e.g. the site renderer's out/) on 127.0.0.1. `node` runs
 * the server directly so Playwright's stop signal reaches it.
 */
export function staticServerCommand(directory: string, port: number): string {
  const server = fileURLToPath(new URL("./static-server.ts", import.meta.url));
  return `node ${JSON.stringify(server)} ${JSON.stringify(directory)} ${port}`;
}
