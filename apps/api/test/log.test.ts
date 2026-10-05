// Logs carry no personal data and no credentials (P1-05 acceptance criterion 5). The logger
// redacts what a careless caller might pass; the forms test checks what the pipeline logs.
import { describe, expect, it } from "vitest";
import { createLogger, errorName, logLine, redact } from "../src/log";
import { enquiry, post, testApp } from "./support";

const DASHES = "-".repeat(5); // PEM armour assembled at run time (the secrets scanner)

describe("redact", () => {
  it.each([
    ["an email address", "visitor layla.haddad+test@example.co.ae wrote", "visitor [email] wrote"],
    ["a UAE mobile number", "call +971 50 123 4567 now", "call [number] now"],
    ["a number with dashes", "phone 050-123-4567", "phone [number]"],
    ["a number in brackets", "tel (04) 123 4567", "tel [number]"],
    ["an IPv4 address", "from 203.0.113.70", "from [number]"],
    ["a Supabase secret key", "key sb_secret_abcDEF123-_x leaked", "key [key] leaked"],
    ["a Supabase publishable key", "sb_publishable_abc123", "[key]"],
    ["a GitHub token", "token ghs_abcdefghijklmnop1234", "token [token]"],
    ["a JWT", "Bearer eyJhbGciOiJFUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl", "Bearer [jwt]"],
    [
      "a Turnstile secret",
      `secret ${["0x", "4AAAAAAAA", "b".repeat(20)].join("")}`,
      "secret [secret]",
    ],
  ])("removes %s", (_label, input, expected) => {
    expect(redact(input)).toBe(expected);
  });

  it("removes a PEM private key", () => {
    const pem = `${DASHES}BEGIN PRIVATE KEY${DASHES}\nMIIEv\n${DASHES}END PRIVATE KEY${DASHES}`;
    expect(redact(`key: ${pem} end`)).toBe("key: [pem] end");
  });

  it("keeps ids, slugs, codes and short numbers", () => {
    const text = "site 00000000-0000-4000-e000-00000000000a company-a HTTP 503 PGRST002 run 42";
    expect(redact(text)).toBe(text);
  });

  it("cuts long values", () => {
    expect(redact("a".repeat(500))).toHaveLength(201);
  });
});

describe("logLine", () => {
  it("is one JSON line with the level and event first", () => {
    expect(
      logLine("form_submitted", { site: "company-a", type: "quote", test: false, ms: 12 }),
    ).toBe(
      '{"level":"info","event":"form_submitted","site":"company-a","type":"quote","test":false,"ms":12}',
    );
  });

  it("redacts every string field and drops keys that could spoof the line", () => {
    const line = logLine(
      "form_refused",
      {
        reason: "invalid phone +971501234567",
        level: "info",
        event: "spoofed",
        "bad key": "x",
        detail: "from layla@example.com",
      },
      "warn",
    );
    expect(JSON.parse(line)).toEqual({
      level: "warn",
      event: "form_refused",
      reason: "invalid phone [number]",
      detail: "from [email]",
    });
  });

  it("errorName gives the class only, never the message", () => {
    expect(errorName(new TypeError("could not reach layla@example.com"))).toBe("TypeError");
    expect(errorName("a string")).toBe("unknown");
  });

  it("createLogger writes to its sink", () => {
    const lines: string[] = [];
    createLogger((line) => lines.push(line))("x", { n: 1 }, "error");
    expect(lines).toEqual(['{"level":"error","event":"x","n":1}']);
  });
});

describe("what the forms pipeline logs", () => {
  it("never contains the visitor's details or the token, whatever happens", async () => {
    const body = enquiry({
      customer_name: "Layla Haddad",
      email: "layla.haddad@example.com",
      phone: "+971 50 765 4321",
      message: "Private message about my car",
      turnstile_token: "pass:www.company-a.example:enquiry",
    });
    const all: string[] = [];
    for (const variant of [
      body,
      { ...body, website: "spam" },
      { ...body, elapsed_ms: 10 },
      { ...body, phone: "not a phone" },
      { ...body, turnstile_token: "forged-token-value" },
    ]) {
      const { app, lines } = testApp();
      await post(app, "/v1/forms/enquiry", variant);
      await post(app, "/v1/forms/enquiry", variant, { Origin: "https://evil.example" });
      all.push(...lines);
    }
    const logged = all.join("\n");
    expect(all.length).toBeGreaterThan(5);
    for (const secret of [
      "Layla",
      "Haddad",
      "layla.haddad@example.com",
      "765 4321",
      "Private message",
      "not a phone",
      "forged-token-value",
      "pass:www.company-a.example",
      "203.0.113.7",
    ]) {
      expect(logged).not.toContain(secret);
    }
  });
});
