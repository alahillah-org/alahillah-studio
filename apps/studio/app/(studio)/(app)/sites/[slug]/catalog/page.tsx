"use client";

// The catalog of one site's company (P1-08): the shared editors with the staff session (aal2; RLS
// lets agency staff manage any company). The company comes from the site's design file.
import { CatalogEditor } from "@alahillah/ui/catalog";
import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { runAction } from "../../../../../../lib/browser/run-action";
import { studioSupabase } from "../../../../../../lib/browser/supabase";
import { loadSettingsAction } from "../../../actions";

type Load =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; companyId: string | null };

export default function CatalogPage() {
  const t = useTranslations("studio.catalogPage");
  const slug = String(useParams<{ slug: string }>().slug);
  const [load, setLoad] = useState<Load>({ status: "loading" });

  useEffect(() => {
    void (async () => {
      const result = await runAction((token) => loadSettingsAction(token, slug));
      setLoad(
        result.ok
          ? { status: "ready", companyId: result.data.site.companyId }
          : { status: "error", message: result.error },
      );
    })();
  }, [slug]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground font-mono text-sm" dir="ltr">
          sites/{slug}
        </p>
      </div>
      {load.status === "loading" ? <p role="status">{t("loading")}</p> : null}
      {load.status === "error" ? (
        <p role="alert" className="text-destructive">
          {load.message}
        </p>
      ) : null}
      {load.status === "ready" && load.companyId === null ? <p>{t("noCompany")}</p> : null}
      {load.status === "ready" && load.companyId ? (
        <CatalogEditor client={studioSupabase()} companyId={load.companyId} />
      ) : null}
    </main>
  );
}
