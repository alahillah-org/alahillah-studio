"use client";

// The editor's header (inside Puck): the language switch, Pages and Checks, "Upgrade section" for a
// selected superseded section, the unsaved marker and Save. Puck's own Publish button is replaced:
// publishing is a separate step (P1-11).
import type { Locale } from "@alahillah/i18n";
import { Badge } from "@alahillah/ui/components/badge";
import { Button } from "@alahillah/ui/components/button";
import { createUsePuck, useGetPuck, type Data } from "@puckeditor/core";
import { useTranslations } from "next-intl";
import { createContext, useContext, useEffect } from "react";
import { PINNED } from "../../lib/editor/sections";

export type Chrome = {
  slug: string;
  pageId: string;
  locale: Locale;
  switchLocale: (locale: Locale) => Promise<void>;
  dirty: boolean;
  saving: boolean;
  save: () => Promise<void>;
  blocking: number;
  warnings: number;
  openPanel: (panel: "pages" | "checks") => void;
  requestUpgrade: (componentId: string) => void;
  /** The section that replaces this type, or null when it is current. */
  upgradeTarget: (type: string) => string | null;
};

const ChromeContext = createContext<Chrome | null>(null);
export const ChromeProvider = ChromeContext.Provider;

function useChrome(): Chrome {
  const chrome = useContext(ChromeContext);
  if (!chrome) throw new Error("useChrome outside the editor");
  return chrome;
}

const usePuckSelector = createUsePuck();

/** Header first and footer last, whatever was dropped around them (they can't be dragged). */
export function pinnedOrder<T extends { type: string }>(content: readonly T[]): T[] | null {
  const first = content.filter((item) => item.type === PINNED.first);
  const last = content.filter((item) => item.type === PINNED.last);
  const middle = content.filter((item) => item.type !== PINNED.first && item.type !== PINNED.last);
  const ordered = [...first, ...middle, ...last];
  return ordered.every((item, index) => item === content[index]) ? null : ordered;
}

function PinnedKeeper() {
  const order = usePuckSelector((puck) =>
    puck.appState.data.content.map((item) => item.type).join(","),
  );
  const getPuck = useGetPuck();
  useEffect(() => {
    const { appState, dispatch } = getPuck();
    const fixed = pinnedOrder(appState.data.content);
    if (fixed) dispatch({ type: "setData", data: (data: Data) => ({ ...data, content: fixed }) });
  }, [order, getPuck]);
  return null;
}

function LocaleSwitch() {
  const t = useTranslations("studio.editor");
  const { locale, switchLocale } = useChrome();
  const options: { value: Locale; label: string }[] = [
    { value: "en", label: t("english") },
    { value: "ar", label: t("arabic") },
  ];
  return (
    <div role="group" aria-label={t("editingLanguage")} className="flex gap-1 rounded border p-0.5">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="sm"
          variant={locale === option.value ? "default" : "ghost"}
          aria-pressed={locale === option.value}
          data-testid={`locale-${option.value}`}
          onClick={() => void switchLocale(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function UpgradeButton() {
  const t = useTranslations("studio.editor");
  const { requestUpgrade, upgradeTarget } = useChrome();
  // A string, not an object: a selector must return a stable value, or every store update would
  // look like a change and re-render forever.
  const selected = usePuckSelector((puck) =>
    puck.selectedItem ? `${puck.selectedItem.type}\n${String(puck.selectedItem.props["id"])}` : "",
  );
  const [type = "", id = ""] = selected.split("\n");
  const target = selected ? upgradeTarget(type) : null;
  if (!target) return null;
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => requestUpgrade(id)}>
      {t("upgradeSection")}
    </Button>
  );
}

export function EditorHeaderActions() {
  const t = useTranslations("studio.editor");
  const { dirty, saving, save, blocking, warnings, openPanel } = useChrome();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <PinnedKeeper />
      <LocaleSwitch />
      <Button type="button" size="sm" variant="outline" onClick={() => openPanel("pages")}>
        {t("pages")}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => openPanel("checks")}
        aria-label={t("checksLabel", { blocking, warnings })}
      >
        {t("checks")}
        {blocking > 0 ? <Badge variant="destructive">{blocking}</Badge> : null}
        {warnings > 0 ? <Badge variant="secondary">{warnings}</Badge> : null}
      </Button>
      <UpgradeButton />
      <span role="status" data-testid="save-state" className="text-muted-foreground text-xs">
        {saving ? t("saving") : dirty ? t("unsaved") : t("allSaved")}
      </span>
      <Button type="button" size="sm" disabled={saving || !dirty} onClick={() => void save()}>
        {t("save")}
      </Button>
    </div>
  );
}
