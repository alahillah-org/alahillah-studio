import type { Locale } from "@alahillah/i18n";
import { expect, test as base } from "@playwright/test";
import { expectLangDir, expectNoHorizontalOverflow } from "./layout.ts";

/** Set per project by the preset: the site locale the project shows pages in. */
export type SiteOptions = { siteLocale: Locale };

type Fixtures = {
  /** Asserts `html[lang][dir]` for the project's locale and no horizontal overflow. */
  checkPage: () => Promise<void>;
};

export const test = base.extend<SiteOptions & Fixtures>({
  siteLocale: ["en", { option: true }],
  checkPage: async ({ page, siteLocale }, use) => {
    await use(async () => {
      await expectLangDir(page, siteLocale);
      await expectNoHorizontalOverflow(page);
    });
  },
});

export { expect };
