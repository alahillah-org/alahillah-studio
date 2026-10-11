import { describe, expect, it } from "vitest";
import {
  localizedText,
  optionalLocalizedText,
  reorderIds,
  requestNote,
  serviceCreate,
  photoCreate,
  photoUpdate,
  serviceUpdate,
  submitRequestArgs,
  submitRequestBody,
} from "./schemas.ts";

const COMPANY = "00000000-0000-4000-a000-00000000000a";
const SITE = "00000000-0000-4000-e000-00000000000a";
const SERVICE = "00000000-0000-4000-d000-0000000000a1";

describe("localizedText", () => {
  const name = localizedText(200);

  it("trims each language and drops a blank one (blank hides the item there)", () => {
    expect(name.parse({ en: "  Haircut ", ar: " \u00a0" })).toEqual({ en: "Haircut" });
  });
  it("needs English or Arabic", () => {
    expect(name.safeParse({ en: "  ", ar: "" }).success).toBe(false);
    expect(name.safeParse({}).success).toBe(false);
  });
  it("refuses other languages, non-strings and text over the limit", () => {
    expect(name.safeParse({ en: "Haircut", fr: "Coupe" }).success).toBe(false);
    expect(name.safeParse({ en: 1 }).success).toBe(false);
    const long = name.safeParse({ ar: "س".repeat(201) });
    expect(long.success).toBe(false);
    expect(long.error?.issues[0]?.path).toEqual(["ar"]);
  });
  it("refuses a line break in a one-line field and a bidi override anywhere", () => {
    expect(name.safeParse({ en: "Hair\ncut" }).success).toBe(false);
    expect(localizedText(5000, true).parse({ en: "One.\r\n\r\nTwo." })).toEqual({
      en: "One.\n\nTwo.",
    });
    expect(localizedText(5000, true).safeParse({ en: "a\u202eb" }).success).toBe(false);
  });
  it("optional text: null or all-blank clears the column", () => {
    const desc = optionalLocalizedText(300);
    expect(desc.parse(null)).toBeNull();
    expect(desc.parse({ en: " ", ar: "" })).toBeNull();
    expect(desc.parse({ ar: "غسيل" })).toEqual({ ar: "غسيل" });
  });
});

describe("service schemas", () => {
  it("accept a full new service and output database columns", () => {
    expect(
      serviceCreate.parse({
        company_id: COMPANY,
        name: { en: "Haircut", ar: "قص الشعر" },
        short_desc: { en: "Wash and cut" },
        price_label: null,
        featured: true,
        sort: 3,
      }),
    ).toEqual({
      company_id: COMPANY,
      name: { en: "Haircut", ar: "قص الشعر" },
      short_desc: { en: "Wash and cut" },
      price_label: null,
      featured: true,
      sort: 3,
    });
  });
  it("refuse columns nobody signed in may write", () => {
    expect(
      serviceCreate.safeParse({ company_id: COMPANY, name: { en: "X" }, deleted_at: "2000-01-01" })
        .success,
    ).toBe(false);
    expect(serviceUpdate.safeParse({ company_id: COMPANY }).success).toBe(false);
    expect(serviceUpdate.safeParse({ id: COMPANY }).success).toBe(false);
  });
  it("refuse an empty change", () => {
    expect(serviceUpdate.safeParse({}).success).toBe(false);
  });
  it("refuse a sort outside a 4-byte integer", () => {
    expect(serviceUpdate.safeParse({ sort: 2 ** 31 }).success).toBe(false);
  });
});

describe("reorderIds", () => {
  it("accepts 1..500 distinct ids", () => {
    expect(reorderIds.safeParse([COMPANY]).success).toBe(true);
    expect(reorderIds.safeParse([]).success).toBe(false);
    expect(reorderIds.safeParse([COMPANY, COMPANY]).success).toBe(false);
    expect(
      reorderIds.safeParse(Array.from({ length: 501 }, () => crypto.randomUUID())).success,
    ).toBe(false);
  });
});

describe("requestNote", () => {
  it("trims, keeps paragraphs and caps at 2000 characters", () => {
    expect(requestNote.parse("  Called back.\r\nWill visit Monday.  ")).toBe(
      "Called back.\nWill visit Monday.",
    );
    expect(requestNote.safeParse("x".repeat(2001)).success).toBe(false);
    expect(requestNote.safeParse("see \u202eevil").success).toBe(false);
  });
});

