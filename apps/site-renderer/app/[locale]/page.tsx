import { isLocale } from "@alahillah/i18n";
import { notFound } from "next/navigation";

const MESSAGE = {
  en: "Site renderer skeleton. Real pages are rendered from a site snapshot (prompt P1-10).",
  ar: "هيكل عارض المواقع. تُعرض الصفحات الفعلية من لقطة الموقع (المهمة P1-10).",
} as const;

export default async function LocaleHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <main className="mx-auto max-w-2xl px-6 py-16 text-start">{MESSAGE[locale]}</main>;
}
