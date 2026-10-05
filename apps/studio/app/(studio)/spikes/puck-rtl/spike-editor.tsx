"use client";

/**
 * Hosts Puck for both approaches, with an EN/AR switch in the editor header
 * and a live panel of the stored `{ en, ar }` document (in memory only).
 */
import { useRef, useState } from "react";
import { Puck, type Data, type Overrides, type Viewports } from "@puckeditor/core";
import type { Locale } from "@alahillah/i18n";
import { merge, project, type PageData } from "../../../../lib/bilingual";
import { configA } from "./config-a";
import { configB } from "./config-b";
import {
  CanvasDocument,
  LocaleProvider,
  SetLocaleProvider,
  useContentLocale,
  useSetContentLocale,
} from "./locale-context";
import { t } from "./messages";
import { sampleDocument, schema } from "./sample-data";

export type Approach = "a" | "b";

const viewports: Viewports = [
  { width: 360, label: "360", icon: "Smartphone" },
  { width: 768, label: "768", icon: "Tablet" },
  { width: 1280, label: "1280", icon: "Monitor" },
];

function LocaleSwitch() {
  const locale = useContentLocale();
  const setLocale = useSetContentLocale();
  const options: { value: Locale; label: string }[] = [
    { value: "en", label: t("english") },
    { value: "ar", label: t("arabic") },
  ];
  return (
    <div
      role="group"
      aria-label={t("editingLanguage")}
      className="flex gap-1 rounded border border-neutral-300 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          lang={option.value}
          aria-pressed={locale === option.value}
          data-testid={`locale-${option.value}`}
          onClick={() => setLocale(option.value)}
          className={
            locale === option.value
              ? "rounded bg-sky-600 px-3 py-1 text-white focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none"
              : "rounded px-3 py-1 text-neutral-700 focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:outline-none"
          }
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const overrides: Partial<Overrides> = {
  headerActions: ({ children }) => (
    <>
      <LocaleSwitch />
      {children}
    </>
  ),
  iframe: CanvasDocument,
};

/** Puck's `Data` is structurally our `PageData`; keep one checked conversion point. */
function toPageData(data: {
  root: { props?: object | undefined };
  content: Data["content"];
}): PageData {
  return { root: { props: { ...data.root.props } }, content: data.content };
}

const newId = () => crypto.randomUUID();

/**
 * Puck's rich-text editor debounces changes (50 ms, max 200 ms). Remounting
 * sooner would cancel the last keystrokes, so blur the canvas and wait first.
 */
const FLUSH_BEFORE_SWITCH_MS = 250;

export function SpikeEditor({ approach }: { approach: Approach }) {
  const [locale, setLocale] = useState<Locale>("en");
  const [doc, setDoc] = useState<PageData>(sampleDocument);
  // Latest stored document, written from Puck's onChange (outside React
  // events) so a locale switch always projects the newest structure.
  const latestDoc = useRef<PageData>(doc);
  // Approach B: Puck's `data` prop is read once at mount, so each locale gets
  // a fresh projection and a remount (key). Undo history resets on switch.
  const [projection, setProjection] = useState<PageData>(() =>
    project(sampleDocument(), "en", schema),
  );

  const switchLocale = (next: Locale) => {
    if (next === locale) return;
    if (approach === "a") {
      setLocale(next);
      return;
    }
    const frame = document.querySelector<HTMLIFrameElement>("#preview-frame");
    frame?.contentDocument?.querySelector<HTMLElement>(":focus")?.blur();
    window.setTimeout(() => {
      setProjection(project(latestDoc.current, next, schema));
      setLocale(next);
    }, FLUSH_BEFORE_SWITCH_MS);
  };

  const commit = (next: PageData) => {
    latestDoc.current = next;
    setDoc(next);
  };

  return (
    <LocaleProvider value={locale}>
      <SetLocaleProvider value={switchLocale}>
        <div className="flex flex-col">
          {approach === "a" ? (
            <Puck
              config={configA}
              data={doc}
              onChange={(data) => commit(toPageData(data))}
              overrides={overrides}
              viewports={viewports}
              headerTitle={t("approachA")}
              height="80vh"
            />
          ) : (
            <Puck
              key={locale}
              config={configB}
              data={projection}
              onChange={(data) =>
                commit(merge(latestDoc.current, toPageData(data), locale, schema, newId))
              }
              overrides={overrides}
              viewports={viewports}
              headerTitle={t("approachB")}
              height="80vh"
            />
          )}
          <details open className="border-t border-neutral-300 p-4">
            <summary className="cursor-pointer font-semibold">{t("storedJson")}</summary>
            <pre
              dir="ltr"
              data-testid="stored-json"
              className="mt-2 max-h-96 overflow-auto text-xs"
            >
              {JSON.stringify(doc, null, 2)}
            </pre>
          </details>
        </div>
      </SetLocaleProvider>
    </LocaleProvider>
  );
}
