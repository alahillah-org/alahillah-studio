// What a section receives besides its own props. The host (studio gallery, editor canvas or the
// site renderer) builds it; sections never fetch data or read env vars (plan §13.2).
import type { Direction, Locale } from "@alahillah/i18n";
import type { ReactNode } from "react";
import type { SectionLabels } from "./labels.ts";

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type SocialNetwork = "instagram" | "facebook" | "tiktok" | "x" | "linkedin" | "youtube";

/** A photo reference with its alt text already in the page's language. */
export type LocalizedPhoto = {
  photoId: string;
  alt?: ReactNode;
  focal?: { x: number; y: number } | undefined;
};

/**
 * Image variants ready for `<picture>`/`<img>`. `src`/`srcSet` are the fallback every browser can
 * show (JPEG, or WebP for photos with transparency); `sources` lists better formats first (AVIF).
 */
export type ResolvedImage = {
  src: string;
  srcSet?: string;
  sources?: { type: string; srcSet: string }[];
  width: number;
  height: number;
  alt: string;
  /** CSS object-position from the focal point. */
  position: string;
};

export type NavItem = { label: string; href: string; current: boolean };

/** The current page in another published language (the header's language switch). */
export type LanguageLink = { locale: Locale; href: string; label: string };

/** A service in the page's language, as the catalog provides it. */
export type ServiceItem = {
  id: string;
  name: string;
  description?: string;
  priceLabel?: string;
  category: string | null;
  featured: boolean;
  photo?: LocalizedPhoto;
  /** The service's detail page, when the site has one. */
  href?: string;
};

/** The company profile in the page's language (from site.json, plan §13.1). */
export type SiteInfo = {
  name: string;
  /** E.164, e.g. +97141234567. */
  phone?: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  /** A maps link the company chose (Google Maps share link, for example). */
  mapUrl?: string;
  hours: { days: Weekday[]; open: string; close: string }[];
  social: Partial<Record<SocialNetwork, string>>;
  nav: NavItem[];
  homeHref: string;
  /** Each page's URL in this language, by page id (for "page" actions). */
  pageHrefs: Record<string, string>;
  /** Other languages of the site, to switch to. None in the studio. */
  languages?: LanguageLink[];
};

/** Where forms post and the Turnstile widget they use (build config of a site release). */
export type FormsConfig = {
  /** The api Worker's origin, e.g. https://api.alahillah.com (no path, no trailing slash). */
  apiUrl: string;
  /** The site's Turnstile widget (its group's public site key). */
  turnstileSiteKey: string;
};

export type SectionContext = {
  locale: Locale;
  dir: Direction;
  site: SiteInfo;
  /** The catalog in the page's language, in display order. */
  services: ServiceItem[];
  /** On a service's detail page: that service (ServiceDetail renders it). */
  currentService?: ServiceItem | undefined;
  resolveImage: (photo: LocalizedPhoto) => ResolvedImage | null;
  labels: SectionLabels;
  /** The year shown in the footer, from the build (sections never read the clock). */
  year: number;
  /** Where forms post (P1-10). Undefined renders the forms disabled (studio, demos without forms). */
  forms?: FormsConfig | undefined;
  /** True on the editor canvas: links don't navigate and interactive parts stay static. */
  editing?: boolean;
  /** The site shows the floating contact button (P1-19): the footer leaves room for it. */
  floatingContact?: boolean;
};
