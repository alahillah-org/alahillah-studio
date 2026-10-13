import { isLocale, type Locale } from "@alahillah/i18n";
import { FloatingContact, renderSection, type SectionContext } from "@alahillah/sections";
import type { SnapshotSection } from "@alahillah/engine";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ogImage } from "../../../lib/images/manifest";
import { previewPhoto } from "../../../lib/images/references";
import { jsonLdText, localBusiness } from "../../../lib/json-ld";
import { findRoute, homeRoute, routesFor, type Route } from "../../../lib/routes";
import { sectionContext } from "../../../lib/site-context";
import { getBuild } from "../../../lib/snapshot";
import { pageText, routeMetadata } from "../../../lib/seo";

/** Sections that render the page's <h1>. */
const HEADING_SECTIONS: ReadonlySet<string> = new Set(["Hero", "ServiceDetail"]);

// Every page, service page and the not-found page of each published locale (lib/routes.ts). The
// router serves /<locale>/404/ with status 404 for unknown paths under the locale.
export const dynamicParams = false;

export function generateStaticParams({ params }: { params: { locale: string } }) {
  const { locale } = params;
  if (!isLocale(locale)) throw new Error(`Unexpected locale: ${locale}`);
  return routesFor(getBuild().snapshot, locale).map((route) => ({ slug: route.path }));
}

type Props = { params: Promise<{ locale: string; slug?: string[] }> };

async function resolve({ params }: Props): Promise<Route> {
  const { locale, slug = [] } = await params;
  if (!isLocale(locale)) notFound();
  const route = findRoute(getBuild().snapshot, locale, slug);
  if (!route) notFound();
  return route;
}

/** The photo that previews this page in shared links, at its 1200×630 crop. */
function preview(route: Route) {
  const { snapshot, images } = getBuild();
  const use = previewPhoto(snapshot, route);
  const image = use ? ogImage(images, use) : null;
  if (!use || !image) return null;
  const alt =
    route.kind === "service"
      ? route.service.name
      : (snapshot.locales[route.locale]?.profile.name ?? "");
  return { ...image, alt };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const route = await resolve(props);
  const { snapshot, config } = getBuild();
  const t = await getTranslations("site.notFound");
  return routeMetadata({
    snapshot,
    route,
    text: pageText(snapshot, route, { title: t("title") }),
    image: preview(route),
    releaseId: config.releaseId,
  });
}

/** The header sections lead the page, footers close it, the rest is the main content. */
function split(content: readonly SnapshotSection[]) {
  const start = content.findIndex((section) => section.type !== "Header");
  const lead = start === -1 ? content.length : start;
  let end = content.length;
  while (end > lead && content[end - 1]?.type === "Footer") end -= 1;
  return {
    header: content.slice(0, lead),
    main: content.slice(lead, end),
    footer: content.slice(end),
  };
}

function sections(list: readonly SnapshotSection[], ctx: SectionContext): ReactNode {
  return list.map((section) => (
    <SectionBlock key={String(section.props["id"])} section={section} ctx={ctx} />
  ));
}

function SectionBlock({ section, ctx }: { section: SnapshotSection; ctx: SectionContext }) {
  return renderSection({ type: section.type, props: section.props }, ctx);
}

// The text matches the router's built-in page (apps/router/src/pages.ts); keep them alike.
async function NotFoundBody({ homeHref }: { homeHref: string }) {
  const t = await getTranslations("site.notFound");
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 text-start sm:px-6">
      <h1 className="font-heading text-4xl font-bold">{t("title")}</h1>
      <p className="mt-4 text-lg text-slate-700">{t("body")}</p>
      <a
        href={homeHref}
        className="mt-8 inline-flex min-h-11 items-center font-semibold text-(--color-primary) underline"
      >
        {t("home")}
      </a>
    </section>
  );
}

function JsonLd({ locale }: { locale: Locale }) {
  const { snapshot, images } = getBuild();
  const home = homeRoute(snapshot, locale);
  const use = home ? previewPhoto(snapshot, home) : null;
  const data = localBusiness(snapshot, locale, {
    image: use ? (ogImage(images, use)?.src ?? null) : null,
  });
  if (!data) return null;
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />
  );
}

export default async function SitePage(props: Props) {
  const route = await resolve(props);
  const { snapshot, images, config } = getBuild();
  const t = await getTranslations("site");
  const ctx = sectionContext({ snapshot, route, images, forms: config.forms, year: config.year });
  // The not-found page borrows the home page's header and footer.
  const content =
    route.kind === "not-found"
      ? (homeRoute(snapshot, route.locale)?.page.content ?? [])
      : route.page.content;
  const { header, main, footer } = split(content);
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:inset-s-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:outline-2 focus:outline-(--color-primary)"
      >
        {t("skipToContent")}
      </a>
      {sections(header, ctx)}
      <main id="main" tabIndex={-1} className="focus:outline-none">
        {route.kind === "not-found" ? (
          <NotFoundBody homeHref={ctx.site.homeHref} />
        ) : (
          <>
            {/* Every page has one <h1>: a page without a hero names itself for screen readers. */}
            {main.some((section) => HEADING_SECTIONS.has(section.type)) ? null : (
              <h1 className="sr-only">{pageText(snapshot, route, { title: "" }).title}</h1>
            )}
            {sections(main, ctx)}
          </>
        )}
      </main>
      {sections(footer, ctx)}
      {snapshot.site.floatingContact ? (
        <FloatingContact ctx={ctx} mode={snapshot.site.floatingContact} />
      ) : null}
      {route.kind === "page" && route.path.length === 0 ? <JsonLd locale={route.locale} /> : null}
    </>
  );
}
