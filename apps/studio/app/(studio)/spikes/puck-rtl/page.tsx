import "@puckeditor/core/puck.css";
import type { Metadata } from "next";
import Link from "next/link";
import { t } from "./messages";
import { SpikeEditor } from "./spike-editor";

export const metadata: Metadata = { title: t("pageTitle") };

export default async function PuckRtlSpikePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { approach } = await searchParams;
  const current = approach === "b" ? "b" : "a";
  return (
    <main>
      <nav
        aria-label={t("spikeNav")}
        className="flex flex-wrap items-center gap-4 border-b border-neutral-300 px-4 py-2 text-sm"
      >
        <span className="font-semibold">{t("pageTitle")}</span>
        <Link
          href="?approach=a"
          aria-current={current === "a" ? "page" : undefined}
          className="underline"
        >
          {t("approachA")}
        </Link>
        <Link
          href="?approach=b"
          aria-current={current === "b" ? "page" : undefined}
          className="underline"
        >
          {t("approachB")}
        </Link>
      </nav>
      <SpikeEditor key={current} approach={current} />
    </main>
  );
}
