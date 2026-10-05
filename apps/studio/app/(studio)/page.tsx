import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function HomePage() {
  const t = await getTranslations("studio.home");
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <p className="text-muted-foreground mt-4">
        {t.rich("intro", {
          code: (chunks) => (
            <code dir="ltr" className="bg-muted rounded px-1">
              {chunks}
            </code>
          ),
        })}
      </p>
      <ul className="mt-6 space-y-2">
        <li>
          <Link href="/dev/ui" className="text-primary underline underline-offset-4">
            {t("uiKit")}
          </Link>
        </li>
        <li>
          <Link href="/gallery" className="text-primary underline underline-offset-4">
            {t("sectionGallery")}
          </Link>
        </li>
      </ul>
    </main>
  );
}
