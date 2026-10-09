"use client";

// The Pages panel (P1-09): add, rename, reorder and delete pages, and set each page's address
// (slug) and SEO in English and Arabic, with the engine's rules (unique slugs per language, the
// home page stays). Changes join the editor's unsaved work; Save writes them.
import {
  addPage,
  deletePage,
  isHomePage,
  movePage,
  renamePage,
  SEO_HINTS,
  setPageSeo,
  setPageSlug,
  type PageFile,
  type PageProblem,
  type PageResult,
  type SiteDesign,
} from "@alahillah/engine";
import { directionOf, LOCALES, type Locale } from "@alahillah/i18n";
import { Button } from "@alahillah/ui/components/button";
import { Input } from "@alahillah/ui/components/input";
import { Label } from "@alahillah/ui/components/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@alahillah/ui/components/sheet";
import { Textarea } from "@alahillah/ui/components/textarea";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PINNED } from "../../lib/editor/sections";

type Details = {
  nav: Record<Locale, string>;
  slug: Record<Locale, string>;
  /** Whether the page exists in that language (a slug is set). */
  shown: Record<Locale, boolean>;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
};

function detailsOf(page: PageFile): Details {
  const per = (pick: (locale: Locale) => string) =>
    Object.fromEntries(LOCALES.map((locale) => [locale, pick(locale)])) as Record<Locale, string>;
  return {
    nav: per((locale) => page.nav[locale] ?? ""),
    slug: per((locale) => page.slug[locale] ?? ""),
    shown: Object.fromEntries(
      LOCALES.map((locale) => [locale, page.slug[locale] !== undefined]),
    ) as Record<Locale, boolean>,
    title: per((locale) => page.seo[locale]?.title ?? ""),
    description: per((locale) => page.seo[locale]?.description ?? ""),
  };
}

/** Applies the form through the engine's rules, stopping at the first refusal. */
function applyDetails(design: SiteDesign, id: string, details: Details): PageResult {
  const nav = Object.fromEntries(
    LOCALES.filter((locale) => details.nav[locale].trim() !== "").map((locale) => [
      locale,
      details.nav[locale].trim(),
    ]),
  );
  let result = renamePage(design, id, nav);
  for (const locale of LOCALES) {
    if (!result.ok) return result;
    result = setPageSlug(
      result.design,
      id,
      locale,
      details.shown[locale] ? details.slug[locale].trim() : undefined,
    );
    if (!result.ok) return result;
    const title = details.title[locale].trim();
    const description = details.description[locale].trim();
    result = setPageSeo(
      result.design,
      id,
      locale,
      title === "" && description === "" ? null : { title, description },
    );
  }
  return result;
}

/** A new page's sections: the current page's header and footer, with new ids. */
function pinnedSections(page: PageFile): PageFile["puck"]["content"] {
  return page.puck.content
    .filter((section) => section.type === PINNED.first || section.type === PINNED.last)
    .map((section) => ({
      ...section,
      props: { ...structuredClone(section.props), id: crypto.randomUUID() },
    }));
}

function Counter({ value, hint }: { value: string; hint: number }) {
  const t = useTranslations("studio.editor.pagesPanel");
  return (
    <span
      className={value.length > hint ? "text-destructive text-xs" : "text-muted-foreground text-xs"}
    >
      {t("length", { count: value.length, hint })}
    </span>
  );
}

