// LocalBusiness structured data, one per language, on that language's home page (plan §22;
// research note 2026-10-06-P1-10-turnstile-forms-jsonld.md section C). Google requires `name` and
// `address`; without an address in a language the page carries none. The same `@id` in every
// language says it is one business. Pure.
import type { Snapshot, SnapshotProfile } from "@alahillah/engine";
import type { Locale } from "@alahillah/i18n";
import { hrefFor } from "./routes.ts";
import { siteOrigin } from "./seo.ts";

const DAYS = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
} as const;

/** Phone numbers are stored as + and digits with spaces; schema.org wants them without spaces. */
function e164(phone: string): string {
  return `+${phone.replace(/\D/g, "")}`;
}

function hours(profile: SnapshotProfile) {
  return profile.hours.map((entry) => ({
    "@type": "OpeningHoursSpecification",
    dayOfWeek: entry.days.map((day) => DAYS[day]),
    opens: `${entry.open}:00`,
    // A closing time before the opening time runs past midnight (schema.org).
    closes: `${entry.close}:00`,
  }));
}

export function localBusiness(
  snapshot: Snapshot,
  locale: Locale,
  options: { image: string | null },
): Record<string, unknown> | null {
  const profile = snapshot.locales[locale]?.profile;
  const address = profile?.location.address;
  if (!profile || address === undefined) return null;
  const origin = siteOrigin(snapshot);
  const sameAs = Object.values(profile.social).filter((url) => url !== undefined);
  const openingHours = hours(profile);
  return {
    "@context": "https://schema.org",
    "@type": profile.businessType ?? "LocalBusiness",
    ...(origin ? { "@id": `${origin}/#business`, url: `${origin}${hrefFor(locale, [])}` } : {}),
    name: profile.name,
    // The UAE has no postal codes; the address is the company's own free text in this language.
    address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "AE" },
    ...(profile.phone ? { telephone: e164(profile.phone) } : {}),
    ...(profile.email ? { email: profile.email } : {}),
    ...(openingHours.length > 0 ? { openingHoursSpecification: openingHours } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(profile.location.mapUrl ? { hasMap: profile.location.mapUrl } : {}),
    ...(options.image && origin ? { image: `${origin}${options.image}` } : {}),
  };
}

/** U+2028 and U+2029, written as escapes so the source holds no invisible characters. */
const LINE_SEPARATORS = new RegExp("[\\u2028\\u2029]", "g");

/**
 * The text of a `<script type="application/ld+json">`. Company text can contain `</script>` or
 * `<!--`; escaping every `<` keeps it inside the script (Next.js JSON-LD guide; tested in the
 * research note). `>`, `&` and the line separators are escaped too, as JSON allows.
 */
export function jsonLdText(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(LINE_SEPARATORS, (char) => `\\u${char.charCodeAt(0).toString(16)}`);
}
