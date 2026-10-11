import { submitRequestBody } from "@alahillah/data";
import { describe, expect, it } from "vitest";
import {
  cleanPhone,
  isolateReference,
  networkFailure,
  readAnswer,
  requestBody,
  validate,
  type FormValues,
} from "./request.ts";

const SERVICE = "3f2a9c1b-0d4e-4f5a-8b6c-7d8e9f0a1b2c";

function values(overrides: Partial<FormValues> = {}): FormValues {
  return {
    name: "Aisha Khan",
    phone: "+971 50 123 4567",
    email: "",
    message: "",
    service: "",
    marketing: false,
    honeypot: "",
    ...overrides,
  };
}

describe("cleanPhone", () => {
  it("turns Arabic-Indic and Persian digits into 0-9", () => {
    expect(cleanPhone("٠٥٠ ١٢٣ ٤٥٦٧")).toBe("050 123 4567");
    expect(cleanPhone("۰۵۰۱۲۳۴۵۶۷")).toBe("0501234567");
  });

  it("drops what people paste but the server refuses: direction marks, parentheses, dots", () => {
    // WhatsApp copies numbers wrapped in LEFT-TO-RIGHT EMBEDDING ... POP DIRECTIONAL FORMATTING.
    expect(cleanPhone("\u202a+971 50 123 4567\u202c")).toBe("+971 50 123 4567");
    expect(cleanPhone("(04) 321 0987")).toBe("04 321 0987");
    expect(cleanPhone("050.123.4567")).toBe("050 123 4567");
    expect(cleanPhone("\u200f+971-4-321-0987\u200e")).toBe("+971-4-321-0987");
  });
});

describe("validate", () => {
  it("asks for a name, and for a phone number or an email address", () => {
    expect(validate(values({ name: "  ", phone: "" }), "contact").errors).toEqual({
      name: "formErrorName",
      phone: "formErrorContact",
    });
    expect(validate(values({ phone: "", email: "a@b.ae" }), "contact").errors).toEqual({});
  });

  it("refuses a malformed phone number, email or an over-long name or message", () => {
    expect(
      validate(
        values({
          name: "x".repeat(121),
          phone: "12",
          email: "not-an-email",
          message: "m".repeat(2001),
        }),
        "contact",
      ).errors,
    ).toEqual({
      name: "formErrorNameLength",
      phone: "formErrorPhone",
      email: "formErrorEmail",
      message: "formErrorMessageLength",
    });
  });

  it("counts characters as the database does (an Arabic name of 120 letters fits)", () => {
    expect(validate(values({ name: "ع".repeat(120) }), "contact").errors).toEqual({});
  });

  it("sends a chosen service only from a quote form, and only a real id", () => {
    expect(validate(values({ service: SERVICE }), "quote").values.service_id).toBe(SERVICE);
    expect(validate(values({ service: SERVICE }), "contact").values.service_id).toBeUndefined();
    expect(validate(values({ service: "" }), "quote").values.service_id).toBeUndefined();
    expect(validate(values({ service: "drop table" }), "quote").errors).toEqual({
      service: "formErrorService",
    });
  });

  it("cleans what it keeps: trimmed, no invisible characters, lower-case email, \\n line breaks", () => {
    const { values: clean } = validate(
      values({
        name: " \u200fAisha\u200b Khan ",
        email: " Aisha@Example.AE ",
        message: "Line 1\r\nLine 2\u202e ",
      }),
      "contact",
    );
    expect(clean).toEqual({
      customer_name: "Aisha Khan",
      phone: "+971 50 123 4567",
      email: "aisha@example.ae",
      message: "Line 1\nLine 2",
      service_id: undefined,
    });
  });

  // The page's copy of the rules must never let through what the server refuses, or refuse what
  // it accepts, for what people really type.
  it.each([
    ["Arabic digits", values({ phone: "٠٥٠ ١٢٣ ٤٥٦٧" })],
    ["pasted from WhatsApp", values({ phone: "\u202a+971 50 123 4567\u202c" })],
    ["a landline in brackets", values({ phone: "(04) 321 0987" })],
    ["email only", values({ phone: "", email: "Name@Example.com" })],
    ["a name with a direction mark", values({ name: "\u200fعائشة" })],
    ["a long Arabic message", values({ message: "رسالة\n".repeat(300) })],
  ])("what the page accepts, the server accepts: %s", (_case, input) => {
    const checked = validate(input, "contact");
    expect(checked.errors).toEqual({});
    const body = {
      type: "enquiry",
      locale: "ar",
      consent_text_version: "privacy-2026-10-11",
      marketing_opt_in: false,
      ...Object.fromEntries(Object.entries(checked.values).filter(([, v]) => v !== undefined)),
    };
    expect(submitRequestBody.safeParse(body).error).toBeUndefined();
  });

  it.each([
    ["a short number", values({ phone: "123" })],
    ["letters in the phone", values({ phone: "call me" })],
    ["a broken email", values({ phone: "", email: "name@" })],
  ])("what the page refuses, the server refuses too: %s", (_case, input) => {
    const checked = validate(input, "contact");
    expect(checked.errors).not.toEqual({});
    const raw = {
      type: "enquiry",
      locale: "en",
      customer_name: input.name,
      consent_text_version: "privacy-2026-10-11",
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.email ? { email: input.email } : {}),
    };
    expect(submitRequestBody.safeParse(raw).success).toBe(false);
  });
});

