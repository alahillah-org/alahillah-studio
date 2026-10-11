"use client";

// The library (P1-07): templates and sites from the repository, joined with Supabase, with search,
// filters and "changed since the last commit" hints.
import { Badge } from "@alahillah/ui/components/badge";
import { Input } from "@alahillah/ui/components/input";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { runAction } from "../../../lib/browser/run-action";
import { libraryAction, type LibraryItem } from "./actions";

const SELECT = "h-9 rounded-md border bg-transparent px-2 text-sm";

/** Blank names count as missing ("" is not nullish). */
const text = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);
const nameEn = (item: LibraryItem) =>
  text(item.company?.name.en) ?? text(item.title.en) ?? item.name;
const nameAr = (item: LibraryItem) => text(item.company?.name.ar) ?? text(item.title.ar);

export default function LibraryPage() {
  const t = useTranslations("studio.library");
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await runAction((token) => libraryAction(token));
      if (cancelled) return;
      if (result.ok) setItems(result.data);
      else setError(result.error);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const statuses = useMemo(
    () => [...new Set((items ?? []).map((item) => item.label))].sort(),
    [items],
  );
  const types = useMemo(
    () => [...new Set((items ?? []).map((item) => item.websiteType))].sort(),
    [items],
  );
  const shown = (items ?? []).filter((item) => {
    const haystack = [
      item.name,
      item.title.en,
      item.title.ar,
      item.company?.name.en,
      item.company?.name.ar,
    ]
      .join(" ")
      .toLowerCase();
    return (
      haystack.includes(query.trim().toLowerCase()) &&
      (status === "all" || item.label === status) &&
      (type === "all" || item.websiteType === type)
    );
  });

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="library-search">
            {t("search")}
          </label>
          <Input
            id="library-search"
            type="search"
            dir="auto"
            placeholder={t("search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-56"
          />
          <select
            aria-label={t("status")}
            className={SELECT}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">{t("allStatuses")}</option>
            {statuses.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            aria-label={t("websiteType")}
            className={SELECT}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="all">{t("allTypes")}</option>
            {types.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      {items === null && !error ? <p role="status">{t("loading")}</p> : null}
      {(["templates", "sites"] as const).map((kind) => {
        const list = shown.filter((item) => item.kind === kind);
        return (
          <section key={kind} aria-labelledby={`${kind}-heading`} className="space-y-3">
            <h2 id={`${kind}-heading`} className="text-lg font-semibold">
              {t(kind)}
            </h2>
            {items !== null && list.length === 0 ? (
              <p className="text-muted-foreground">{t("none")}</p>
            ) : null}
            <ul className="grid gap-3 md:grid-cols-2">
              {list.map((item) => (
                <li
                  key={`${kind}/${item.name}`}
                  data-design={`${kind}/${item.name}`}
                  className="space-y-2 rounded-lg border p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">
                      <bdi>{nameEn(item)}</bdi>
                      {nameAr(item) ? (
                        <bdi lang="ar" dir="rtl" className="text-muted-foreground ms-2">
                          {nameAr(item)}
                        </bdi>
                      ) : null}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant="secondary">{item.label}</Badge>
                      {item.company ? (
                        <Badge variant="outline" data-testid="company-status">
                          {item.company.status}
                        </Badge>
                      ) : null}
                      <Badge variant="outline">{item.websiteType}</Badge>
                      {item.change ? (
                        <Badge>{t(item.change === "new" ? "newFiles" : "changed")}</Badge>
                      ) : null}
                    </div>
                  </div>
                  <p className="text-muted-foreground font-mono text-sm" dir="ltr">
                    {kind}/{item.name}
                  </p>
                  {item.problems.length > 0 ? (
                    <details className="text-destructive text-sm">
                      <summary>{t("problems", { count: item.problems.length })}</summary>
                      <ul className="mt-1 list-disc ps-5 [overflow-wrap:anywhere]" dir="ltr">
                        {item.problems.slice(0, 10).map((problem) => (
                          <li key={problem}>
                            <bdi>{problem}</bdi>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <div className="flex flex-wrap gap-3 text-sm">
                    {kind === "templates" && item.problems.length === 0 ? (
                      <Link
                        className="underline underline-offset-4"
                        href={`/new?template=${item.name}`}
                      >
                        {t("useTemplate")}
                      </Link>
                    ) : null}
                    {kind === "sites" && item.problems.length === 0 ? (
                      <Link
                        className="underline underline-offset-4"
                        href={`/sites/${item.name}/settings`}
                      >
                        {t("settings")}
                      </Link>
                    ) : null}
                    {kind === "sites" && item.problems.length === 0 && item.firstPage ? (
                      <Link
                        className="underline underline-offset-4"
                        href={`/sites/${item.name}/pages/${item.firstPage}/edit`}
                      >
                        {t("editPages")}
                      </Link>
                    ) : null}
                    {kind === "sites" && item.companyId ? (
                      <Link
                        className="underline underline-offset-4"
                        href={`/sites/${item.name}/catalog`}
                      >
                        {t("catalog")}
                      </Link>
                    ) : null}
                    {kind === "sites" && item.live ? (
                      <Link
                        className="underline underline-offset-4"
                        href={`/sites/${item.name}/save-as-template`}
                      >
                        {t("saveAsTemplate")}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
