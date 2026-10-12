// Sample requests for the studio's /dev/emails preview and the snapshot tests. Made-up people and
// numbers (the 555 range), never real data. The Arabic sample mixes directions on purpose: an
// Arabic name, a UAE phone number, a Latin email and a message with both scripts.
import type { RequestEmailData } from "./render.ts";

const RECEIVED_AT = new Date(Date.UTC(2026, 9, 11, 8, 30, 0)); // 12:30 in Dubai

export const SAMPLE_REQUESTS = {
  quote: {
    reference: "QT-0042",
    type: "quote",
    receivedAt: RECEIVED_AT,
    websiteLocale: "ar",
    businessName: { en: "Palm Grooming", ar: "بالم للعناية" },
    customer: { name: "مريم الهاشمي", phone: "+971 55 555 0142", email: "mariam@example.com" },
    message: "أحتاج موعدًا يوم السبت.\nهل يتوفر Haircut + beard trim؟",
    serviceName: { en: "Haircut", ar: "قص الشعر" },
    portalUrl: "https://portal.alahillah.com/requests/00000000-0000-4000-f000-000000000042",
    canReply: true,
    isTest: false,
  },
  enquiry: {
    reference: "TEST-EQ-0007",
    type: "enquiry",
    receivedAt: RECEIVED_AT,
    websiteLocale: "en",
    businessName: { en: "Palm Grooming", ar: "بالم للعناية" },
    customer: { name: "Sam <Lee> & Co", phone: null, email: "sam@example.com" },
    message: "Do you open on Fridays?",
    serviceName: null,
    portalUrl: "https://portal.alahillah.com/requests/00000000-0000-4000-f000-000000000007",
    // A test email goes to the test inbox, without a Reply-To.
    canReply: false,
    isTest: true,
  },
} as const satisfies Record<string, RequestEmailData>;
