import { getTranslations } from "next-intl/server";

// The UI kit in English and Arabic side by side. Each language is its own page (/dev/ui/en,
// /dev/ui/ar) with its own <html lang dir>, so dialogs, sheets and toasts behave exactly as in
// a real one-language page. Stacked on narrow screens.
export default async function UiKitSideBySidePage() {
  const t = await getTranslations("studio.devUi.sideBySide");
  const frames = [
    { locale: "en", title: t("englishFrame"), open: t("openEnglish") },
    { locale: "ar", title: t("arabicFrame"), open: t("openArabic") },
  ] as const;
  return (
    <main className="flex min-h-screen flex-col gap-4 p-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <div className="grid flex-1 gap-4 lg:grid-cols-2">
        {frames.map((frame) => (
          <section key={frame.locale} className="flex flex-col gap-2">
            <a
              href={`/dev/ui/${frame.locale}`}
              className="text-primary underline underline-offset-4"
            >
              {frame.open}
            </a>
            <iframe
              src={`/dev/ui/${frame.locale}`}
              title={frame.title}
              className="h-[80vh] w-full rounded-lg border"
            />
          </section>
        ))}
      </div>
    </main>
  );
}
