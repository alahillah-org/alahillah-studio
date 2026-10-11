import { directionOf, LOCALES, type Locale } from "@alahillah/i18n";
import {
  renderEmail,
  SAMPLE_REQUESTS,
  TEMPLATES,
  type RequestEmailData,
  type TemplateId,
} from "@alahillah/notifications";
import { getTranslations } from "next-intl/server";

// The request emails exactly as the api Worker sends them (P1-13): the same renderEmail, with
// made-up sample requests. Each email is its own document in a sandboxed frame (no scripts, no
// same-origin), with its subject and the plain-text part under it.
export default async function EmailPreviewPage() {
  const t = await getTranslations("studio.devEmails");
  const samples: { id: string; title: string; data: RequestEmailData }[] = [
    { id: "quote", title: t("sampleQuote"), data: SAMPLE_REQUESTS.quote },
    { id: "test-enquiry", title: t("sampleTestEnquiry"), data: SAMPLE_REQUESTS.enquiry },
  ];
  const templateTitle: Record<TemplateId, string> = {
    request_received_owner: t("ownerTemplate"),
    request_received_visitor: t("visitorTemplate"),
  };
  const localeTitle: Record<Locale, string> = { en: t("english"), ar: t("arabic") };

  return (
    <main className="flex min-h-screen flex-col gap-8 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">{t("intro")}</p>
      </header>
      {samples.map((sample) => (
        <section key={sample.id} className="flex flex-col gap-6">
          <h2 className="text-lg font-semibold">{sample.title}</h2>
          {TEMPLATES.map((template) => (
            <div key={template} className="flex flex-col gap-3">
              <h3 className="font-medium">{templateTitle[template]}</h3>
              <div className="grid gap-4 lg:grid-cols-2">
                {LOCALES.map((locale) => {
                  const email = renderEmail(template, locale, sample.data);
                  const title = `${sample.title} · ${templateTitle[template]} · ${localeTitle[locale]}`;
                  return (
                    <figure key={locale} className="flex min-w-0 flex-col gap-2">
                      <figcaption className="text-sm">
                        <span className="font-medium">{localeTitle[locale]}</span>
                        {" · "}
                        {t("subject")}{" "}
                        <bdi dir={directionOf(locale)} data-testid="email-subject">
                          {email.subject}
                        </bdi>
                      </figcaption>
                      <iframe
                        title={title}
                        srcDoc={email.html}
                        sandbox=""
                        className="h-[640px] w-full rounded-lg border bg-white"
                      />
                      <details className="rounded-lg border p-2">
                        <summary className="cursor-pointer text-sm">{t("plainText")}</summary>
                        <pre
                          dir={directionOf(locale)}
                          className="mt-2 overflow-x-auto text-sm whitespace-pre-wrap"
                        >
                          {email.text}
                        </pre>
                      </details>
                    </figure>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}
    </main>
  );
}
