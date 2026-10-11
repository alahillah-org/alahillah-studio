// The request emails in both languages: file snapshots a reviewer can open (__snapshots__/*.html
// and *.txt), and the rules that must hold whatever the wording (direction, isolation, escaping,
// test mode, no English in an Arabic email).
import { describe, expect, it } from "vitest";
import { LOCALES } from "@alahillah/i18n";
import { MESSAGES } from "./messages.ts";
import { renderEmail, TEMPLATES, type RequestEmailData } from "./render.ts";
import { SAMPLE_REQUESTS } from "./samples.ts";

const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);
const RLO = String.fromCodePoint(0x202e);

const quote: RequestEmailData = SAMPLE_REQUESTS.quote;
const enquiry: RequestEmailData = SAMPLE_REQUESTS.enquiry;

describe("snapshots", () => {
  for (const template of TEMPLATES) {
    for (const locale of LOCALES) {
      it(`${template} in ${locale}`, async () => {
        const email = renderEmail(template, locale, quote);
        await expect(email.html).toMatchFileSnapshot(`__snapshots__/${template}.${locale}.html`);
        await expect(`Subject: ${email.subject}\n\n${email.text}`).toMatchFileSnapshot(
          `__snapshots__/${template}.${locale}.txt`,
        );
      });
    }
  }
  it("a test enquiry to the owner, in English", async () => {
    const email = renderEmail("request_received_owner", "en", enquiry);
    await expect(email.html).toMatchFileSnapshot("__snapshots__/test-enquiry.owner.en.html");
  });
});

describe("direction", () => {
  it("an Arabic email is right-to-left on html, body, every table and every cell", () => {
    const { html } = renderEmail("request_received_owner", "ar", quote);
    expect(html).toContain('<html lang="ar" dir="rtl">');
    expect(html).toContain('<body dir="rtl" lang="ar"');
    expect(html).not.toContain('dir="ltr" align');
    expect(html.match(/<table [^>]*>/g)?.every((tag) => tag.includes('dir="rtl"'))).toBe(true);
    expect(html.match(/<td [^>]*>/g)?.every((tag) => tag.includes('dir="rtl"'))).toBe(true);
    for (const element of ["h1", "p"]) {
      const tags = html.match(new RegExp(`<${element} [^>]*>`, "g")) ?? [];
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.every((tag) => tag.includes('dir="rtl" lang="ar"'))).toBe(true);
    }
    // Outlook ignores start/end: alignment is physical, and repeated in CSS.
    expect(html).toContain("direction:rtl;text-align:right;");
    // The layout's cells (only the visitor's own lines may add `start`, a progressive extra).
    expect(html.match(/<td [^>]*>/g)?.some((tag) => /text-align:(start|end)/.test(tag))).toBe(
      false,
    );
  });

  it("an English email is left-to-right", () => {
    const { html } = renderEmail("request_received_visitor", "en", quote);
    expect(html).toContain('<html lang="en" dir="ltr">');
    expect(html).toContain("direction:ltr;text-align:left;");
    expect(html).not.toContain('dir="rtl"');
  });

  it("isolates the reference, phone, email and link with <span dir=ltr><bdi>", () => {
    const { html } = renderEmail("request_received_owner", "ar", quote);
    expect(html).toContain('<span dir="ltr"><bdi dir="ltr">QT-0042</bdi></span>');
    expect(html).toContain(
      '<span dir="ltr"><bdi dir="ltr"><a href="tel:+971555550142" style="color:#173b57;">+971 55 555 0142</a></bdi></span>',
    );
    expect(html).toContain(
      '<span dir="ltr"><bdi dir="ltr"><a href="mailto:mariam@example.com" style="color:#173b57;">mariam@example.com</a></bdi></span>',
    );
    expect(html).toContain(`<bdi dir="ltr"><a href="${quote.portalUrl}"`);
    // The visitor's own words keep their own direction.
    expect(html).toContain('<bdi dir="auto">مريم الهاشمي</bdi>');
    // Each line of the message keeps its own direction.
    expect(html).toContain(
      '<div dir="auto" style="text-align:start;">أحتاج موعدًا يوم السبت.</div>',
    );
    expect(html).toContain(
      '<div dir="auto" style="text-align:start;">هل يتوفر Haircut + beard trim؟</div>',
    );
    // No dir on links (Outlook on Windows mishandles it).
    expect(html).not.toMatch(/<a [^>]*dir=/);
  });

  it("isolates left-to-right values in Arabic plain text and subjects with U+2066 … U+2069", () => {
    const email = renderEmail("request_received_owner", "ar", quote);
    expect(email.subject).toContain(`${LRI}QT-0042${PDI}`);
    expect(email.text).toContain(`${LRI}QT-0042${PDI}`);
    expect(email.text).toContain(`${LRI}+971 55 555 0142${PDI}`);
    expect(email.text).toContain(`${LRI}${quote.portalUrl}${PDI}`);
  });

  it("keeps English plain text free of isolate characters", () => {
    const email = renderEmail("request_received_owner", "en", quote);
    expect(email.subject).toBe("New quote request QT-0042 for Palm Grooming");
    expect(email.text).not.toMatch(/[⁦-⁩]/);
  });
});