function PageDetails({
  design,
  page,
  onApply,
}: {
  design: SiteDesign;
  page: PageFile;
  onApply: (next: SiteDesign) => void;
}) {
  const t = useTranslations("studio.editor.pagesPanel");
  const [details, setDetails] = useState<Details>(() => detailsOf(page));
  const [problem, setProblem] = useState<PageProblem | null>(null);
  const set = <K extends keyof Details>(key: K, locale: Locale, value: Details[K][Locale]) =>
    setDetails((current) => ({ ...current, [key]: { ...current[key], [locale]: value } }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const result = applyDetails(design, page.id, details);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setProblem(null);
    onApply(result.design);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-md border p-3">
      {LOCALES.map((locale) => {
        const language = locale === "ar" ? t("arabic") : t("english");
        const field = (name: string) => `page-${page.id}-${name}-${locale}`;
        return (
          // Studio chrome stays English and left-to-right; only the text inputs take the language.
          <fieldset key={locale} className="space-y-2">
            <legend className="text-sm font-semibold">{language}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={details.shown[locale]}
                onChange={(event) =>
                  setDetails((current) => ({
                    ...current,
                    shown: { ...current.shown, [locale]: event.target.checked },
                  }))
                }
              />
              {t("shownIn", { language })}
            </label>
            <div className="space-y-1">
              <Label htmlFor={field("nav")}>{t("menuName", { language })}</Label>
              <Input
                id={field("nav")}
                lang={locale}
                dir={directionOf(locale)}
                value={details.nav[locale]}
                onChange={(event) => set("nav", locale, event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={field("slug")}>{t("slug", { language })}</Label>
              <Input
                id={field("slug")}
                // Addresses mix letters, digits and hyphens: each runs in its own direction.
                dir="auto"
                value={details.slug[locale]}
                disabled={!details.shown[locale]}
                onChange={(event) => set("slug", locale, event.target.value)}
              />
              {isHomePage(page) ? (
                <p className="text-muted-foreground text-xs">{t("homeSlug")}</p>
              ) : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor={field("title")}>{t("seoTitle", { language })}</Label>
              <Input
                id={field("title")}
                lang={locale}
                dir={directionOf(locale)}
                value={details.title[locale]}
                onChange={(event) => set("title", locale, event.target.value)}
              />
              <Counter value={details.title[locale]} hint={SEO_HINTS.title} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={field("description")}>{t("seoDescription", { language })}</Label>
              <Textarea
                id={field("description")}
                lang={locale}
                dir={directionOf(locale)}
                value={details.description[locale]}
                onChange={(event) => set("description", locale, event.target.value)}
              />
              <Counter value={details.description[locale]} hint={SEO_HINTS.description} />
            </div>
          </fieldset>
        );
      })}
      {problem ? (
        <p role="alert" className="text-destructive text-sm">
          {t(`problem.${problem}`)}
        </p>
      ) : null}
      <Button type="submit" size="sm">
        {t("apply")}
      </Button>
    </form>
  );
}

export function PagesPanel({
  open,
  onOpenChange,
  slug,
  pageId,
  design,
  onChange,
  confirmLeave,
  savedPageIds,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  pageId: string;
  design: SiteDesign;
  onChange: (next: SiteDesign) => void;
  confirmLeave: () => boolean;
  savedPageIds: readonly string[];
}) {
  const t = useTranslations("studio.editor.pagesPanel");
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<PageProblem | null>(null);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const current = design.pages.find((page) => page.id === pageId);

  const apply = (result: PageResult) => {
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setProblem(null);
    onChange(result.design);
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    const result = addPage(design, {
      id: newId.trim(),
      nav: { en: newName.trim() },
      content: current ? pinnedSections(current) : [],
    });
    apply(result);
    if (result.ok) {
      setNewId("");
      setNewName("");
      setSelected(newId.trim());
    }
  };

  const pages = design.site.pages
    .map((id) => design.pages.find((page) => page.id === id))
    .filter((page): page is PageFile => page !== undefined);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="end" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("help")}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {problem ? (
            <p role="alert" className="text-destructive text-sm">
              {t(`problem.${problem}`)}
            </p>
          ) : null}
          <ol className="space-y-2">
            {pages.map((page, index) => {
              const name = page.nav.en ?? page.nav.ar ?? page.id;
              const saved = savedPageIds.includes(page.id);
              return (
                <li key={page.id} data-page={page.id} className="space-y-2 rounded-md border p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
                      <bdi>{name}</bdi>
                      {page.id === pageId ? ` ${t("current")}` : ""}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={t("moveUp", { name })}
                      disabled={index === 0}
                      onClick={() => apply(movePage(design, page.id, -1))}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={t("moveDown", { name })}
                      disabled={index === pages.length - 1}
                      onClick={() => apply(movePage(design, page.id, 1))}
                    >
                      ↓
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-expanded={selected === page.id}
                      aria-label={t("detailsFor", { name })}
                      onClick={() => setSelected(selected === page.id ? null : page.id)}
                    >
                      {t("details")}
                    </Button>
                    {page.id !== pageId && saved ? (
                      <Button asChild size="sm" variant="ghost">
                        <Link
                          href={`/sites/${slug}/pages/${page.id}/edit`}
                          onNavigate={(event) => {
                            if (!confirmLeave()) event.preventDefault();
                          }}
                        >
                          {t("open")}
                        </Link>
                      </Button>
                    ) : null}
                    {page.id !== pageId && !isHomePage(page) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={t("deleteName", { name })}
                        onClick={() => apply(deletePage(design, page.id))}
                      >
                        {t("delete")}
                      </Button>
                    ) : null}
                  </div>
                  {!saved ? (
                    <p className="text-muted-foreground text-xs">{t("saveToOpen")}</p>
                  ) : null}
                  {selected === page.id ? (
                    <PageDetails
                      key={JSON.stringify(page)}
                      design={design}
                      page={page}
                      onApply={onChange}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
          <form onSubmit={add} noValidate className="space-y-2 rounded-md border p-3">
            <h3 className="text-sm font-semibold">{t("addPage")}</h3>
            <div className="space-y-1">
              <Label htmlFor="new-page-id">{t("pageId")}</Label>
              <Input
                id="new-page-id"
                value={newId}
                dir="ltr"
                onChange={(event) => setNewId(event.target.value)}
              />
              <p className="text-muted-foreground text-xs">{t("pageIdHelp")}</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-page-name">{t("newPageName")}</Label>
              <Input
                id="new-page-name"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
              />
            </div>
            <Button type="submit" size="sm">
              {t("add")}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
