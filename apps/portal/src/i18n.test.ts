import { describe, expect, it } from "vitest";
import { MESSAGES, portalTranslator } from "./i18n";
import { isolateLtr } from "./requests/contact";
import { whatsappMessage } from "./requests/whatsapp-message";

describe("MESSAGES", () => {
  // Key parity, empty strings and untranslated Arabic are checked for every catalog in
  // packages/i18n (catalogs.test.ts). Here: the portal loads exactly its namespaces.
  it("loads the common, catalog and portal messages in both languages", () => {
    expect(Object.keys(MESSAGES.en)).toEqual(["common", "catalog", "portal"]);
    expect(Object.keys(MESSAGES.ar)).toEqual(["common", "catalog", "portal"]);
  });

  it("names the installed app as the plan does, in both languages", () => {
    expect(MESSAGES.en.portal.documentTitle).toBe("My Business · Al Ahillah");
    expect(MESSAGES.ar.portal.documentTitle).toBe("أعمالي · الأهلة");
  });
});

describe("the WhatsApp message", () => {
  it("is written in the visitor's language, with the reference intact", () => {
    const values = { name: "Sara", company: "Bright Clean", reference: "QT-0042" };
    expect(portalTranslator("en")("whatsappMessage", values)).toBe(
      "Hello Sara, this is Bright Clean about your request QT-0042.",
    );
    const ar = portalTranslator("ar")("whatsappMessage", {
      name: "سارة",
      company: "برايت كلين",
      reference: isolateLtr("QT-0042"),
    });
    expect(ar).toBe("مرحبًا سارة، معك برايت كلين بخصوص طلبك \u2066QT-0042\u2069.");
  });
});

describe("whatsappMessage", () => {
  const company = { id: "c", slug: "bright-clean", name: { en: "Bright Clean", ar: "برايت كلين" } };
  const englishOnly = { id: "c", slug: "acme-dental", name: { en: "Acme Dental" } };

  it("names the business in the visitor's language", () => {
    expect(whatsappMessage("ar", { customerName: "سارة", reference: "QT-0042" }, company)).toBe(
      "مرحبًا سارة، معك برايت كلين بخصوص طلبك \u2066QT-0042\u2069.",
    );
    expect(whatsappMessage("en", { customerName: null, reference: "EQ-0007" }, company)).toBe(
      "Hello, this is Bright Clean about your request EQ-0007.",
    );
  });

  it("leaves the business out rather than show its slug or English name to an Arabic visitor", () => {
    const ar = whatsappMessage("ar", { customerName: "سارة", reference: "QT-0042" }, englishOnly);
    expect(ar).toBe("مرحبًا سارة، بخصوص طلبك \u2066QT-0042\u2069.");
    expect(ar).not.toMatch(/acme|Acme/);
    expect(whatsappMessage("ar", { customerName: null, reference: "QT-0042" }, englishOnly)).toBe(
      "مرحبًا، بخصوص طلبك \u2066QT-0042\u2069.",
    );
  });
});