describe("requestBody", () => {
  it("sends exactly the contract's fields, the honeypot and a whole-millisecond duration", () => {
    const { values: clean } = validate(values({ service: SERVICE }), "quote");
    expect(
      requestBody({
        values: clean,
        locale: "ar",
        consentTextVersion: "privacy-2026-10-11",
        marketing: true,
        honeypot: "",
        token: "XXXX.DUMMY.TOKEN.XXXX",
        elapsedMs: 4321.9,
      }),
    ).toEqual({
      locale: "ar",
      customer_name: "Aisha Khan",
      phone: "+971 50 123 4567",
      service_id: SERVICE,
      consent_text_version: "privacy-2026-10-11",
      marketing_opt_in: true,
      turnstile_token: "XXXX.DUMMY.TOKEN.XXXX",
      website: "",
      elapsed_ms: 4321,
    });
  });
});

describe("readAnswer", () => {
  const message = { en: "Thank you. Your request number is QT-0042.", ar: "شكرًا لك." };

  it("reads a success with the reference and the text in the page's language only", () => {
    expect(readAnswer(201, { number: 42, reference: "QT-0042", message }, "ar")).toEqual({
      kind: "success",
      reference: "QT-0042",
      message: "شكرًا لك.",
    });
    // No Arabic text in the answer: the page uses its own, never the English one.
    expect(
      readAnswer(201, { reference: "TEST-EQ-0003", message: { en: "Thanks" } }, "ar"),
    ).toMatchObject({ kind: "success", reference: "TEST-EQ-0003", message: null });
  });

  it("treats a success without a well-formed reference as a server problem", () => {
    expect(readAnswer(201, { reference: "<b>42</b>" }, "en")).toMatchObject({
      kind: "error",
      code: "unavailable",
    });
  });

  it("keeps the Turnstile token only when the form can be fixed and sent again", () => {
    const answer = (code: string, status: number) =>
      readAnswer(status, { error: { code, message: { en: "x", ar: "س" } } }, "en");
    expect(answer("invalid_request", 400)).toMatchObject({ token: "keep" });
    expect(answer("rejected", 400)).toMatchObject({ token: "keep" });
    for (const [code, status] of [
      ["verification_failed", 403],
      ["origin_not_allowed", 403],
      ["form_unavailable", 403],
      ["rate_limited", 429],
      ["unavailable", 503],
    ] as const) {
      expect(answer(code, status)).toMatchObject({ kind: "error", code, token: "reset" });
    }
    expect(networkFailure()).toMatchObject({ code: "network", token: "reset" });
  });

  it("maps the server's field names to the form's own fields, ignoring the rest", () => {
    const answer = readAnswer(
      400,
      {
        error: {
          code: "invalid_request",
          message: { en: "Check the form", ar: "تحقق من النموذج" },
          fields: ["customer_name", "phone", "service_id", "consent_text_version", 7],
        },
      },
      "en",
    );
    expect(answer).toEqual({
      kind: "error",
      code: "invalid_request",
      message: "Check the form",
      fields: { name: "formErrorName", phone: "formErrorPhone", service: "formErrorService" },
      token: "keep",
    });
  });

  it("falls back to a status-based code for answers that aren't the api's JSON", () => {
    expect(readAnswer(429, null, "en")).toMatchObject({ code: "rate_limited", message: null });
    expect(readAnswer(502, "<html>", "en")).toMatchObject({ code: "unavailable" });
    expect(readAnswer(413, { error: { code: "payload_too_large" } }, "en")).toMatchObject({
      code: "unavailable",
    });
  });
});

describe("isolateReference", () => {
  it("wraps the reference in a left-to-right isolate for Arabic text", () => {
    expect(isolateReference("QT-0042")).toBe("\u2066QT-0042\u2069");
  });
});
