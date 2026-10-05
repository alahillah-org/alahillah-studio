import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { ReactNode } from "react";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { Projected, SectionArgs } from "../core/define.ts";
import { HoursList } from "../core/hours.tsx";
import { formatPhone, telHref, whatsappHref } from "../core/phone.ts";
import { Container, cx, headingId, Paragraphs, SectionShell } from "../core/ui.tsx";
import { MapEmbed } from "./map-embed.tsx";
import type { hoursContactMapSchema } from "./schema.ts";

type HoursContactMapProps = Projected<z.output<typeof hoursContactMapSchema>>;

/** One term and value of the contact list (a <dl> group: only <dt> and <dd> inside). */
function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="relative ps-8">
      <dt className="text-sm font-semibold text-slate-600">
        <span className="inset-s-0 absolute top-1 text-(--color-primary)">{icon}</span>
        {label}
      </dt>
      <dd className="text-lg">{children}</dd>
    </div>
  );
}

export function HoursContactMap({ props, ctx }: SectionArgs<HoursContactMapProps>) {
  const { id, variant, location } = props;
  const { site, labels, locale, editing } = ctx;
  const prevent = editing
    ? (event: { preventDefault(): void }) => event.preventDefault()
    : undefined;
  const link = "hover:underline";
  const icon = "size-5";
  const lat = location?.lat.toFixed(5);
  const lng = location?.lng.toFixed(5);
  const google = location
    ? `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}`
    : site.mapUrl;
  const osm = location
    ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`
    : undefined;

  const details = (
    <div className="space-y-8">
      <dl className="space-y-4">
        {site.phone ? (
          <Row icon={<Phone aria-hidden className={icon} />} label={labels.phone}>
            <a href={telHref(site.phone)} onClick={prevent} className={link}>
              <bdi dir="ltr">{formatPhone(site.phone)}</bdi>
            </a>
          </Row>
        ) : null}
        {site.whatsapp ? (
          <Row icon={<MessageCircle aria-hidden className={icon} />} label={labels.whatsapp}>
            <a href={whatsappHref(site.whatsapp)} onClick={prevent} className={link}>
              <bdi dir="ltr">{formatPhone(site.whatsapp)}</bdi>
            </a>
          </Row>
        ) : null}
        {site.email ? (
          <Row icon={<Mail aria-hidden className={icon} />} label={labels.email}>
            <a href={`mailto:${site.email}`} onClick={prevent} className={link}>
              <bdi dir="ltr">{site.email}</bdi>
            </a>
          </Row>
        ) : null}
        {site.address ? (
          <Row icon={<MapPin aria-hidden className={icon} />} label={labels.address}>
            <Text value={site.address} />
          </Row>
        ) : null}
      </dl>
      {site.hours.length > 0 ? (
        <div>
          <h3 className="font-heading text-lg font-semibold">{labels.openingHours}</h3>
          <HoursList
            hours={site.hours}
            locale={locale}
            labels={labels}
            className="mt-2 max-w-md text-slate-700"
          />
        </div>
      ) : null}
      {google || osm ? (
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          {google ? (
            <li>
              <a
                href={google}
                onClick={prevent}
                rel="noopener"
                className="inline-flex min-h-11 items-center font-semibold text-(--color-primary) hover:underline"
              >
                {labels.openInGoogleMaps}
              </a>
            </li>
          ) : null}
          {osm ? (
            <li>
              <a
                href={osm}
                onClick={prevent}
                rel="noopener"
                className="inline-flex min-h-11 items-center font-semibold text-(--color-primary) hover:underline"
              >
                {labels.openInOpenStreetMap}
              </a>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );

  const map = location ? (
    <MapEmbed
      lat={location.lat}
      lng={location.lng}
      title={labels.mapTitle}
      showLabel={labels.showMap}
      notice={labels.mapNotice}
      editing={editing}
    />
  ) : null;

  return (
    <SectionShell
      id={id}
      type="HoursContactMap"
      variant={variant}
      tone={variant === "stacked" ? "tint" : "plain"}
      labelledBy={headingId(id)}
    >
      <Container>
        <div className="max-w-3xl text-start">
          <h2
            id={headingId(id)}
            className="font-heading text-3xl font-bold text-balance sm:text-4xl"
          >
            <Text value={props.heading} />
          </h2>
          {hasContent(props.intro) ? (
            <Paragraphs value={props.intro} className="mt-4 text-lg text-slate-700" />
          ) : null}
        </div>
        <div
          className={cx(
            "mt-10 grid gap-10 text-start",
            variant === "split" && map && "md:grid-cols-2",
          )}
        >
          {details}
          {map}
        </div>
      </Container>
    </SectionShell>
  );
}
