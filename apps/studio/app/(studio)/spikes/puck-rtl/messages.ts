/**
 * Spike-only UI strings in both languages. next-intl arrives in P1-03; until
 * then this map keeps the "no hard-coded UI strings" rule. The editor chrome
 * uses UI_LOCALE; section labels use the page (content) locale.
 */
import type { Locale } from "@alahillah/i18n";

const en = {
  callUs: "Call us",
  pageTitle: "P0-01 spike: Puck + Arabic editing",
  spikeNav: "Spike approaches",
  approachA: "A: two-language field",
  approachB: "B: one language at a time",
  editingLanguage: "Editing language",
  english: "English",
  arabic: "العربية",
  storedJson: "Stored document ({en, ar})",
  englishInput: "English",
  arabicInput: "Arabic",
  englishReference: "EN:",
  hero: "Hero",
  featureList: "Feature list",
  faq: "FAQ",
  variant: "Variant",
  centered: "Centered",
  split: "Split",
  title: "Title",
  subtitle: "Subtitle",
  phone: "Phone",
  heading: "Heading",
  items: "Items",
  text: "Text",
  price: "Price (AED)",
  question: "Question",
  answer: "Answer",
  pageTitleField: "Page title",
} as const;

export type MessageKey = keyof typeof en;

const ar: Record<MessageKey, string> = {
  callUs: "اتصل بنا",
  pageTitle: "تجربة P0-01: محرر Puck مع العربية",
  spikeNav: "طرق التجربة",
  approachA: "أ: حقل بلغتين",
  approachB: "ب: لغة واحدة في كل مرة",
  editingLanguage: "لغة التحرير",
  english: "English",
  arabic: "العربية",
  storedJson: "المستند المحفوظ ({en, ar})",
  englishInput: "الإنجليزية",
  arabicInput: "العربية",
  englishReference: "EN:",
  hero: "البانر الرئيسي",
  featureList: "قائمة المزايا",
  faq: "الأسئلة الشائعة",
  variant: "النمط",
  centered: "توسيط",
  split: "عمودان",
  title: "العنوان",
  subtitle: "العنوان الفرعي",
  phone: "الهاتف",
  heading: "عنوان القسم",
  items: "العناصر",
  text: "النص",
  price: "السعر (درهم)",
  question: "السؤال",
  answer: "الإجابة",
  pageTitleField: "عنوان الصفحة",
};

const messages: Record<Locale, Record<MessageKey, string>> = { en, ar };

/** Language of the editor chrome (staff UI). */
export const UI_LOCALE: Locale = "en";

export function t(key: MessageKey, locale: Locale = UI_LOCALE): string {
  return messages[locale][key];
}
