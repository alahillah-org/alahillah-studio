// When a request arrived, in Dubai time: relative ("5 minutes ago", "قبل 5 دقائق") plus the exact
// date and time. use-intl's formatter with the pinned Intl tag (Western digits, Gregorian), as the
// portal's provider uses (docs/research/2026-10-12-P1-14-routing-and-data.md section 4).
import { intlLocale, type Locale } from "@alahillah/i18n";
import { createFormatter } from "use-intl";

export const TIME_ZONE = "Asia/Dubai";

export function formatWhen(
  at: Date,
  now: Date,
  locale: Locale,
): { relative: string; absolute: string } {
  const format = createFormatter({ locale: intlLocale(locale), timeZone: TIME_ZONE });
  return {
    relative: format.relativeTime(at, now),
    absolute: format.dateTime(at, { dateStyle: "medium", timeStyle: "short" }),
  };
}
