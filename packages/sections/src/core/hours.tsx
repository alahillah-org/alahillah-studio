// Opening hours, formatted per language with @alahillah/i18n (ar-AE-u-nu-latn: Western digits).
import { formatDate, type Locale } from "@alahillah/i18n";
import type { SiteInfo, Weekday } from "./context.ts";
import type { SectionLabels } from "./labels.ts";

const WEEK: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
// 2024-01-01 was a Monday: WEEK[i] falls on 2024-01-0(1+i).
const dayDate = (day: Weekday) => new Date(Date.UTC(2024, 0, 1 + WEEK.indexOf(day), 12));

export function dayName(day: Weekday, locale: Locale): string {
  return formatDate(dayDate(day), locale, {
    dateStyle: undefined,
    weekday: "long",
    timeZone: "UTC",
  });
}

/** "08:00" → "8:00 AM" / "8:00 ص". */
export function timeLabel(time: string, locale: Locale): string {
  const [hours, minutes] = time.split(":").map(Number);
  return formatDate(new Date(Date.UTC(2024, 0, 1, hours ?? 0, minutes ?? 0)), locale, {
    dateStyle: undefined,
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

/** Days in the order stored; a run of 3+ consecutive days becomes "Saturday – Thursday". */
export function daysLabel(days: readonly Weekday[], locale: Locale): string {
  const consecutive = days.every(
    (day, index) =>
      index === 0 || WEEK.indexOf(day) === (WEEK.indexOf(days[index - 1] as Weekday) + 1) % 7,
  );
  const first = days[0];
  const last = days[days.length - 1];
  if (consecutive && days.length >= 3 && first && last) {
    return `${dayName(first, locale)} – ${dayName(last, locale)}`;
  }
  return days.map((day) => dayName(day, locale)).join(locale === "ar" ? "، " : ", ");
}

export function HoursList({
  hours,
  locale,
  labels,
  className,
}: {
  hours: SiteInfo["hours"];
  locale: Locale;
  labels: SectionLabels;
  className?: string | undefined;
}) {
  if (hours.length === 0) return null;
  return (
    <dl className={className} aria-label={labels.openingHours}>
      {hours.map((row, index) => (
        <div key={index} className="flex flex-wrap justify-between gap-x-4 py-1">
          <dt>{daysLabel(row.days, locale)}</dt>
          <dd>
            <bdi>
              {timeLabel(row.open, locale)} – {timeLabel(row.close, locale)}
            </bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
