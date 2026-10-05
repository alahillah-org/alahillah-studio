import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { isolateLtr } from "./bidi.tsx";
import { formatPhone, telHref, whatsappHref } from "./phone.ts";

const html = (text: string) => renderToStaticMarkup(<p dir="rtl">{isolateLtr(text)}</p>);

describe("isolateLtr (ADR-0010 fixture)", () => {
  it("isolates a phone number, an AED amount and an email in an Arabic paragraph", () => {
    const text = "اتصل بنا على +971 4 123 4567 أو راسلنا info@palm.ae، السعر AED 99 فقط.";
    expect(html(text)).toBe(
      '<p dir="rtl">اتصل بنا على <bdi dir="ltr">+971 4 123 4567</bdi> أو راسلنا ' +
        '<bdi dir="ltr">info@palm.ae</bdi>، السعر <bdi dir="ltr">AED 99</bdi> فقط.</p>',
    );
  });

  it("keeps trailing Arabic punctuation outside a URL", () => {
    expect(html("زوروا www.palm.ae؟")).toBe(
      '<p dir="rtl">زوروا <bdi dir="ltr">www.palm.ae</bdi>؟</p>',
    );
  });

  it("leaves years, times and short numbers as text", () => {
    const text = "منذ عام 1998، من 9 إلى 5، الطابق 12";
    expect(html(text)).toBe(`<p dir="rtl">${text}</p>`);
  });

  it("handles Arabic-Indic digits and mobile numbers", () => {
    expect(html("رقمنا ٠٥٠ ١٢٣ ٤٥٦٧")).toBe(
      '<p dir="rtl">رقمنا <bdi dir="ltr">٠٥٠ ١٢٣ ٤٥٦٧</bdi></p>',
    );
    expect(html("Call 050-123-4567 now")).toBe(
      '<p dir="rtl">Call <bdi dir="ltr">050-123-4567</bdi> now</p>',
    );
  });

  it("returns plain text unchanged when there is nothing to isolate", () => {
    expect(isolateLtr("مرحبا")).toBe("مرحبا");
  });
});

describe("phone links", () => {
  it("builds tel: and wa.me links from stored numbers", () => {
    expect(telHref("+971 4 123 4567")).toBe("tel:+97141234567");
    expect(whatsappHref("+971 50 123 4567")).toBe("https://wa.me/971501234567");
    expect(whatsappHref("+971501234567", "مرحبا، أريد حجزًا")).toBe(
      "https://wa.me/971501234567?text=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7%D8%8C%20%D8%A3%D8%B1%D9%8A%D8%AF%20%D8%AD%D8%AC%D8%B2%D9%8B%D8%A7",
    );
  });

  it("formats UAE mobiles and landlines, and keeps other numbers as stored", () => {
    expect(formatPhone("+971501234567")).toBe("+971 50 123 4567");
    expect(formatPhone("+97141234567")).toBe("+971 4 123 4567");
    expect(formatPhone("+44 20 7946 0958")).toBe("+44 20 7946 0958");
  });
});
