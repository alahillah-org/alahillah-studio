// Every string the emails print, in English and Arabic (CLAUDE.md rule 3). Placeholders are
// `{name}`; the renderer fills them with values it has escaped and isolated. Product names follow
// the portal's catalog: "My Business" / "أعمالي", "Al Ahillah" / "الأهلة".
import type { Localized } from "@alahillah/i18n";

export const MESSAGES = {
  agency: { en: "Al Ahillah", ar: "الأهلة" },
  portal: { en: "My Business", ar: "أعمالي" },

  // Request types, as the owner and visitor read them.
  enquiry: { en: "enquiry", ar: "استفسار" },
  quote: { en: "quote request", ar: "طلب عرض سعر" },

  // The owner's alert.
  ownerSubject: { en: "New {type} {reference}", ar: "{type} جديد {reference}" },
  ownerSubjectNamed: {
    en: "New {type} {reference} for {business}",
    ar: "{type} جديد {reference} على موقع {business}",
  },
  ownerHeading: { en: "You have a new {type}", ar: "وصلك {type} جديد" },
  ownerIntro: {
    en: "A visitor sent this through the website of {business}.",
    ar: "أرسله أحد الزوار عبر موقع {business} الإلكتروني.",
  },
  ownerIntroUnnamed: {
    en: "A visitor sent this through your website.",
    ar: "أرسله أحد الزوار عبر موقعك الإلكتروني.",
  },
  ownerButton: { en: "Open it in My Business", ar: "افتحه في «أعمالي»" },
  ownerLinkHint: {
    en: "Or copy this link into your browser:",
    ar: "أو انسخ هذا الرابط في المتصفح:",
  },
  ownerReplyHint: {
    en: "Reply to this email to write to the visitor directly.",
    ar: "ردّ على هذه الرسالة لتكتب إلى الزائر مباشرةً.",
  },
  ownerFooter: {
    en: "You receive this email because you manage this business in My Business by Al Ahillah.",
    ar: "تصلك هذه الرسالة لأنك تدير هذه الشركة في «أعمالي» من الأهلة.",
  },

  // The visitor's confirmation.
  visitorSubject: { en: "We received your request {reference}", ar: "استلمنا طلبك {reference}" },
  // No visitor-typed text in this email (a name could carry a link to anyone's inbox).
  visitorHeading: { en: "Thank you for your request", ar: "شكرًا لتواصلك معنا" },
  // "your enquiry": Arabic needs the possessive form of each type.
  yourEnquiry: { en: "your enquiry", ar: "استفسارك" },
  yourQuote: { en: "your quote request", ar: "طلبك للحصول على عرض سعر" },
  visitorIntro: {
    en: "{business} has received {yours} and will contact you soon.",
    ar: "تم استلام {yours} لدى {business}، وسيتم التواصل معك قريبًا.",
  },
  visitorIntroUnnamed: {
    en: "We have received {yours} and will contact you soon.",
    ar: "تم استلام {yours}، وسيتم التواصل معك قريبًا.",
  },
  visitorReplyHint: {
    en: "To add anything, reply to this email.",
    ar: "لإضافة أي تفاصيل، ردّ على هذه الرسالة.",
  },
  visitorFooter: {
    en: "Al Ahillah sent this email for the business because you sent a form on its website.",
    ar: "أرسلت شركة الأهلة هذه الرسالة نيابةً عن الشركة لأنك أرسلت نموذجًا عبر موقعها الإلكتروني.",
  },

  // Detail rows.
  reference: { en: "Reference", ar: "الرقم المرجعي" },
  received: { en: "Received", ar: "تاريخ الاستلام" },
  name: { en: "Name", ar: "الاسم" },
  phone: { en: "Phone", ar: "الهاتف" },
  email: { en: "Email", ar: "البريد الإلكتروني" },
  service: { en: "Service", ar: "الخدمة" },
  message: { en: "Message", ar: "الرسالة" },
  language: { en: "Website language", ar: "لغة الموقع" },
  languageEn: { en: "English", ar: "الإنجليزية" },
  languageAr: { en: "Arabic", ar: "العربية" },

  // Test and demo submissions (they only ever reach the agency's test inbox).
  testSubject: { en: "[TEST] {subject}", ar: "[تجريبي] {subject}" },
  testBanner: {
    en: "Test submission from a demo or test site. No real customer is waiting.",
    ar: "طلب تجريبي من موقع تجريبي. لا يوجد عميل حقيقي بانتظار الرد.",
  },
} as const satisfies Record<string, Localized>;

export type MessageKey = keyof typeof MESSAGES;
