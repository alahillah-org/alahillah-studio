import { formatNumber } from "@alahillah/i18n";
import type { z } from "zod";
import { hasContent, Text } from "../core/bidi.tsx";
import type { SocialNetwork } from "../core/context.ts";
import type { Projected, SectionArgs } from "../core/define.ts";
import { HoursList } from "../core/hours.tsx";
import { formatPhone, telHref, whatsappHref } from "../core/phone.ts";
import { Container, cx } from "../core/ui.tsx";
import type { footerSchema } from "./schema.ts";

type FooterProps = Projected<z.output<typeof footerSchema>>;

/** Brand names are the same in both languages. */
const NETWORKS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  x: "X",
  linkedin: "LinkedIn",
  youtube: "YouTube",
};

const LINK = "inline-flex min-h-11 items-center hover:underline";

export function Footer({ props, ctx }: SectionArgs<FooterProps>) {
  const { site, labels, locale, editing } = ctx;
  const prevent = editing
    ? (event: { preventDefault(): void }) => event.preventDefault()
    : undefined;
  const social = Object.entries(site.social) as [SocialNetwork, string][];
  const copyright = (
    <p className="text-sm text-slate-400">
      © <bdi dir="ltr">{formatNumber(ctx.year, locale, { useGrouping: false })}</bdi>{" "}
      <bdi>{site.name}</bdi>. {labels.allRightsReserved}
    </p>
  );
  const navList = (
    <ul className="flex flex-wrap gap-x-5">
      {site.nav.map((item) => (
        <li key={item.href}>
          <a href={item.href} onClick={prevent} className={LINK}>
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
  const socialList =
    social.length > 0 ? (
      <ul className="flex flex-wrap gap-x-5">
        {social.map(([network, url]) => (
          <li key={network}>
            <a href={url} onClick={prevent} rel="noopener" className={LINK}>
              <bdi>{NETWORKS[network]}</bdi>
            </a>
          </li>
        ))}
      </ul>
    ) : null;

  return (
    <footer
      data-section="Footer"
      data-variant={props.variant}
      // With the floating contact button (up to two stacked 56px buttons), room at the bottom so it never covers the footer.
      className={cx(
        "bg-slate-900 pt-12 text-start text-slate-200",
        ctx.floatingContact ? "pb-40" : "pb-12",
      )}
    >
      <Container>
        {props.variant === "columns" ? (
          <div className="grid gap-10 md:grid-cols-3">
            <div>
              <p className="font-heading text-xl font-bold text-white">
                <bdi>{site.name}</bdi>
              </p>
              {hasContent(props.tagline) ? (
                <p className="mt-3 text-slate-300">
                  <Text value={props.tagline} />
                </p>
              ) : null}
              {socialList ? (
                <div className="mt-4">
                  <p className="text-sm font-semibold text-white">{labels.followUs}</p>
                  {socialList}
                </div>
              ) : null}
            </div>
            <div>
              <h2 className="font-semibold text-white">{labels.contactUs}</h2>
              <ul className="mt-2">
                {site.phone ? (
                  <li>
                    <a href={telHref(site.phone)} onClick={prevent} className={LINK}>
                      {labels.phone}:&nbsp;<bdi dir="ltr">{formatPhone(site.phone)}</bdi>
                    </a>
                  </li>
                ) : null}
                {site.whatsapp ? (
                  <li>
                    <a href={whatsappHref(site.whatsapp)} onClick={prevent} className={LINK}>
                      {labels.whatsapp}:&nbsp;<bdi dir="ltr">{formatPhone(site.whatsapp)}</bdi>
                    </a>
                  </li>
                ) : null}
                {site.email ? (
                  <li>
                    <a href={`mailto:${site.email}`} onClick={prevent} className={LINK}>
                      <bdi dir="ltr">{site.email}</bdi>
                    </a>
                  </li>
                ) : null}
                {site.address ? (
                  <li className="mt-2 text-slate-300">
                    <Text value={site.address} />
                  </li>
                ) : null}
              </ul>
            </div>
            <div>
              <h2 className="font-semibold text-white">{labels.openingHours}</h2>
              <HoursList
                hours={site.hours}
                locale={locale}
                labels={labels}
                className="mt-3 text-slate-300"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <p className="font-heading text-lg font-bold text-white">
              <bdi>{site.name}</bdi>
            </p>
            {navList}
            {socialList}
          </div>
        )}
        <div className="mt-8 border-t border-slate-700 pt-6">{copyright}</div>
      </Container>
    </footer>
  );
}
