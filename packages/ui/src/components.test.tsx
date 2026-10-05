import { createTranslator } from "use-intl/core";
import { IntlProvider } from "use-intl";
import enCommon from "@alahillah/i18n/messages/en/common.json";
import arCommon from "@alahillah/i18n/messages/ar/common.json";
import { intlLocale, type Locale } from "@alahillah/i18n";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Bdi } from "./components/bdi.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/tabs.tsx";
import { UiLocaleProvider, useUiLocale } from "./components/direction.tsx";

const COMMON = { en: enCommon, ar: arCommon };

function Providers({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <IntlProvider
      locale={intlLocale(locale)}
      messages={{ common: COMMON[locale] }}
      timeZone="Asia/Dubai"
    >
      <UiLocaleProvider locale={locale}>{children}</UiLocaleProvider>
    </IntlProvider>
  );
}

function ShowLocale() {
  const { locale, dir } = useUiLocale();
  return <output>{`${locale} ${dir}`}</output>;
}

describe("UiLocaleProvider", () => {
  it("gives components the locale's direction", () => {
    expect(
      renderToStaticMarkup(
        <Providers locale="ar">
          <ShowLocale />
        </Providers>,
      ),
    ).toBe("<output>ar rtl</output>");
  });

  it("refuses to render a component without a provider, instead of silently going LTR", () => {
    expect(() => renderToStaticMarkup(<ShowLocale />)).toThrow(/UiLocaleProvider/);
  });

  it("makes Radix Tabs right-to-left in Arabic (Radix ignores <html dir>)", () => {
    const tabs = (locale: Locale) =>
      renderToStaticMarkup(
        <Providers locale={locale}>
          <Tabs defaultValue="a">
            <TabsList>
              <TabsTrigger value="a">A</TabsTrigger>
            </TabsList>
            <TabsContent value="a">A</TabsContent>
          </Tabs>
        </Providers>,
      );
    expect(tabs("ar")).toMatch(/^<div dir="rtl"/);
    expect(tabs("en")).toMatch(/^<div dir="ltr"/);
  });
});

describe("Bdi", () => {
  it("keeps phone numbers left to right by default", () => {
    expect(renderToStaticMarkup(<Bdi>+971 4 123 4567</Bdi>)).toBe(
      '<bdi dir="ltr">+971 4 123 4567</bdi>',
    );
  });

  it("lets names pick their own direction", () => {
    expect(renderToStaticMarkup(<Bdi dir="auto">برايت كلين</Bdi>)).toBe(
      '<bdi dir="auto">برايت كلين</bdi>',
    );
  });
});

describe("kit messages", () => {
  it("translates the labels the kit renders itself", () => {
    const t = createTranslator({
      locale: intlLocale("ar"),
      messages: { common: arCommon },
      namespace: "common",
    });
    expect([t("close"), t("notifications"), t("closeNotification")]).toEqual([
      "إغلاق",
      "الإشعارات",
      "إغلاق الإشعار",
    ]);
  });
});
