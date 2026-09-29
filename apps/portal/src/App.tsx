import { directionOf, type Locale } from "@alahillah/i18n";
import { useEffect, useState } from "react";

const TEXT = {
  en: { title: "My Business", body: "Portal skeleton. Built by prompt P1-14.", switch: "العربية" },
  ar: { title: "أعمالي", body: "هيكل البوابة. تُبنى في المهمة P1-14.", switch: "English" },
} as const;

export function App() {
  const [locale, setLocale] = useState<Locale>("en");

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
  }, [locale]);

  const t = TEXT[locale];
  return (
    <main className="mx-auto max-w-xl px-6 py-16 text-start">
      <h1 className="text-2xl font-semibold">{t.title}</h1>
      <p className="mt-4 text-neutral-600">{t.body}</p>
      <button
        type="button"
        className="mt-6 rounded-md border px-4 py-2"
        onClick={() => setLocale(locale === "en" ? "ar" : "en")}
      >
        {t.switch}
      </button>
    </main>
  );
}
