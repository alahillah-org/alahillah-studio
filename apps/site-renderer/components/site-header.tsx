import { LOCALES, type Locale } from "@alahillah/i18n";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { alternateHref, pageHref, publishedPages, siteName } from "../lib/site";
import type { Page, Snapshot } from "../lib/snapshot-schema";

type Props = { snapshot: Snapshot; locale: Locale; current: Page | null };

export async function SiteHeader({ snapshot, locale, current }: Props) {
  const t = await getTranslations("site");
  const common = await getTranslations("common");
  const pages = publishedPages(snapshot, locale);
  const others = LOCALES.filter((l) => l !== locale).flatMap((target) => {
    const href = alternateHref(snapshot, current, target);
    return href ? [{ target, href }] : [];
  });

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:inset-s-4 focus:top-4 focus:z-10 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:outline-2 focus:outline-sky-800"
      >
        {t("skipToContent")}
      </a>
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <Link href={pageHref(locale, [])} className="text-xl font-bold text-sky-800">
            {siteName(snapshot, locale)}
          </Link>
          <nav aria-label={t("mainNavigation")}>
            <ul className="flex flex-wrap items-center gap-6">
              {pages.map((p) => (
                <li key={p.page.id}>
                  <Link
                    href={pageHref(locale, p.path)}
                    aria-current={current?.id === p.page.id ? "page" : undefined}
                    className="text-slate-700 hover:text-sky-800 aria-[current=page]:font-semibold aria-[current=page]:text-sky-800"
                  >
                    {p.nav}
                  </Link>
                </li>
              ))}
              {others.map(({ target, href }) => (
                <li key={target}>
                  {/* A full page load: lang and dir change with the locale. */}
                  <a
                    href={href}
                    lang={target}
                    hrefLang={target}
                    className="rounded border border-slate-300 px-3 py-1 text-slate-700 hover:border-sky-800"
                  >
                    {common(`language.${target}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>
    </>
  );
}
