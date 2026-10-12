"use client";

// The visual editor for one page of a site (P1-09, plan §15.2 and §15.4, ADR-0010). Puck edits the
// page in one language at a time: the stored { en, ar } page is projected to that language, Puck's
// changes are merged back into it, and switching language remounts Puck on a fresh projection.
// Nothing is written to the design files except when the developer presses Save.
import {
  canonicalJson,
  checkDesign,
  themeToCssVariables,
  type PageFile,
  type SiteDesign,
} from "@alahillah/engine";
import { directionOf, formatDate, type Locale } from "@alahillah/i18n";
import { labelsFor, type SectionContext } from "@alahillah/sections";
import { toast } from "@alahillah/ui/components/sonner";
import { Puck, type Data, type Overrides, type PuckAction, type Viewports } from "@puckeditor/core";
import { useTranslations } from "next-intl";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { saveDesignAction } from "../../app/(studio)/(app)/sites/[slug]/pages/actions";
import { studioSupabase } from "../../lib/browser/supabase";
import { merge, project, type ComponentData, type PageData } from "../../lib/bilingual";
import { runAction } from "../../lib/browser/run-action";
import { CanvasDocument, CanvasProvider, type Canvas } from "../../lib/editor/canvas";
import { buildConfig, projectedDefaults } from "../../lib/editor/config";
import { duplicateSources } from "../../lib/editor/duplicates";
import { clearDraft, readDraft, writeDraft, type Draft } from "../../lib/editor/draft";
import {
  FIELD_TYPES,
  FieldReferenceProvider,
  fieldPath,
  valueAt,
  type FieldReference,
} from "../../lib/editor/fields";
import { useLeaveGuard } from "../../lib/editor/leave-guard";
import {
  companyPhotoIds,
  libraryResolver,
  PhotoPickerProvider,
  withPhoto,
  type LibraryPhoto,
  type PhotoLibrary,
  type PhotoPickerContext,
} from "../../lib/editor/photos";
import { editorSchema, pageData, withPageData } from "../../lib/editor/schema";
import { EDITOR_SECTIONS, PINNED, editorRegistry, editorSection } from "../../lib/editor/sections";
import { siteInfo } from "../../lib/editor/site-context";
import { findComponent, replaceComponent, upgradedComponent } from "../../lib/editor/upgrade";
import { ChromeProvider, EditorHeaderActions, type Chrome } from "./header-actions";
import type { CatalogPreview } from "./catalog-preview";
import { ChecksPanel } from "./checks-panel";
import { PagesPanel } from "./pages-panel";
import { UpgradeDialog } from "./upgrade-dialog";

const VIEWPORTS: Viewports = [
  { width: 360, label: "360", icon: "Smartphone" },
  { width: 768, label: "768", icon: "Tablet" },
  { width: 1280, label: "1280", icon: "Monitor" },
];

/**
 * Puck's rich-text editor debounces changes (50 ms, max 200 ms). Remounting or saving sooner would
 * lose the last keystrokes, so blur the canvas and wait first (ADR-0010 condition 7).
 */
const FLUSH_MS = 250;
const DRAFT_DELAY_MS = 1000;

const schema = editorSchema(EDITOR_SECTIONS);
const slotsOf = (type: string) => editorRegistry.slots(type);
const newId = () => crypto.randomUUID();

/** Puck's `Data` is structurally our `PageData`; one checked conversion point. */
function toPageData(data: Data): PageData {
  return { root: { props: { ...data.root.props } }, content: data.content as ComponentData[] };
}

function flushEdits(): Promise<void> {
  const frame = document.querySelector<HTMLIFrameElement>("#preview-frame");
  frame?.contentDocument?.querySelector<HTMLElement>(":focus")?.blur();
  (document.activeElement as HTMLElement | null)?.blur();
  return new Promise((resolve) => window.setTimeout(resolve, FLUSH_MS));
}

function pageOf(design: SiteDesign, pageId: string): PageFile {
  const page = design.pages.find((candidate) => candidate.id === pageId);
  if (!page) throw new Error(`No page ${pageId}`);
  return page;
}

/** Pages to write on Save: new ones and those whose stored form changed. */
function changedPages(design: SiteDesign, saved: ReadonlyMap<string, string>): PageFile[] {
  return design.pages.filter(
    (page) => design.site.pages.includes(page.id) && saved.get(page.id) !== canonicalJson(page),
  );
}

