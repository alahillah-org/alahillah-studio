import { RuleTester } from "eslint";
import { afterAll, describe, it } from "vitest";
import plugin from "./plugin.js";

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
RuleTester.afterAll = afterAll;

const rule = plugin.rules["pinned-intl-locale"];
const MARKET_TAG = "ar-SA-u-nu-latn-ca-gregory";
const marketOptions = [{ allowedTags: [MARKET_TAG, "market-sa"] }];

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module" },
});

ruleTester.run("pinned-intl-locale", rule, {
  valid: [
    // The studio's pinned tags and the app locales themselves
    { code: 'const tags = { en: "en-AE", ar: "ar-AE-u-nu-latn" };' },
    { code: 'const locale = "ar";' },
    { code: 'if (locale === "ar") dir = "rtl";' },
    { code: 'new Intl.NumberFormat("ar-AE-u-nu-latn").format(1);' },
    { code: 'new Intl.DateTimeFormat("en-u-nu-latn", { year: "numeric" });' },
    { code: 'new Intl.DateTimeFormat(intlLocale("ar"));' },
    { code: 'new Intl.NumberFormat(["ar-AE-u-nu-latn", "en-AE"]);' },
    { code: 'n.toLocaleString("en-AE");' },
    { code: 'new Intl.DateTimeFormat("ar-u-ca-gregory-nu-latn");' },
    // The market tag where config allows it
    { code: `const tag = "${MARKET_TAG}";`, options: marketOptions },
    { code: `new Intl.DateTimeFormat("${MARKET_TAG}");`, options: marketOptions },
    { code: 'intlLocale("ar", "market-sa");', options: marketOptions },
    // Words that merely contain the letters
    { code: 'const label = "ar-SAR exchange";' },
    { code: 'const country = "SA";' },
  ],
  invalid: [
    { code: 'const tag = "ar-SA";', errors: [{ messageId: "saudiTag" }] },
    { code: 'const tag = "en-SA";', errors: [{ messageId: "saudiTag" }] },
    { code: 'const tag = "ar-sa";', errors: [{ messageId: "saudiTag" }] },
    { code: `const tag = "${MARKET_TAG}";`, errors: [{ messageId: "saudiTag" }] },
    { code: "const tag = `ar-SA-u-nu-latn`;", errors: [{ messageId: "saudiTag" }] },
    // Allowed tags are exact: a near miss is still refused
    {
      code: 'const tag = "ar-SA-u-nu-latn";',
      options: marketOptions,
      errors: [{ messageId: "saudiTag" }],
    },
    { code: 'const tag = "en-SA";', options: marketOptions, errors: [{ messageId: "saudiTag" }] },
    // Bare Arabic in Intl calls
    { code: 'new Intl.NumberFormat("ar").format(1);', errors: [{ messageId: "unpinnedArabic" }] },
    { code: 'Intl.DateTimeFormat("ar-AE");', errors: [{ messageId: "unpinnedArabic" }] },
    {
      code: 'Intl.NumberFormat.supportedLocalesOf(["en", "ar-EG"]);',
      errors: [{ messageId: "unpinnedArabic" }],
    },
    { code: 'date.toLocaleDateString("ar");', errors: [{ messageId: "unpinnedArabic" }] },
    { code: 'n.toLocaleString(["ar-AE"]);', errors: [{ messageId: "unpinnedArabic" }] },
    {
      code: 'new Intl.DateTimeFormat("ar-SA");',
      errors: [{ messageId: "saudiTag" }],
    },
    // The marketplace profile outside marketplace code
    { code: 'intlLocale("ar", "market-sa");', errors: [{ messageId: "marketProfile" }] },
    { code: 'formatMoney(1, "en", `market-sa`);', errors: [{ messageId: "marketProfile" }] },
  ],
});
