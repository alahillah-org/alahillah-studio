// Built-in pages for when there is no site page to serve: an unknown hostname, a broken route,
// or a release without its own 404 page. They are neutral (no site branding) and bilingual:
// both languages on one page, each block with its own lang and dir.
// The not-found text matches the site renderer's (apps/site-renderer/lib/messages.ts).
import { directionOf, LOCALES, type Locale } from "@alahillah/i18n";

type Text = { title: string; body: string };

export const BUILT_IN_TEXT = {
  notFound: {
    en: { title: "Page not found", body: "We couldn't find the page you're looking for." },
    ar: { title: "الصفحة غير موجودة", body: "لم نتمكن من العثور على الصفحة التي تبحث عنها." },
  },
  unknownSite: {
    en: { title: "Site not found", body: "There is no website at this address." },
    ar: { title: "الموقع غير موجود", body: "لا يوجد موقع إلكتروني على هذا العنوان." },
  },
  unavailable: {
    en: {
      title: "Site unavailable",
      body: "This website is temporarily unavailable. Please try again later.",
    },
    ar: {
      title: "الموقع غير متاح",
      body: "هذا الموقع غير متاح مؤقتًا. يُرجى المحاولة لاحقًا.",
    },
  },
} satisfies Record<string, Record<Locale, Text>>;

export type BuiltInPage = keyof typeof BUILT_IN_TEXT;

/** `first` decides which language comes first (the request's locale, when it has one). */
export function builtInPage(page: BuiltInPage, first: Locale): string {
  const order = [first, ...LOCALES.filter((l) => l !== first)];
  const text = BUILT_IN_TEXT[page];
  const blocks = order
    .map(
      (locale) =>
        `<section lang="${locale}" dir="${directionOf(locale)}"><h1>${text[locale].title}</h1><p>${text[locale].body}</p></section>`,
    )
    .join("");
  return [
    "<!doctype html>",
    `<html lang="${first}" dir="${directionOf(first)}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${order.map((l) => text[l].title).join(" · ")}</title>`,
    "<style>body{margin:0;font-family:system-ui,sans-serif;line-height:1.7;color:#0f172a}",
    "main{max-width:40rem;margin:4rem auto;padding:0 1rem}section+section{margin-top:2.5rem}",
    "h1{font-size:1.75rem;margin:0 0 .5rem}p{margin:0;color:#334155}</style></head>",
    `<body><main>${blocks}</main></body></html>`,
  ].join("");
}