const snapshot = (design: SiteDesign) =>
  new Map(design.pages.map((page) => [page.id, canonicalJson(page)]));

export type EditorProps = {
  slug: string;
  pageId: string;
  design: SiteDesign;
  baseHash: string;
  catalog: CatalogPreview;
};

export function Editor({ slug, pageId, design: initial, baseHash, catalog }: EditorProps) {
  const t = useTranslations("studio.editor");
  const [design, setDesign] = useState<SiteDesign>(initial);
  const latest = useRef(design);
  const [saved, setSaved] = useState(() => ({
    pages: snapshot(initial),
    pageList: initial.site.pages.join("\n"),
    baseHash,
  }));
  const [locale, setLocale] = useState<Locale>("en");
  const [mount, setMount] = useState(0);
  const [projection, setProjection] = useState<PageData>(() =>
    project(pageData(pageOf(initial, pageId)), "en", schema),
  );
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState<"pages" | "checks" | null>(null);
  const [upgrading, setUpgrading] = useState<string | null>(null);
  // A draft left by a crash or a closed tab, when it differs from the files on disk.
  const [draft, setDraft] = useState<Draft | null>(() => {
    const found = readDraft(window.localStorage, slug);
    return found &&
      canonicalJson({ site: found.site, pages: found.pages }) !== canonicalJson(initial)
      ? found
      : null;
  });

  const commit = useCallback((next: SiteDesign) => {
    latest.current = next;
    setDesign(next);
  }, []);

  const dirty = useMemo(
    () =>
      design.site.pages.join("\n") !== saved.pageList ||
      changedPages(design, saved.pages).length > 0,
    [design, saved],
  );
  const confirmLeave = useLeaveGuard(dirty, t("leaveWarning"));

  // ------------------------------------------------------------------ crash-recovery draft
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      const stored = writeDraft(window.localStorage, slug, {
        v: 1,
        savedAt: new Date().toISOString(),
        baseHash: saved.baseHash,
        site: design.site,
        pages: [...design.pages],
      });
      if (!stored) toast.warning(t("draftNotStored"));
    }, DRAFT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [design, dirty, slug, saved.baseHash, t]);

  const reproject = useCallback(
    (next: SiteDesign, nextLocale: Locale) => {
      setProjection(project(pageData(pageOf(next, pageId)), nextLocale, schema));
      setMount((count) => count + 1);
    },
    [pageId],
  );

  const restoreDraft = () => {
    if (!draft) return;
    const next = { site: draft.site, pages: draft.pages };
    if (!next.site.pages.includes(pageId)) {
      toast.error(t("draftPageMissing"));
      return;
    }
    commit(next);
    reproject(next, locale);
    // A draft made on older files keeps their hash: Save is then refused instead of overwriting
    // what changed on disk since (code review P1-09 M2).
    if (draft.baseHash !== saved.baseHash) {
      setSaved((current) => ({ ...current, baseHash: draft.baseHash }));
    }
    setDraft(null);
  };

  const discardDraft = () => {
    clearDraft(window.localStorage, slug);
    setDraft(null);
  };

  // -------------------------------------------------------------------------- editing
  /** Copies made by Puck's Duplicate: new id → the id of the section it copies. */
  const copies = useRef(new Map<string, string>());
  const onAction = useCallback(
    (action: PuckAction, after: { data: Data }, before: { data: Data }) => {
      if (action.type !== "duplicate") return;
      for (const [copy, source] of duplicateSources(
        before.data.content as ComponentData[],
        after.data.content as ComponentData[],
        slotsOf,
        { sourceZone: action.sourceZone, sourceIndex: action.sourceIndex },
      )) {
        copies.current.set(copy, source);
      }
    },
    [],
  );

  /**
   * Stored props for a section not saved in the page yet: a duplicate's source (its other
   * language), or the section's defaults for a fresh insert. Anything else keeps the other
   * language empty, so the checks flag it.
   */
  const sourceOf = useCallback(
    (component: ComponentData) => {
      const doc = pageData(pageOf(latest.current, pageId));
      const sourceId = copies.current.get(component.props.id);
      if (sourceId) return findComponent(doc.content, sourceId, slotsOf)?.props;
      const section = editorSection(component.type);
      if (!section) return undefined;
      const { id: _id, ...props } = component.props;
      const fresh =
        canonicalJson(props) === canonicalJson(projectedDefaults(section, locale, schema));
      return fresh ? { ...section.defaultProps, _v: section.version } : undefined;
    },
    [locale, pageId],
  );

  const onChange = useCallback(
    (data: Data) => {
      const current = latest.current;
      const page = pageOf(current, pageId);
      const merged = merge(pageData(page), toPageData(data), locale, schema, newId, sourceOf);
      const next = withPageData(page, merged);
      if (canonicalJson(next) === canonicalJson(page)) return;
      commit({
        ...current,
        pages: current.pages.map((candidate) => (candidate.id === pageId ? next : candidate)),
      });
    },
    [commit, locale, pageId, sourceOf],
  );

  // The language asked for last: quick clicks during the flush end on the last one (m1).
  const requested = useRef<Locale>("en");
  const switchLocale = useCallback(
    async (next: Locale) => {
      requested.current = next;
      await flushEdits();
      if (requested.current !== next) return;
      if (next === locale) return;
      reproject(latest.current, next);
      setLocale(next);
    },
    [locale, reproject],
  );

  const save = useCallback(async () => {
    setSaving(true);
    await flushEdits();
    const current = latest.current;
    const result = await runAction((token) =>
      saveDesignAction(token, slug, {
        baseHash: saved.baseHash,
        pageIds: current.site.pages,
        changed: changedPages(current, saved.pages),
      }),
    );
    setSaving(false);
    if (!result.ok) {
      toast.error(result.error, {
        description: result.problems?.slice(0, 5).join("\n"),
        duration: 15_000,
      });
      return;
    }
    setSaved({
      pages: snapshot(current),
      pageList: current.site.pages.join("\n"),
      baseHash: result.data.baseHash,
    });
    clearDraft(window.localStorage, slug);
    toast.success(t("saved"));
  }, [saved, slug, t]);

  const applyUpgrade = useCallback(
    async (id: string) => {
      await flushEdits();
      const current = latest.current;
      const page = pageOf(current, pageId);
      const doc = pageData(page);
      const target = findComponent(doc.content, id, slotsOf);
      const section = target ? editorSection(target.type) : undefined;
      const replacement = section?.supersededBy
        ? editorSection(section.supersededBy.type)
        : undefined;
      const next = target && upgradedComponent(target, section, replacement);
      if (!next) return;
      const upgraded = withPageData(page, replaceComponent(doc, id, next, slotsOf));
      const nextDesign = {
        ...current,
        pages: current.pages.map((candidate) => (candidate.id === pageId ? upgraded : candidate)),
      };
      commit(nextDesign);
      reproject(nextDesign, locale);
      setUpgrading(null);
      toast.success(t("upgraded"));
    },
    [commit, locale, pageId, reproject, t],
  );

  /** Pages panel changes to the design (page list, names, slugs, SEO). */
  const changeDesign = useCallback(
    (next: SiteDesign) => {
      commit(next);
    },
    [commit],
  );

  // ------------------------------------------------------------------- company photos
  const [photos, setPhotos] = useState<PhotoLibrary>(catalog.photos);
  // Uploads show from memory (blob: links) until the next load; released when the editor closes.
  const localPreviews = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of localPreviews.current) URL.revokeObjectURL(url);
    },
    [],
  );
  const addPhoto = useCallback((photo: LibraryPhoto) => {
    if (photo.preview?.startsWith("blob:")) localPreviews.current.push(photo.preview);
    setPhotos((library) => withPhoto(library, photo));
  }, []);
  const picker: PhotoPickerContext = useMemo(
    () => ({ library: photos, client: studioSupabase(), addPhoto }),
    [photos, addPhoto],
  );
  const resolveImage = useMemo(() => libraryResolver(photos), [photos]);
  const ownPhotos = useMemo(() => companyPhotoIds(photos), [photos]);

  // --------------------------------------------------------------------------- canvas
  const page = pageOf(design, pageId);
  const ctx: SectionContext = useMemo(
    () => ({
      locale,
      dir: directionOf(locale),
      site: siteInfo(design.site, design.pages, locale, pageId),
      services: catalog.services(locale),
      resolveImage,
      labels: labelsFor(locale),
      year: new Date().getFullYear(),
      editing: true,
    }),
    [catalog, design.site, design.pages, locale, pageId, resolveImage],
  );
  const canvas: Canvas = useMemo(
    () => ({ locale, ctx, theme: themeToCssVariables(design.site.theme.values) }),
    [ctx, design.site.theme.values, locale],
  );

  const reference: FieldReference = useMemo(
    () => ({
      locale,
      referenceFor: (componentId, name) => {
        const doc = pageData(pageOf(design, pageId));
        const component = findComponent(doc.content, componentId, slotsOf);
        const value = component ? valueAt(component.props, fieldPath(name)) : undefined;
        const other = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
        const text = other[locale === "ar" ? "en" : "ar"];
        return typeof text === "string" && text.trim() !== "" ? text : undefined;
      },
    }),
    [design, locale, pageId],
  );

  const deferred = useDeferredValue(design);
  const checks = useMemo(
    () =>
      checkDesign({
        site: deferred.site,
        pages: deferred.pages,
        registry: editorRegistry,
        requiresModules: (type) => editorSection(type)?.requiresModules ?? [],
        enabledModules: catalog.enabledModules,
        pinned: PINNED,
        companyPhotoIds: ownPhotos,
      }),
    [catalog.enabledModules, deferred, ownPhotos],
  );

  const config = useMemo(
    () => buildConfig(EDITOR_SECTIONS, catalog.palette, locale, schema),
    [catalog.palette, locale],
  );
  const overrides: Partial<Overrides> = useMemo(
    () => ({
      headerActions: ({ children: _publish }) => <EditorHeaderActions />,
      iframe: CanvasDocument,
      fieldTypes: FIELD_TYPES,
    }),
    [],
  );

  const chrome: Chrome = {
    slug,
    pageId,
    locale,
    switchLocale,
    dirty,
    saving,
    save,
    blocking: checks.filter((check) => check.level === "blocking").length,
    warnings: checks.filter((check) => check.level === "warning").length,
    openPanel: setPanel,
    requestUpgrade: setUpgrading,
    upgradeTarget: (type) => editorSection(type)?.supersededBy?.type ?? null,
  };

  return (
    <ChromeProvider value={chrome}>
      <CanvasProvider value={canvas}>
        <FieldReferenceProvider value={reference}>
          <PhotoPickerProvider value={picker}>
            {draft ? (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 border-b bg-amber-50 px-4 py-2 text-sm"
              >
                <span>
                  {t("draftFound", {
                    date: formatDate(new Date(draft.savedAt), "en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  })}
                  {draft.baseHash !== saved.baseHash ? ` ${t("draftStale")}` : ""}
                </span>
                <button type="button" className="underline" onClick={restoreDraft}>
                  {t("restoreDraft")}
                </button>
                <button type="button" className="underline" onClick={discardDraft}>
                  {t("discardDraft")}
                </button>
              </div>
            ) : null}
            <Puck
              key={`${locale}-${mount}`}
              config={config}
              data={projection as Data}
              onChange={onChange}
              onAction={onAction}
              overrides={overrides}
              viewports={VIEWPORTS}
              headerTitle={`${t("editing")}: ${page.nav.en ?? page.nav.ar ?? page.id}`}
              height="calc(100vh - 57px)"
            />
            <PagesPanel
              open={panel === "pages"}
              onOpenChange={(open) => setPanel(open ? "pages" : null)}
              slug={slug}
              pageId={pageId}
              design={design}
              onChange={changeDesign}
              confirmLeave={confirmLeave}
              savedPageIds={saved.pageList.split("\n")}
            />
            <ChecksPanel
              open={panel === "checks"}
              onOpenChange={(open) => setPanel(open ? "checks" : null)}
              checks={checks}
              design={design}
            />
            <UpgradeDialog
              componentId={upgrading}
              page={page}
              ctx={ctx}
              onCancel={() => setUpgrading(null)}
              onConfirm={(id) => void applyUpgrade(id)}
            />
          </PhotoPickerProvider>
        </FieldReferenceProvider>
      </CanvasProvider>
    </ChromeProvider>
  );
}
