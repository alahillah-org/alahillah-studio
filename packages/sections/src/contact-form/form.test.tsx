import type { Locale } from "@alahillah/i18n";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SectionContext } from "../core/context.ts";
import { localize, renderSection } from "../registry.ts";
import { sampleContext } from "../sample.ts";

const FORMS = { apiUrl: "https://api.example.test", turnstileSiteKey: "1x00000000000000000000AA" };

function render(type: "ContactForm" | "QuoteForm", locale: Locale, extra: Partial<SectionContext>) {
  const section = localize(
    {
      type,
      props: {
        id: "form-1",
        _v: 1,
        variant: "standard",
        heading: { en: "Write to us", ar: "راسلنا" },
      },
    },
    locale,
  );
  if (!section) throw new Error("the form must render");
  return renderToStaticMarkup(renderSection(section, { ...sampleContext(locale, "/p"), ...extra }));
}

/** Every opening tag of an element type, as text. */
const tags = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];
/** React keeps some attribute names camelCase (autoComplete, tabIndex): match any case. */
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];

describe("request forms", () => {
  it("post the contract's fields only: no hidden form type, a separate honeypot name", () => {
    const html = render("ContactForm", "en", { forms: FORMS });
    const fields = [...tags(html, "input"), ...tags(html, "select"), ...tags(html, "textarea")];
    expect(fields.map((tag) => attr(tag, "name")).sort()).toEqual(
      ["company_website", "customer_name", "email", "marketing_opt_in", "message", "phone"].sort(),
    );
    expect(html).not.toContain('type="hidden"');
  });

  it("hide the honeypot from people, screen readers, the keyboard and autofill", () => {
    const html = render("ContactForm", "ar", { forms: FORMS });
    const trap = tags(html, "input").find((tag) => attr(tag, "name") === "company_website") ?? "";
    expect(attr(trap, "tabindex")).toBe("-1");
    expect(attr(trap, "autocomplete")).toBe("off");
    expect(html).toMatch(/<div aria-hidden="true" class="sr-only"><label for="form-1-honeypot">/);
  });

  it("label every field, show the privacy notice and an unticked marketing opt-in", () => {
    const html = render("ContactForm", "ar", { forms: FORMS });
    for (const tag of [...tags(html, "input"), ...tags(html, "textarea")]) {
      expect(html, attr(tag, "name")).toContain(`<label for="${attr(tag, "id")}"`);
    }
    const form = tags(html, "form")[0] ?? "";
    expect(attr(form, "aria-describedby")).toBe("form-1-privacy");
    expect(form).toContain("noValidate");
    expect(html).toContain(
      '<p id="form-1-privacy" class="text-sm text-slate-600">نستخدم بياناتك للرد على هذا الطلب، ولإرسال الأخبار والعروض إليك فقط إذا اخترت ذلك أعلاه. كما تفحص Cloudflare هذا النموذج لمنع الرسائل المزعجة.</p>',
    );
    const optIn = tags(html, "input").find((tag) => attr(tag, "name") === "marketing_opt_in");
    expect(optIn).not.toContain("checked");
  });

  it("wait for the page to be interactive before the button can send", () => {
    const html = render("ContactForm", "en", { forms: FORMS });
    expect(tags(html, "button")[0]).toContain("disabled");
    expect(html).toContain("<noscript>");
    expect(tags(html, "fieldset")[0]).not.toContain("disabled");
  });

  it("render disabled with a note when there is nowhere to post (studio, no forms config)", () => {
    const html = render("ContactForm", "en", {});
    expect(tags(html, "fieldset")[0]).toContain("disabled");
    expect(html).toContain(
      '<p role="note" class="mt-4 text-sm text-slate-600">This form is not available yet.</p>',
    );
    const editing = render("ContactForm", "en", { forms: FORMS, editing: true });
    expect(tags(editing, "fieldset")[0]).toContain("disabled");
  });

  it("let a quote name a service from the page's language, or none", () => {
    const html = render("QuoteForm", "ar", { forms: FORMS });
    expect(html).toContain(
      '<option value="" selected="">لم أحدد الخدمة بعد، أو خدمة أخرى</option>',
    );
    expect(html).toContain("تنظيف عميق");
    // The English-only sample service is never offered on the Arabic page.
    expect(html).not.toContain("Pest control");
    expect(render("ContactForm", "ar", { forms: FORMS })).not.toContain("<select");
  });
});