describe("submitRequestBody (mirrors submit_request)", () => {
  const base = {
    type: "enquiry",
    locale: "ar",
    customer_name: "\u00a0 Layla Hassan \u3000",
    consent_text_version: "v1",
  };

  it("normalises like the database and fills the defaults", () => {
    expect(
      submitRequestBody.parse({
        ...base,
        email: " Layla@Example.TEST ",
        phone: " ",
        message: " Hello\r\nSecond line ",
      }),
    ).toEqual({
      type: "enquiry",
      locale: "ar",
      customer_name: "Layla Hassan",
      email: "layla@example.test",
      message: "Hello\nSecond line",
      consent_text_version: "v1",
      marketing_opt_in: false,
    });
  });

  it.each([
    ["an unknown type", { type: "booking" }],
    ["an unknown locale", { locale: "fr" }],
    ["a blank name", { customer_name: " \u00a0\u2003 " }],
    ["a name over 120 characters", { customer_name: "x".repeat(121) }],
    ["a line break in the name", { customer_name: "Line\nBreak" }],
    ["a zero-width space in the name", { customer_name: "Ali\u200bce" }],
    ["a bidi override in the name", { customer_name: "Eve\u202elive" }],
    ["a direction mark in the name", { customer_name: "\u200fAhmed" }],
    ["a malformed phone", { phone: "call me" }],
    ["Arabic-Indic digits in the phone", { phone: "+٩٧١٥٠٠٠٠٠٠٠" }],
    ["a malformed email", { email: "not-an-email" }],
    ["a line break in the email", { email: "a@example.test\nBcc: b@example.test" }],
    ["a zero-width character in the email", { email: "a\u200b@example.test" }],
    ["a message over 2000 characters", { phone: "+971500000000", message: "x".repeat(2001) }],
    [
      "a bidi override in the message",
      { phone: "+971500000000", message: "Pay \u202eto\u202c here" },
    ],
    ["a control character in the message", { phone: "+971500000000", message: "bell\u0007" }],
    ["an empty consent version", { phone: "+971500000000", consent_text_version: "" }],
    [
      "a consent version that is not a token",
      { phone: "+971500000000", consent_text_version: "v 1" },
    ],
    ["no phone and no email", { phone: " ", email: "" }],
    ["a line separator in the name", { customer_name: "Eve\u2028Subject: hi" }],
    ["a company id field", { phone: "+971500000000", company_id: SITE }],
    // The Worker decides these from the Origin; a body that names them is refused outright.
    ["a site id field", { phone: "+971500000000", site_id: SITE }],
    ["a test-mode field", { phone: "+971500000000", is_test: false }],
    // P1-10: only a quote names a service, by its id.
    ["a service on an enquiry", { phone: "+971500000000", service_id: SERVICE }],
    [
      "a service that is not an id",
      { type: "quote", phone: "+971500000000", service_id: "Haircut" },
    ],
  ])("refuses %s", (_label, changes) => {
    const input = { phone: "+971500000000", ...base, ...changes };
    expect(submitRequestBody.safeParse(input).success).toBe(false);
  });
});

describe("submitRequestArgs", () => {
  const body = submitRequestBody.parse({
    type: "quote",
    locale: "en",
    customer_name: "Omar",
    consent_text_version: "v1",
    phone: "+971 50 000 0000",
  });

  it("adds the site and test mode the Worker derived, and leaves out empty fields", () => {
    expect(submitRequestArgs(body, { siteId: SITE, isTest: true })).toEqual({
      p_site_id: SITE,
      p_type: "quote",
      p_locale: "en",
      p_customer_name: "Omar",
      p_consent_text_version: "v1",
      p_phone: "+971 50 000 0000",
      p_marketing_opt_in: false,
      p_is_test: true,
    });
  });
  it("refuses a site id that is not a uuid", () => {
    expect(() => submitRequestArgs(body, { siteId: "company-a", isTest: false })).toThrow();
  });
  it("passes a quote's chosen service (P1-10)", () => {
    const quote = submitRequestBody.parse({
      type: "quote",
      locale: "ar",
      customer_name: "Omar",
      consent_text_version: "v1",
      phone: "+971 50 000 0000",
      service_id: SERVICE,
    });
    expect(submitRequestArgs(quote, { siteId: SITE, isTest: false })).toMatchObject({
      p_type: "quote",
      p_service_id: SERVICE,
    });
  });
});

describe("photo schemas (P1-08 uploads)", () => {
  const path = `companies/${COMPANY}/front-desk.webp`;

  it("accept a photo in its company folder", () => {
    expect(
      photoCreate.parse({
        company_id: COMPANY,
        storage_path: path,
        width: 1600,
        height: 900,
        focal_x: 0.25,
      }),
    ).toEqual({ company_id: COMPANY, storage_path: path, width: 1600, height: 900, focal_x: 0.25 });
  });
  it.each([
    ["another company's folder", { storage_path: `companies/${SITE}/front-desk.webp` }],
    ["an upper-case extension", { storage_path: `companies/${COMPANY}/IMG_0001.JPG` }],
    ["a non-image extension", { storage_path: `companies/${COMPANY}/page.html` }],
    ["a nested folder", { storage_path: `companies/${COMPANY}/a/b.jpg` }],
    ["a focal point with four decimals", { focal_x: 0.1234 }],
    ["a focal point outside 0..1", { focal_y: 1.5 }],
    ["a zero width", { width: 0 }],
    ["a malformed hash", { sha256: "abc" }],
    ["an alt text over 300 characters", { alt: { en: "x".repeat(301) } }],
    ["a deleted_at field", { deleted_at: "2000-01-01" }],
  ])("refuse %s", (_label, changes) => {
    expect(
      photoCreate.safeParse({ company_id: COMPANY, storage_path: path, ...changes }).success,
    ).toBe(false);
  });
  it("update only the alt text and the focal point", () => {
    expect(photoUpdate.parse({ alt: { ar: "مكتب الاستقبال" }, focal_y: 0.4 })).toEqual({
      alt: { ar: "مكتب الاستقبال" },
      focal_y: 0.4,
    });
    expect(photoUpdate.safeParse({ storage_path: path }).success).toBe(false);
    expect(photoUpdate.safeParse({ width: 10 }).success).toBe(false);
    expect(photoUpdate.safeParse({}).success).toBe(false);
  });
});
