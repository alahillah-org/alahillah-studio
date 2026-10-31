"use client";

// The Checks panel (plan §15.1): what blocks the site from building or hides something in a
// language, from the engine's checkDesign. Blocking first, then warnings.
import type { Check, CheckCode, SiteDesign } from "@alahillah/engine";
import { Badge } from "@alahillah/ui/components/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@alahillah/ui/components/sheet";
import { useTranslations } from "next-intl";
import { editorSection } from "../../lib/editor/sections";

const MESSAGE = {
  "section-text-missing": "sectionTextMissing",
  "section-text-partial": "sectionTextPartial",
  "page-hidden": "pageHidden",
  "duplicate-slug": "duplicateSlug",
  "seo-description-missing": "seoDescriptionMissing",
  "seo-title-long": "seoTitleLong",
  "seo-description-long": "seoDescriptionLong",
  "module-required": "moduleRequired",
  "broken-link": "brokenLink",
  "link-invalid": "linkInvalid",
  "link-unused": "linkUnused",
  "photo-alt-missing": "photoAltMissing",
  "photo-not-company": "photoNotCompany",
  "pinned-position": "pinnedPosition",
  "home-missing": "homeMissing",
  "placeholder-content": "placeholderContent",
  "mark-contrast": "markContrast",
} as const satisfies Record<CheckCode, string>;

export function ChecksPanel({
  open,
  onOpenChange,
  checks,
  design,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checks: readonly Check[];
  design: SiteDesign;
}) {
  const t = useTranslations("studio.editor");
  const tc = useTranslations("studio.editor.check");
  const pageName = (id: string | null) => {
    if (id === null) return t("wholeSite");
    const page = design.pages.find((candidate) => candidate.id === id);
    return page?.nav.en ?? page?.nav.ar ?? id;
  };
  const language = (check: Check) =>
    check.locale === "ar" ? t("arabic") : check.locale === "en" ? t("english") : "";
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="end" className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{t("checks")}</SheetTitle>
          <SheetDescription>{t("checksHelp")}</SheetDescription>
        </SheetHeader>
        {checks.length === 0 ? (
          <p className="px-4 text-sm">{t("noProblems")}</p>
        ) : (
          <ul className="space-y-2 px-4 pb-4" data-testid="checks">
            {checks.map((check, index) => (
              <li
                key={`${check.code}-${check.pageId}-${check.sectionId ?? ""}-${check.locale ?? ""}-${check.detail ?? ""}-${index}`}
                data-check={check.code}
                data-level={check.level}
                className="space-y-1 rounded-md border p-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={check.level === "blocking" ? "destructive" : "secondary"}>
                    {check.level === "blocking" ? t("blocking") : t("warning")}
                  </Badge>
                  <span className="font-medium">
                    <bdi>{pageName(check.pageId)}</bdi>
                  </span>
                  {check.sectionType ? (
                    <span className="text-muted-foreground">
                      {editorSection(check.sectionType)?.label ?? check.sectionType}
                    </span>
                  ) : null}
                </div>
                <p className="[overflow-wrap:anywhere]">
                  {tc(MESSAGE[check.code], {
                    language: language(check),
                    detail: check.detail ?? "",
                  })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}