describe("content", () => {
  it("escapes what the visitor typed", () => {
    const { html, text } = renderEmail("request_received_owner", "en", enquiry);
    expect(html).toContain("Sam &lt;Lee&gt; &amp; Co");
    expect(html).not.toContain("<Lee>");
    expect(text).toContain("Name: Sam <Lee> & Co");
  });

  it("removes bidirectional controls a visitor typed, so nothing can reorder the email", () => {
    const tricky: RequestEmailData = {
      ...quote,
      customer: { ...quote.customer, name: `Eve${RLO}gnp.exe` },
      message: `Hi${RLO} there`,
    };
    for (const locale of LOCALES) {
      const email = renderEmail("request_received_owner", locale, tricky);
      expect(email.html).not.toContain(RLO);
      expect(email.text).not.toContain(RLO);
    }
  });

  it("tells the owner who wrote, how to reach them, in which language, and links to the portal", () => {
    const { text } = renderEmail("request_received_owner", "en", quote);
    expect(text).toContain("Reference: QT-0042");
    expect(text).toMatch(/Received: 11 October 2026 at 12:30\sPM/u);
    expect(text).toContain("Phone: +971 55 555 0142");
    expect(text).toContain("Email: mariam@example.com");
    expect(text).toContain("Service: Haircut");
    expect(text).toContain("Website language: Arabic");
    expect(text).toContain(`Open it in My Business:\n${quote.portalUrl}`);
    expect(text).toContain("Reply to this email to write to the visitor directly.");
  });

  it("tells the visitor the reference and the service as they chose it, and nothing about the owner", () => {
    const email = renderEmail("request_received_visitor", "ar", quote);
    expect(email.subject).toBe(`استلمنا طلبك ${LRI}QT-0042${PDI}`);
    expect(email.text).toContain("الخدمة: ");
    expect(email.text).toContain("قص الشعر");
    expect(email.html).not.toContain("portal.alahillah.com");
    expect(email.html).not.toContain("tel:");
  });

  it("puts nothing the visitor typed into the visitor's confirmation (no spam through our domain)", () => {
    for (const locale of LOCALES) {
      const email = renderEmail("request_received_visitor", locale, quote);
      for (const typed of [quote.customer.name, "أحتاج موعدًا", quote.customer.phone]) {
        expect(email.html).not.toContain(typed);
        expect(email.text).not.toContain(typed);
      }
    }
  });

  it("links the visitor's address with mailto: that can't add a subject or body", () => {
    const tricky: RequestEmailData = {
      ...quote,
      customer: { ...quote.customer, email: "a@x.example?body=hi" },
    };
    const { html } = renderEmail("request_received_owner", "en", tricky);
    expect(html).toContain('href="mailto:a@x.example%3Fbody%3Dhi"');
  });

  it("drops rows the request doesn't have, and the reply hint without a visitor address", () => {
    const bare: RequestEmailData = {
      ...quote,
      customer: { name: "Ali", phone: "+971555550100", email: null },
      message: null,
      serviceName: null,
      portalUrl: null,
    };
    const { html, text } = renderEmail("request_received_owner", "en", bare);
    expect(text).not.toContain("Email:");
    expect(text).not.toContain("Message:");
    expect(text).not.toContain("Service:");
    expect(text).not.toContain("Reply to this email");
    expect(html).not.toContain("My Business</a>");
  });

  it("never prints the English business name in an Arabic email", () => {
    const englishOnly: RequestEmailData = { ...quote, businessName: { en: "Palm Grooming" } };
    for (const template of TEMPLATES) {
      const email = renderEmail(template, "ar", englishOnly);
      expect(email.html).not.toContain("Palm Grooming");
      expect(email.text).not.toContain("Palm Grooming");
      expect(email.subject).not.toContain("Palm Grooming");
    }
    expect(renderEmail("request_received_owner", "ar", englishOnly).text).toContain(
      MESSAGES.ownerIntroUnnamed.ar,
    );
  });

  it("never prints a service name in another language: the row is hidden instead", () => {
    const englishOnly: RequestEmailData = { ...quote, serviceName: { en: "Haircut" } };
    for (const template of TEMPLATES) {
      const email = renderEmail(template, "ar", englishOnly);
      expect(email.text).not.toContain(MESSAGES.service.ar);
      expect(email.html).not.toContain(MESSAGES.service.ar);
    }
  });

  it("marks a test submission in the subject, the body and the text", () => {
    for (const locale of LOCALES) {
      const email = renderEmail("request_received_owner", locale, enquiry);
      expect(email.subject.startsWith(locale === "en" ? "[TEST] " : "[تجريبي] ")).toBe(true);
      expect(email.html).toContain(MESSAGES.testBanner[locale]);
      expect(email.text.startsWith(MESSAGES.testBanner[locale])).toBe(true);
    }
    const real = renderEmail("request_received_owner", "en", quote);
    expect(real.subject).not.toContain("[TEST]");
    expect(real.html).not.toContain(MESSAGES.testBanner.en);
  });

  it("renders the same bytes every time (Resend refuses a retry with a different body)", () => {
    for (const template of TEMPLATES) {
      expect(renderEmail(template, "ar", quote)).toEqual(renderEmail(template, "ar", quote));
    }
  });
});

describe("messages", () => {
  const placeholders = (text: string) =>
    [...text.matchAll(/\{([a-z]+)\}/g)].map((m) => m[1]).sort();

  it("has every string in both languages, with the same placeholders", () => {
    for (const [key, message] of Object.entries(MESSAGES)) {
      expect(message.en.trim(), key).not.toBe("");
      expect(message.ar.trim(), key).not.toBe("");
      expect(placeholders(message.ar), key).toEqual(placeholders(message.en));
      // Arabic strings are Arabic (Latin only inside placeholders).
      expect(message.ar.replace(/\{[a-z]+\}/g, ""), key).toMatch(/[؀-ۿ]/);
      // …and no Latin text leaked in.
      expect(message.ar.replace(/\{[a-z]+\}/g, ""), key).not.toMatch(/[A-Za-z]/);
    }
  });
});
