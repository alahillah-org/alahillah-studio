import { isLocale, type Locale } from "@alahillah/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Section } from "../../../components/sections";
import { SiteHeader } from "../../../components/site-header";
import { MESSAGES } from "../../../lib/messages";
import { findPage, localizeSections, pageHref, publishedPages, siteName } from "../../../lib/site";
import { getReleaseId, getSnapshot } from "../../../lib/snapshot";
import { NOT_FOUND_SLUG } from "../../../lib/snapshot-schema";

// Every page of the snapshot in every published locale, plus /<locale>/404/. The router serves
// that page with status 404 for unknown paths under the locale.
export const dynamicParams = false;

export function generateStaticParams({ params }: { params: { locale: string } }) {
  const { locale } = params;
  if (!isLocale(locale)) throw new Error(`Unexpected locale: ${locale}`);
  const pages = publishedPages(getSnapshot(), locale).map((p) => ({ slug: p.path }));
  return [...pages, { slug: [NOT_FOUND_SLUG] }];
}

type Props = { params: Promise<{ locale: string; slug?: string[] }> };

async function resolve({ params }: Props) {
  const { locale, slug = [] } = await params;
  if (!isLocale(locale)) notFound();
  const snapshot = getSnapshot();
  if (slug.length === 1 && slug[0] === NOT_FOUND_SLUG) {
    return { snapshot, locale, page: null };
  }
  const page = findPage(snapshot, locale, slug);
  if (!page) notFound();
  return { snapshot, locale, page };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { snapshot, locale, page } = await resolve(props);
  const release = getReleaseId();
  const stamp = release ? { other: { release } } : {};
  if (!page) {
    const title = `${MESSAGES[locale].notFoundTitle} · ${siteName(snapshot, locale) ?? ""}`;
    return { title, robots: { index: false }, ...stamp };
  }
  return { title: page.title, description: page.description, ...stamp };
}

function NotFound({ locale }: { locale: Locale }) {
  const messages = MESSAGES[locale];
  return (
    <section className="py-16 text-start">
      <h1 className="text-4xl font-bold text-slate-900">{messages.notFoundTitle}</h1>
      <p className="mt-4 text-lg text-slate-700">{messages.notFoundBody}</p>
      <a href={pageHref(locale, [])} className="mt-8 inline-block text-sky-800 underline">
        {messages.notFoundHome}
      </a>
    </section>
  );
}

export default async function SitePage(props: Props) {
  const { snapshot, locale, page } = await resolve(props);
  return (
    <>
      <SiteHeader snapshot={snapshot} locale={locale} current={page?.page ?? null} />
      <main id="main" className="mx-auto max-w-5xl px-4">
        {page ? (
          localizeSections(page.page, locale, snapshot.catalog).map((section) => (
            <Section key={section.id} section={section} />
          ))
        ) : (
          <NotFound locale={locale} />
        )}
      </main>
    </>
  );
}
