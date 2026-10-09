"use client";

// The visual editor route (P1-09): /sites/<slug>/pages/<pageId>/edit. Loads the design through
// the engine (upgraded in memory, validated) and the live catalog with the staff session.
import type { SiteDesign } from "@alahillah/engine";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Editor } from "../../../../../../../../components/editor/editor";
import {
  loadCatalogPreview,
  type CatalogPreview,
} from "../../../../../../../../components/editor/catalog-preview";
import { runAction } from "../../../../../../../../lib/browser/run-action";
import { studioSupabase } from "../../../../../../../../lib/browser/supabase";
import { loadDesignAction } from "../../actions";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string; problems: string[] }
  | { status: "ready"; design: SiteDesign; baseHash: string; catalog: CatalogPreview };

export default function EditPage() {
  const t = useTranslations("studio.editor");
  const params = useParams<{ slug: string; pageId: string }>();
  const slug = String(params.slug);
  const pageId = String(params.pageId);
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await runAction((token) => loadDesignAction(token, slug));
      if (cancelled) return;
      if (!result.ok) {
        setLoad({ status: "error", message: result.error, problems: result.problems ?? [] });
        return;
      }
      const { site, pages, baseHash } = result.data;
      if (!site.pages.includes(pageId)) {
        setLoad({ status: "error", message: t("noSuchPage"), problems: [] });
        return;
      }
      try {
        const catalog = await loadCatalogPreview(studioSupabase(), site, pages);
        if (!cancelled) setLoad({ status: "ready", design: { site, pages }, baseHash, catalog });
      } catch (error) {
        console.error("editor: catalog not loaded", error);
        if (!cancelled) setLoad({ status: "error", message: t("catalogFailed"), problems: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, pageId, t]);

  if (load.status === "loading") {
    return (
      <p role="status" className="p-6">
        {t("loading")}
      </p>
    );
  }
  if (load.status === "error") {
    return (
      <div className="space-y-2 p-6">
        <p role="alert" className="text-destructive">
          {load.message}
        </p>
        {load.problems.length > 0 ? (
          <ul className="list-disc ps-5 text-sm [overflow-wrap:anywhere]">
            {load.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
        <Link href="/" className="underline">
          {t("backToLibrary")}
        </Link>
      </div>
    );
  }
  return (
    <Editor
      key={`${slug}/${pageId}`}
      slug={slug}
      pageId={pageId}
      design={load.design}
      baseHash={load.baseHash}
      catalog={load.catalog}
    />
  );
}
