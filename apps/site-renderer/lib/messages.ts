// UI strings for the spike renderer. The type forces every key to exist in English and Arabic.
// P1-10 replaces this with the shared i18n messages (next-intl) from P1-03.
// The not-found text matches the router's built-in page (apps/router/src/pages.ts); keep them alike.
import type { Locale } from "@alahillah/i18n";

type Messages = {
  skipToContent: string;
  mainNavigation: string;
  notFoundTitle: string;
  notFoundBody: string;
  notFoundHome: string;
};

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    skipToContent: "Skip to content",
    mainNavigation: "Main navigation",
    notFoundTitle: "Page not found",
    notFoundBody: "We couldn't find the page you're looking for.",
    notFoundHome: "Go to the home page",
  },
  ar: {
    skipToContent: "انتقل إلى المحتوى",
    mainNavigation: "القائمة الرئيسية",
    notFoundTitle: "الصفحة غير موجودة",
    notFoundBody: "لم نتمكن من العثور على الصفحة التي تبحث عنها.",
    notFoundHome: "العودة إلى الصفحة الرئيسية",
  },
};

/** Each language's own name, shown on the language switch. */
export const LANGUAGE_NAME: Record<Locale, string> = { en: "English", ar: "العربية" };
