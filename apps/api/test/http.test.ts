// Messages in both languages, generic error bodies and the capped JSON reader.
import { describe, expect, it } from "vitest";
import { ApiError, errorBody, MESSAGES, readJson, receivedMessage } from "../src/http";

function request(body: BodyInit | null, headers: Record<string, string>) {
  return new Request("https://api.example/v1/forms/enquiry", { method: "POST", headers, body });
}

// Written as escapes so no raw character sits in the source.
const ARABIC_LETTER = new RegExp("[\\u0620-\\u064a]");
const ARABIC_INDIC_DIGIT = new RegExp("[\\u0660-\\u0669\\u06f0-\\u06f9]");
const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);

describe("messages", () => {
  it("every message exists in English and Arabic, and the Arabic is Arabic", () => {
    for (const [key, message] of Object.entries(MESSAGES)) {
      expect(message.en.trim().length, key).toBeGreaterThan(0);
      expect(message.ar.trim().length, key).toBeGreaterThan(0);
      expect(message.ar, key).toMatch(ARABIC_LETTER);
      expect(message.ar, key).not.toBe(message.en);
      // No English left in the Arabic text, Western digits only, the same placeholders.
      expect(message.ar.replace(/\{reference\}/g, ""), key).not.toMatch(/[A-Za-z]/);
      expect(message.ar, key).not.toMatch(ARABIC_INDIC_DIGIT);
      expect(message.en.includes("{reference}"), key).toBe(message.ar.includes("{reference}"));
    }
  });

  it("the thank-you quotes the reference, kept left to right inside the Arabic text", () => {
    expect(receivedMessage("QT-1234")).toEqual({
      en: "Thank you. We have received your request. Your reference is QT-1234.",
      ar: `شكرًا لك. لقد استلمنا طلبك، ورقمه المرجعي هو ${LRI}QT-1234${PDI}.`,
    });
    const { en, ar } = receivedMessage("TEST-EQ-0003");
    expect(en).not.toContain("{reference}");
    expect(ar).not.toContain("{reference}");
    expect(ar).toContain(`${LRI}TEST-EQ-0003${PDI}`);
  });

  it("an error body names the code and lists only field names", () => {
    expect(errorBody("invalid_request", ["phone"])).toEqual({
      error: { code: "invalid_request", message: MESSAGES.invalid_request, fields: ["phone"] },
    });
    expect(errorBody("rate_limited")).toEqual({
      error: { code: "rate_limited", message: MESSAGES.rate_limited },
    });
    expect(new ApiError("rate_limited").status).toBe(429);
  });
});

describe("readJson", () => {
  it("reads a JSON body, with or without a charset", async () => {
    await expect(
      readJson(request('{"a":1}', { "Content-Type": "application/json" }), 100),
    ).resolves.toEqual({ a: 1 });
    await expect(
      readJson(request('{"a":1}', { "Content-Type": "application/json; charset=utf-8" }), 100),
    ).resolves.toEqual({ a: 1 });
  });

  it.each([
    ["no content type", {}, "unsupported_media_type"],
    [
      "a form encoding",
      { "Content-Type": "application/x-www-form-urlencoded" },
      "unsupported_media_type",
    ],
    ["text", { "Content-Type": "text/plain" }, "unsupported_media_type"],
  ])("refuses %s", async (_label, headers, code) => {
    await expect(readJson(request('{"a":1}', headers), 100)).rejects.toMatchObject({ code });
  });

  it("refuses a declared length over the cap before reading anything", async () => {
    const req = request("{}", { "Content-Type": "application/json", "Content-Length": "101" });
    await expect(readJson(req, 100)).rejects.toMatchObject({
      code: "too_large",
      reason: "content_length",
    });
  });

  it("refuses a body that grows past the cap while streaming", async () => {
    const req = request(JSON.stringify({ a: "x".repeat(200) }), {
      "Content-Type": "application/json",
    });
    await expect(readJson(req, 100)).rejects.toMatchObject({ code: "too_large" });
  });

  it("refuses bytes that aren't UTF-8, an empty body and malformed JSON", async () => {
    const json = { "Content-Type": "application/json" };
    await expect(
      readJson(request(new Uint8Array([0x7b, 0xff, 0x7d]), json), 100),
    ).rejects.toMatchObject({
      code: "invalid_request",
    });
    await expect(readJson(request(null, json), 100)).rejects.toMatchObject({
      code: "invalid_request",
    });
    await expect(readJson(request("{", json), 100)).rejects.toMatchObject({
      code: "invalid_request",
    });
  });
});
