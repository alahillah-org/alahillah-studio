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
  expired: {
    en: {
      title: "Preview expired",
      body: "This preview link has expired. Please ask us for a new one.",
    },
    ar: {
      title: "انتهت صلاحية المعاينة",
      body: "انتهت صلاحية رابط المعاينة هذا. يُرجى التواصل معنا للحصول على رابط جديد.",
    },
  },
  suspended: {
    en: {
      title: "Site unavailable",
      body: "This website is currently unavailable. Please check back later.",
    },
    ar: {
      title: "الموقع غير متاح",
      body: "هذا الموقع غير متاح حاليًا. يُرجى العودة لاحقًا.",
    },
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

/** Labels of the demo password form (P0-04). */
export const PASSWORD_TEXT = {
  en: {
    title: "Private preview",
    body: "Enter the password you received to view this preview.",
    label: "Password",
    submit: "View preview",
    wrong: "That password is not correct. Please try again.",
    tooMany: "Too many attempts. Please wait a minute and try again.",
  },
  ar: {
    title: "معاينة خاصة",
    body: "أدخل كلمة المرور التي وصلتك لعرض هذه المعاينة.",
    label: "كلمة المرور",
    submit: "عرض المعاينة",
    wrong: "كلمة المرور غير صحيحة. يُرجى المحاولة مرة أخرى.",
    tooMany: "عدد كبير جدًا من المحاولات. يُرجى الانتظار دقيقة واحدة ثم المحاولة مرة أخرى.",
  },
} satisfies Record<Locale, Record<string, string>>;

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;");
}

function languageOrder(first: Locale): Locale[] {
  return [first, ...LOCALES.filter((l) => l !== first)];
}

/**
 * The one stylesheet of the built-in pages. Their CSP allows exactly this text by its hash
 * (headers.ts PAGE_STYLE_HASH; a test fails when one changes without the other).
 */
export const PAGE_STYLE = [
  "body{margin:0;font-family:system-ui,sans-serif;line-height:1.7;color:#0f172a}",
  "main{max-width:40rem;margin:4rem auto;padding:0 1rem}section+section{margin-top:2.5rem}",
  "h1{font-size:1.75rem;margin:0 0 .5rem}p{margin:0;color:#334155}",
  "form{margin-top:2.5rem;display:grid;gap:.75rem;max-width:20rem}",
  "input{font:inherit;padding:.5rem .75rem;border:1px solid #94a3b8;border-radius:.375rem;text-align:start}",
  "label span,button span,[role=alert] span{display:block}",
  "button{font:inherit;padding:.5rem .75rem;border:0;border-radius:.375rem;background:#0369a1;color:#fff}",
  "[role=alert]{color:#b91c1c}",
].join("");

function document(first: Locale, title: string, main: string): string {
  return [
    "<!doctype html>",
    `<html lang="${first}" dir="${directionOf(first)}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${title}</title>`,
    `<style>${PAGE_STYLE}</style></head>`,
    `<body><main>${main}</main></body></html>`,
  ].join("");
}

/** `first` decides which language comes first (the request's locale, when it has one). */
export function builtInPage(page: BuiltInPage, first: Locale): string {
  const order = languageOrder(first);
  const text = BUILT_IN_TEXT[page];
  const blocks = order
    .map(
      (locale) =>
        `<section lang="${locale}" dir="${directionOf(locale)}"><h1>${text[locale].title}</h1><p>${text[locale].body}</p></section>`,
    )
    .join("");
  return document(first, order.map((l) => text[l].title).join(" · "), blocks);
}

/**
 * The demo password form, in both languages. One form, so one password field; its label and
 * button name both languages. `returnTo` is a validated same-site path (demo.ts safeReturnPath).
 */
export function passwordPage(
  first: Locale,
  options: { action: string; returnTo: string; error: "wrong" | "tooMany" | null },
): string {
  const order = languageOrder(first);
  const both = (key: keyof (typeof PASSWORD_TEXT)["en"]) =>
    order
      // One line per language, so a screen reader reads each in its own voice.
      .map((l) => `<span lang="${l}" dir="${directionOf(l)}">${PASSWORD_TEXT[l][key]}</span>`)
      .join("");
  const blocks = order
    .map(
      (l) =>
        `<section lang="${l}" dir="${directionOf(l)}"><h1>${PASSWORD_TEXT[l].title}</h1><p>${PASSWORD_TEXT[l].body}</p></section>`,
    )
    .join("");
  // A wrong password (or too many tries): the field is marked invalid and described by the
  // alert just before it.
  const alert = options.error
    ? `<p id="password-error" role="alert">${both(options.error)}</p>`
    : "";
  const invalid = options.error ? ' aria-invalid="true" aria-describedby="password-error"' : "";
  const form = [
    `<form method="post" action="${escapeAttribute(options.action)}">`,
    `<input type="hidden" name="return_to" value="${escapeAttribute(options.returnTo)}">`,
    `<label for="password">${both("label")}</label>`,
    alert,
    `<input id="password" name="password" type="password" autocomplete="current-password" required autofocus dir="auto"${invalid}>`,
    `<button type="submit">${both("submit")}</button>`,
    "</form>",
  ].join("");
  return document(first, order.map((l) => PASSWORD_TEXT[l].title).join(" · "), blocks + form);
}
