"use client";

// "Upgrade section" (plan §13.3, major visual versions): shows the selected instance as it is and
// as its replacement would render it, and swaps only that instance after the developer confirms.
// The change joins the unsaved work; nothing is written until Save.
import { localizeSection, type PageFile } from "@alahillah/engine";
import type { SectionContext } from "@alahillah/sections";
import { Button } from "@alahillah/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@alahillah/ui/components/dialog";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { pageData } from "../../lib/editor/schema";
import { editorRegistry, editorSection } from "../../lib/editor/sections";
import { findComponent, upgradedComponent } from "../../lib/editor/upgrade";

function Preview({ section, ctx }: { section: unknown; ctx: SectionContext }): ReactNode {
  const localized = localizeSection(section, ctx.locale, editorRegistry);
  const module = localized ? editorSection(localized.type) : undefined;
  return localized && module ? module.render(localized.props, ctx) : null;
}

export function UpgradeDialog({
  componentId,
  page,
  ctx,
  onCancel,
  onConfirm,
}: {
  componentId: string | null;
  page: PageFile;
  ctx: SectionContext;
  onCancel: () => void;
  onConfirm: (componentId: string) => void;
}) {
  const t = useTranslations("studio.editor.upgrade");
  const current = componentId
    ? findComponent(pageData(page).content, componentId, (type) => editorRegistry.slots(type))
    : null;
  const section = current ? editorSection(current.type) : undefined;
  const replacement = section?.supersededBy ? editorSection(section.supersededBy.type) : undefined;
  const next = current ? upgradedComponent(current, section, replacement) : null;
  return (
    <Dialog
      open={componentId !== null && next !== null}
      onOpenChange={(open) => !open && onCancel()}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description", {
              from: section?.label ?? "",
              to: replacement?.label ?? "",
            })}
          </DialogDescription>
        </DialogHeader>
        {current && next ? (
          <div className="grid gap-4">
            <figure className="space-y-2">
              <figcaption className="text-sm font-medium">{t("now")}</figcaption>
              <div data-testid="upgrade-before" className="overflow-hidden rounded border">
                <Preview section={current} ctx={ctx} />
              </div>
            </figure>
            <figure className="space-y-2">
              <figcaption className="text-sm font-medium">{t("after")}</figcaption>
              <div data-testid="upgrade-after" className="overflow-hidden rounded border">
                <Preview section={next} ctx={ctx} />
              </div>
            </figure>
          </div>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              if (componentId) onConfirm(componentId);
            }}
          >
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
