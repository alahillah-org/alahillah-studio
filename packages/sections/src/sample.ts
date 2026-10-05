// A sample company for the studio gallery, the editor canvas and tests (plan §13.1 shape). It is
// fictional; template defaults use the same placeholder photos.
import { directionOf, pickLocalized, type Locale, type Localized } from "@alahillah/i18n";
import type { SectionContext, ServiceItem, SiteInfo } from "./core/context.ts";
import { placeholderResolver } from "./core/image.tsx";
import { labelsFor } from "./core/labels.ts";

const NAV: { id: string; label: Localized; slug: Localized }[] = [
  { id: "home", label: { en: "Home", ar: "الرئيسية" }, slug: { en: "", ar: "" } },
  {
    id: "services",
    label: { en: "Services", ar: "الخدمات" },
    slug: { en: "services", ar: "services" },
  },
  { id: "about", label: { en: "About", ar: "من نحن" }, slug: { en: "about", ar: "about" } },
  {
    id: "contact",
    label: { en: "Contact", ar: "تواصل معنا" },
    slug: { en: "contact", ar: "contact" },
  },
];

const SERVICES: (Omit<ServiceItem, "name" | "description" | "priceLabel"> & {
  name: Partial<Localized>;
  description: Localized;
  priceLabel: Localized;
})[] = [
  {
    id: "deep-cleaning",
    name: { en: "Deep cleaning", ar: "تنظيف عميق" },
    description: { en: "Every room, top to bottom.", ar: "كل غرفة من الأعلى إلى الأسفل." },
    priceLabel: { en: "From AED 350", ar: "ابتداءً من 350 د.إ" },
    category: "home",
    featured: true,
    photo: { photoId: "placeholder:service-1", alt: "" },
  },
  {
    id: "sofa-cleaning",
    name: { en: "Sofa and carpet cleaning", ar: "تنظيف الكنب والسجاد" },
    description: { en: "Steam cleaning for fabrics.", ar: "تنظيف بالبخار للأقمشة." },
    priceLabel: { en: "From AED 150", ar: "ابتداءً من 150 د.إ" },
    category: "home",
    featured: true,
    photo: { photoId: "placeholder:service-2", alt: "" },
  },
  {
    id: "office-cleaning",
    name: { en: "Office cleaning", ar: "تنظيف المكاتب" },
    description: { en: "Daily or weekly visits.", ar: "زيارات يومية أو أسبوعية." },
    priceLabel: { en: "On request", ar: "حسب الطلب" },
    category: "business",
    featured: true,
    photo: { photoId: "placeholder:service-3", alt: "" },
  },
  {
    id: "window-cleaning",
    name: { en: "Window cleaning", ar: "تنظيف النوافذ" },
    description: { en: "Inside and out.", ar: "من الداخل والخارج." },
    priceLabel: { en: "From AED 120", ar: "ابتداءً من 120 د.إ" },
    category: "home",
    featured: false,
    photo: { photoId: "placeholder:service-4", alt: "" },
  },
  {
    id: "move-out",
    name: { en: "Move-out cleaning", ar: "تنظيف عند الانتقال" },
    description: { en: "Ready for the next tenant.", ar: "جاهز للمستأجر التالي." },
    priceLabel: { en: "From AED 600", ar: "ابتداءً من 600 د.إ" },
    category: "home",
    featured: false,
    photo: { photoId: "placeholder:service-5", alt: "" },
  },
  {
    // English only: it never appears on Arabic pages (ADR-0007).
    id: "pest-control",
    name: { en: "Pest control" },
    description: { en: "Safe treatments.", ar: "علاجات آمنة." },
    priceLabel: { en: "From AED 250", ar: "ابتداءً من 250 د.إ" },
    category: "business",
    featured: false,
    photo: { photoId: "placeholder:service-6", alt: "" },
  },
];

function href(locale: Locale, slug: string): string {
  return slug === "" ? `/${locale}/` : `/${locale}/${slug}/`;
}

export function sampleSite(locale: Locale, currentPage = "home"): SiteInfo {
  return {
    name: locale === "ar" ? "برايت كلين" : "Bright Clean",
    phone: "+971 4 123 4567",
    whatsapp: "+971 50 123 4567",
    email: "hello@brightclean.example",
    address: locale === "ar" ? "شارع الشيخ زايد، دبي، الإمارات" : "Sheikh Zayed Road, Dubai, UAE",
    mapUrl: "https://maps.google.com/?q=25.2048,55.2708",
    hours: [
      { days: ["sat", "sun", "mon", "tue", "wed", "thu"], open: "08:00", close: "20:00" },
      { days: ["fri"], open: "14:00", close: "20:00" },
    ],
    social: {
      instagram: "https://instagram.com/example",
      facebook: "https://facebook.com/example",
    },
    nav: NAV.map((item) => ({
      label: item.label[locale],
      href: href(locale, item.slug[locale]),
      current: item.id === currentPage,
    })),
    homeHref: href(locale, ""),
    pageHrefs: Object.fromEntries(NAV.map((item) => [item.id, href(locale, item.slug[locale])])),
  };
}

export function sampleServices(locale: Locale): ServiceItem[] {
  return SERVICES.flatMap((service) => {
    const name = pickLocalized(service.name, locale);
    if (!name) return [];
    return [
      {
        ...service,
        name,
        description: service.description[locale],
        priceLabel: service.priceLabel[locale],
        href: href(locale, `services/${service.id}`),
      },
    ];
  });
}

export function sampleContext(locale: Locale, placeholderBaseUrl: string): SectionContext {
  return {
    locale,
    dir: directionOf(locale),
    site: sampleSite(locale),
    services: sampleServices(locale),
    resolveImage: placeholderResolver(placeholderBaseUrl),
    labels: labelsFor(locale),
    year: 2026,
  };
}
