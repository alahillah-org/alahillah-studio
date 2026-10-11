// POST /v1/forms/:type through the real Hono app, with the database, Turnstile and the rate
// limiters faked (P1-05 acceptance criteria 1, 2 and 5). The integration test against the local
// Supabase stack is api.db.test.ts.
import { RpcError } from "@alahillah/data/server";
import { afterAll, describe, expect, it } from "vitest";
import { MIN_FILL_MS } from "../src/forms";
import {
  DEV_CONFIG,
  enquiry,
  fakeDatabase,
  fakeSiteverify,
  post,
  PREVIEW_SECRET,
  PROD_SECRET,
  SITE_A,
  SITE_B,
  SITE_C,
  TEST_SECRET,
  testApp,
} from "./support";

const ENQUIRY = "/v1/forms/enquiry";
const QUOTE = "/v1/forms/quote";
const ORIGIN_A = "https://www.company-a.example";

/** Every response in this file, for the "never `*`" check at the end. */
const seen: Response[] = [];
async function record(response: Promise<Response> | Response): Promise<Response> {
  const res = await response;
  seen.push(res);
  return res;
}

type ErrorJson = {
  error: { code: string; message: { en: string; ar: string }; fields?: string[] };
};

// The left-to-right isolate the Arabic thank-you puts around the reference.
const LRI = String.fromCodePoint(0x2066);
const PDI = String.fromCodePoint(0x2069);

async function errorOf(response: Response): Promise<ErrorJson["error"]> {
  return ((await response.json()) as ErrorJson).error;
}

function submitted(database: ReturnType<typeof fakeDatabase>) {
  return database.calls.filter((call) => call.fn === "submit_request");
}

describe("a valid submission (acceptance criterion 1)", () => {
  it("creates the request for the Origin's site and answers 201 with its reference in both languages", async () => {
    const { app, database, siteverify, ipKeys, siteKeys } = testApp();
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      number: 7,
      reference: "EQ-0007",
      message: {
        en: "Thank you. We have received your request. Your reference is EQ-0007.",
        ar: `شكرًا لك. لقد استلمنا طلبك، ورقمه المرجعي هو ${LRI}EQ-0007${PDI}.`,
      },
    });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN_A);
    expect(res.headers.get("Vary")).toContain("Origin");

    // The site and test mode come from the Origin; the fields are cleaned by the schema; the
    // pipeline's own fields never reach the database.
    expect(submitted(database)).toEqual([
      {
        fn: "submit_request",
        args: {
          p_site_id: SITE_A,
          p_type: "enquiry",
          p_locale: "ar",
          p_customer_name: "Layla Haddad",
          p_consent_text_version: "2026-10",
          p_phone: "+971 50 123 4567",
          p_email: "layla@example.com",
          p_message: "Do you open on Fridays?\nThanks",
          p_marketing_opt_in: false,
          p_is_test: false,
        },
      },
    ]);
    // Turnstile was asked with the site's widget secret and the visitor's IP.
    expect(siteverify.calls).toHaveLength(1);
    expect(siteverify.calls[0]).toMatchObject({
      secret: PROD_SECRET,
      response: "pass:www.company-a.example:enquiry",
      remoteip: "203.0.113.7",
    });
    expect(typeof siteverify.calls[0]?.idempotency_key).toBe("string");
    expect(ipKeys).toEqual(["ip:203.0.113.7"]);
    expect(siteKeys).toEqual([`site:${SITE_A}`]);
  });

  it("numbers the next submission with the next number", async () => {
    const { app } = testApp();
    const first = await record(post(app, ENQUIRY, enquiry()));
    const second = await record(post(app, ENQUIRY, enquiry()));
    await expect(first.json()).resolves.toMatchObject({ number: 7, reference: "EQ-0007" });
    await expect(second.json()).resolves.toMatchObject({ number: 8, reference: "EQ-0008" });
  });

  it("stores a demo host's submission as a test, with the preview widget's secret", async () => {
    const { app, database, siteverify } = testApp({ config: DEV_CONFIG });
    const res = await record(
      post(app, QUOTE, enquiry({ turnstile_token: "pass:company-b.demo.test:quote" }), {
        Origin: "https://company-b.demo.test",
      }),
    );
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ reference: "TEST-QT-0007" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://company-b.demo.test");
    expect(database.calls[0]).toEqual({ fn: "form_site", args: { p_slug: "company-b" } });
    expect(submitted(database)[0]?.args).toMatchObject({ p_site_id: SITE_B, p_is_test: true });
    expect(siteverify.calls[0]).toMatchObject({ secret: PREVIEW_SECRET });
  });

  it("stores submissions to a site still in demo mode as tests, even on its own hostname", async () => {
    const { app, database } = testApp();
    const res = await record(
      post(app, ENQUIRY, enquiry({ turnstile_token: "pass:www.company-c.example:enquiry" }), {
        Origin: "https://www.company-c.example",
      }),
    );
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ reference: "TEST-EQ-0007" });
    expect(submitted(database)[0]?.args).toMatchObject({ p_site_id: SITE_C, p_is_test: true });
  });

  it("stores every submission to the dev Worker as a test, even a production site's", async () => {
    const { app, database } = testApp({ config: DEV_CONFIG });
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toMatchObject({ reference: "TEST-EQ-0007" });
    expect(submitted(database)[0]?.args).toMatchObject({ p_site_id: SITE_A, p_is_test: true });
  });

  it("answers with the database's test flag, whatever the Worker thought", async () => {
    const database = fakeDatabase();
    const forced = {
      ...database,
      rpc: {
        rpc: async (...args: Parameters<typeof database.rpc.rpc>) => {
          const result = await database.rpc.rpc(...args);
          return args[0] === "submit_request"
            ? [{ ...(result as Record<string, unknown>[])[0], request_is_test: true }]
            : result;
        },
      },
    };
    const { app } = testApp({ database: forced });
    const res = await record(post(app, ENQUIRY, enquiry()));
    await expect(res.json()).resolves.toMatchObject({ reference: "TEST-EQ-0007" });
  });

  it("takes quotes when the site's quotes module is on", async () => {
    const { app, database } = testApp();
    const res = await record(
      post(app, QUOTE, enquiry({ turnstile_token: "pass:www.company-a.example:quote" })),
    );
    expect(res.status).toBe(201);
    expect(submitted(database)[0]?.args).toMatchObject({ p_type: "quote" });
  });

  it("passes a quote's chosen service to the database, which checks it is the site's own", async () => {
    const { app, database } = testApp();
    const service = "00000000-0000-4000-d000-0000000000a1";
    const res = await record(
      post(
        app,
        QUOTE,
        enquiry({ turnstile_token: "pass:www.company-a.example:quote", service_id: service }),
      ),
    );
    expect(res.status).toBe(201);
    expect(submitted(database)[0]?.args).toMatchObject({ p_type: "quote", p_service_id: service });
  });

  it("looks the site up once a minute, not on every submission", async () => {
    const { app, database } = testApp();
    await record(post(app, ENQUIRY, enquiry()));
    await record(post(app, ENQUIRY, enquiry()));
    expect(database.calls.filter((call) => call.fn === "form_site")).toHaveLength(1);
  });
});

describe("refused submissions (acceptance criterion 2)", () => {
  async function refused(
    response: Response | Promise<Response>,
    status: number,
    code: string,
    database: ReturnType<typeof fakeDatabase>,
  ) {
    const res = await record(response);
    expect(res.status).toBe(status);
    const error = await errorOf(res);
    expect(error.code).toBe(code);
    expect(error.message.en.length).toBeGreaterThan(0);
    expect(error.message.ar.length).toBeGreaterThan(0);
    expect(submitted(database)).toEqual([]);
    return { res, error };
  }

  describe("unknown origin", () => {
    const LONG_HOST = `${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`;
    it.each([
      ["an origin no site registered", "https://evil.example", "production"],
      ["a sibling of a registered hostname", "https://company-a.example", "production"],
      ["a registered hostname over http", "http://www.company-a.example", "production"],
      ["a registered hostname on another port", "https://www.company-a.example:8443", "production"],
      ["an origin with a path", "https://www.company-a.example/contact", "production"],
      ["the opaque origin of a sandboxed page", "null", "production"],
      ["a hostname longer than DNS allows", `https://${LONG_HOST}`, "production"],
      ["a demo host on the production Worker", "https://company-b.demo.test", "production"],
      ["a demo host two levels deep", "https://x.company-b.demo.test", "development"],
      ["a demo host whose slug doesn't exist", "https://nobody.demo.test", "development"],
    ])("refuses %s (%s Worker)", async (_label, origin, deployment) => {
      const { app, database } = testApp({ config: deployment === "development" ? DEV_CONFIG : {} });
      const { res } = await refused(
        post(app, ENQUIRY, enquiry(), { Origin: origin }),
        403,
        "origin_not_allowed",
        database,
      );
      expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    });

    it("never asks the database about a hostname longer than DNS allows", async () => {
      const { app, database } = testApp();
      await record(post(app, ENQUIRY, enquiry(), { Origin: `https://${LONG_HOST}` }));
      expect(database.calls).toEqual([]);
    });

    it("refuses a request without an Origin (not from a browser page)", async () => {
      const { app, database } = testApp();
      const res = await record(
        app.request(ENQUIRY, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(enquiry()),
        }),
      );
      expect(res.status).toBe(403);
      expect((await errorOf(res)).code).toBe("origin_not_allowed");
      expect(database.calls).toEqual([]);
    });

    it("never takes a site, company or test flag from the body", async () => {
      const { app, database } = testApp();
      for (const extra of [
        { site_id: SITE_B },
        { company_id: SITE_B },
        { is_test: true },
        { p_is_test: true },
      ]) {
        const res = await record(post(app, ENQUIRY, enquiry(extra)));
        expect(res.status).toBe(400);
        expect((await errorOf(res)).code).toBe("invalid_request");
      }
      expect(submitted(database)).toEqual([]);
    });
  });

  describe("Turnstile", () => {
    it("refuses a submission without a token", async () => {
      const { app, database, siteverify } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ turnstile_token: undefined })),
        403,
        "verification_failed",
        database,
      );
      expect(siteverify.calls).toEqual([]);
    });

    it.each([
      ["an empty token", ""],
      ["a token that isn't a string", 42],
      ["a token longer than 2048 characters", "x".repeat(2049)],
    ])("refuses %s without asking Cloudflare", async (_label, token) => {
      const { app, database, siteverify } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ turnstile_token: token })),
        403,
        "verification_failed",
        database,
      );
      expect(siteverify.calls).toEqual([]);
    });

    it.each([
      ["an invalid token", "forged"],
      ["a spent token", "spent"],
      ["a token earned on another customer's site", "pass:www.company-c.example:enquiry"],
      ["a token earned on another form", "pass:www.company-a.example:quote"],
    ])("refuses %s", async (_label, token) => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ turnstile_token: token })),
        403,
        "verification_failed",
        database,
      );
    });

    it("never accepts a test key's answer outside test mode", async () => {
      const { app, database, lines } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ turnstile_token: "testing:www.company-a.example:enquiry" })),
        503,
        "unavailable",
        database,
      );
      expect(lines.join("\n")).toContain("testing_key_outside_test_mode");
    });

    it("answers 503 and alerts when Cloudflare refuses our secret", async () => {
      const siteverify = fakeSiteverify(() =>
        Response.json({ success: false, "error-codes": ["invalid-input-secret"] }, { status: 400 }),
      );
      const { app, database, lines } = testApp({ siteverify });
      await refused(post(app, ENQUIRY, enquiry()), 503, "unavailable", database);
      expect(lines.some((line) => line.includes('"event":"turnstile_unavailable"'))).toBe(true);
    });

    it("retries Cloudflare's own internal error once, with the same idempotency key", async () => {
      let attempts = 0;
      const siteverify = fakeSiteverify(() =>
        ++attempts === 1
          ? Response.json({ success: false, "error-codes": ["internal-error"] })
          : Response.json({ success: true, hostname: "www.company-a.example", action: "enquiry" }),
      );
      const { app } = testApp({ siteverify });
      const res = await record(post(app, ENQUIRY, enquiry()));
      expect(res.status).toBe(201);
      expect(siteverify.calls).toHaveLength(2);
      expect(siteverify.calls[0]?.idempotency_key).toBe(siteverify.calls[1]?.idempotency_key);
    });

    it("answers 503 when Cloudflare's internal error persists", async () => {
      const siteverify = fakeSiteverify(() =>
        Response.json({ success: false, "error-codes": ["internal-error"] }),
      );
      const { app, database } = testApp({ siteverify });
      await refused(post(app, ENQUIRY, enquiry()), 503, "unavailable", database);
      expect(siteverify.calls).toHaveLength(2);
    });

    it("answers 503 when Cloudflare can't be reached", async () => {
      const siteverify = fakeSiteverify(() => {
        throw new TypeError("network down");
      });
      const { app, database } = testApp({ siteverify });
      await refused(post(app, ENQUIRY, enquiry()), 503, "unavailable", database);
    });

    it("answers 503 when the site has no Turnstile group or its secret is missing", async () => {
      const noSecret = testApp({ env: {} });
      await refused(post(noSecret.app, ENQUIRY, enquiry()), 503, "unavailable", noSecret.database);
      expect(noSecret.lines.join("\n")).toContain("TURNSTILE_SECRET_PROD_01");
      expect(noSecret.siteverify.calls).toEqual([]);
    });

    it("refuses a test secret outside test mode, and uses only a test secret in test mode", async () => {
      const outside = testApp({
        env: { TURNSTILE_SECRET_PROD_01: TEST_SECRET, TURNSTILE_SECRET_PREVIEW: TEST_SECRET },
      });
      await refused(post(outside.app, ENQUIRY, enquiry()), 503, "unavailable", outside.database);
      expect(outside.siteverify.calls).toEqual([]);

      const inside = testApp({
        config: { apiEnv: "local", turnstileTestMode: true },
        env: { TURNSTILE_SECRET_PROD_01: TEST_SECRET },
      });
      // The always-pass test secret reports example.com and no action, whatever the page.
      const res = await record(
        post(inside.app, ENQUIRY, enquiry({ turnstile_token: "testing:example.com:" })),
      );
      expect(res.status).toBe(201);
      expect(inside.siteverify.calls[0]).toMatchObject({ secret: TEST_SECRET });
    });
  });

  describe("honeypot and fill time", () => {
    it("refuses a filled honeypot", async () => {
      const { app, database, siteverify } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ website: "https://spam.example" })),
        400,
        "rejected",
        database,
      );
      expect(siteverify.calls).toEqual([]);
    });

    it("refuses a honeypot that isn't text", async () => {
      const { app, database } = testApp();
      await refused(post(app, ENQUIRY, enquiry({ website: ["x"] })), 400, "rejected", database);
    });

    it("accepts a blank or absent honeypot", async () => {
      const { app } = testApp();
      expect((await record(post(app, ENQUIRY, enquiry({ website: "  " })))).status).toBe(201);
      expect((await record(post(app, ENQUIRY, enquiry({ website: undefined })))).status).toBe(201);
    });

    it("refuses a form sent sooner than a person could fill it", async () => {
      const { app, database, siteverify } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ elapsed_ms: MIN_FILL_MS - 1 })),
        400,
        "rejected",
        database,
      );
      expect(siteverify.calls).toEqual([]);
      expect((await record(post(app, ENQUIRY, enquiry({ elapsed_ms: MIN_FILL_MS })))).status).toBe(
        201,
      );
    });

    it("accepts a fill time with fractions, as performance.now() measures it", async () => {
      const { app } = testApp();
      expect((await record(post(app, ENQUIRY, enquiry({ elapsed_ms: 12_345.6 })))).status).toBe(
        201,
      );
      // Rounded down: 2999.9 ms is still too fast.
      const fast = await record(post(app, ENQUIRY, enquiry({ elapsed_ms: MIN_FILL_MS - 0.1 })));
      expect(fast.status).toBe(400);
    });

    it.each([
      ["missing", undefined],
      ["not a number", "12000"],
      ["negative", -5000],
      ["longer than a month", 31 * 24 * 3_600_000],
      ["not a finite number", "Infinity"],
    ])("refuses a fill time that is %s", async (_label, elapsed) => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ elapsed_ms: elapsed })),
        400,
        "rejected",
        database,
      );
    });

    it("no longer accepts a time of day instead of a duration", async () => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ elapsed_ms: undefined, started_at: 1_790_000_000_000 })),
        400,
        "rejected",
        database,
      );
    });
  });

  describe("rate limits", () => {
    it("refuses an IP over its limit before touching the database", async () => {
      const { app, database, siteverify } = testApp({ ipAllowed: false });
      const { res } = await refused(post(app, ENQUIRY, enquiry()), 429, "rate_limited", database);
      expect(res.headers.get("Retry-After")).toBe("60");
      expect(database.calls).toEqual([]);
      expect(siteverify.calls).toEqual([]);
    });

    it("refuses a site over its limit, counting only verified visitors", async () => {
      const { app, database, siteverify, siteKeys } = testApp({ siteAllowed: false });
      const { res } = await refused(post(app, ENQUIRY, enquiry()), 429, "rate_limited", database);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN_A);
      expect(siteverify.calls).toHaveLength(1);
      expect(siteKeys).toEqual([`site:${SITE_A}`]);

      const unverified = testApp({ siteAllowed: false });
      await refused(
        post(unverified.app, ENQUIRY, enquiry({ turnstile_token: "forged" })),
        403,
        "verification_failed",
        unverified.database,
      );
      expect(unverified.siteKeys).toEqual([]);
    });

    it("keys IPv6 visitors by their /64 network", async () => {
      const { app, ipKeys } = testApp();
      await record(post(app, ENQUIRY, enquiry(), { "CF-Connecting-IP": "2001:db8:a:b:1:2:3:4" }));
      await record(post(app, ENQUIRY, enquiry(), { "CF-Connecting-IP": "2001:DB8:A:B::9" }));
      expect(ipKeys).toEqual(["ip6:2001:0db8:000a:000b", "ip6:2001:0db8:000a:000b"]);
    });

    it("keeps forms working when the limiter itself fails, and says so in the log", async () => {
      const base = testApp();
      const broken = testApp({
        services: () => {
          const built = base.services();
          if (!built.ok) return built;
          const failing = {
            limit: async (): Promise<{ success: boolean }> => {
              throw new Error("binding unavailable");
            },
          };
          return {
            ok: true,
            services: { ...built.services, limiters: { ...built.services.limiters, ip: failing } },
          };
        },
      });
      const res = await record(post(broken.app, ENQUIRY, enquiry()));
      expect(res.status).toBe(201);
      expect(broken.lines.some((line) => line.includes('"event":"rate_limit_error"'))).toBe(true);
    });
  });

  describe("invalid payload", () => {
    it("names the fields that failed, never their values, and keeps the visitor's token unspent", async () => {
      const { app, database, siteverify } = testApp();
      const { error } = await refused(
        post(
          app,
          ENQUIRY,
          enquiry({ customer_name: "", phone: "call me", email: "not-an-email", locale: "fr" }),
        ),
        400,
        "invalid_request",
        database,
      );
      expect(error.fields).toEqual(
        expect.arrayContaining(["customer_name", "phone", "email", "locale"]),
      );
      expect(JSON.stringify(error)).not.toContain("call me");
      expect(JSON.stringify(error)).not.toContain("not-an-email");
      // Validated before Turnstile: the single-use token was never sent to Cloudflare.
      expect(siteverify.calls).toEqual([]);
    });

    it("needs a phone number or an email address", async () => {
      const { app, database } = testApp();
      const { error } = await refused(
        post(app, ENQUIRY, enquiry({ phone: "", email: undefined })),
        400,
        "invalid_request",
        database,
      );
      expect(error.fields).toEqual(["phone"]);
    });

    it("refuses invisible and direction characters in a name", async () => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ customer_name: `Layla${String.fromCodePoint(0x202e)}admin` })),
        400,
        "invalid_request",
        database,
      );
    });

    it("takes the type from the path, never from the body", async () => {
      const { app, database } = testApp();
      const { error } = await refused(
        post(app, ENQUIRY, enquiry({ type: "quote" })),
        400,
        "invalid_request",
        database,
      );
      expect(error.fields).toEqual(["type"]);
    });

    it("refuses a body that isn't a JSON object", async () => {
      const { app, database } = testApp();
      await refused(post(app, ENQUIRY, "[1,2,3]"), 400, "invalid_request", database);
      await refused(post(app, ENQUIRY, "{not json"), 400, "invalid_request", database);
      await refused(post(app, ENQUIRY, "null"), 400, "invalid_request", database);
    });

    it("refuses a body that isn't JSON at all", async () => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, "name=Layla", { "Content-Type": "application/x-www-form-urlencoded" }),
        415,
        "unsupported_media_type",
        database,
      );
    });

    it("refuses a body over 16 KiB, declared or streamed", async () => {
      const { app, database } = testApp();
      await refused(
        post(app, ENQUIRY, enquiry({ message: "x".repeat(17_000) })),
        413,
        "too_large",
        database,
      );
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          for (let i = 0; i < 20; i++) controller.enqueue(new Uint8Array(1024).fill(32));
          controller.close();
        },
      });
      await refused(
        app.request(ENQUIRY, {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: ORIGIN_A },
          body: stream,
          duplex: "half",
        } as RequestInit),
        413,
        "too_large",
        database,
      );
    });

    it("turns the database's own refusal into a field error", async () => {
      const database = fakeDatabase({
        submitError: new RpcError("submit_request", 400, "22023", "submit_request: invalid phone"),
      });
      const { app } = testApp({ database });
      const res = await record(post(app, ENQUIRY, enquiry()));
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toMatchObject({ code: "invalid_request", fields: ["phone"] });
    });

    it("names the service when it isn't one the site shows (removed, hidden or another's)", async () => {
      const database = fakeDatabase({
        submitError: new RpcError(
          "submit_request",
          400,
          "22023",
          "submit_request: invalid service_id",
        ),
      });
      const { app } = testApp({ database });
      const res = await record(
        post(
          app,
          QUOTE,
          enquiry({
            turnstile_token: "pass:www.company-a.example:quote",
            service_id: "00000000-0000-4000-d000-0000000000b1",
          }),
        ),
      );
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toMatchObject({ code: "invalid_request", fields: ["service_id"] });
    });

    it("refuses a service on an enquiry before Turnstile, keeping the visitor's token", async () => {
      const { app, database } = testApp();
      const res = await record(
        post(app, ENQUIRY, enquiry({ service_id: "00000000-0000-4000-d000-0000000000a1" })),
      );
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toMatchObject({ code: "invalid_request", fields: ["service_id"] });
      expect(submitted(database)).toHaveLength(0);
    });
  });

  describe("forms that aren't on the site", () => {
    it("refuses a quote where the quotes module is off, readable by that site's page", async () => {
      const { app, database } = testApp();
      const { res } = await refused(
        post(app, QUOTE, enquiry({ turnstile_token: "pass:www.company-c.example:quote" }), {
          Origin: "https://www.company-c.example",
        }),
        403,
        "form_unavailable",
        database,
      );
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://www.company-c.example");
    });

    it("answers 404 for a form type that doesn't exist, and for other methods", async () => {
      const { app } = testApp();
      const order = await record(post(app, "/v1/forms/order", enquiry()));
      expect(order.status).toBe(404);
      expect((await errorOf(order)).code).toBe("not_found");
      const get = await record(app.request(ENQUIRY));
      expect(get.status).toBe(404);
    });
  });
});

describe("failures answer generically", () => {
  it("a database outage is a 503 without its message", async () => {
    const database = fakeDatabase({
      submitError: new RpcError("submit_request", 503, "PGRST002", "Could not query the database"),
    });
    const { app, lines } = testApp({ database });
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(503);
    const body = await res.text();
    expect(body).not.toContain("PGRST002");
    expect(body).not.toContain("query");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN_A);
    expect(lines.some((line) => line.includes('"reason":"database_503"'))).toBe(true);
  });

  it("an unreachable database during the site lookup is a 503", async () => {
    const database = fakeDatabase({ lookupError: new TypeError("fetch failed") });
    const { app } = testApp({ database });
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(503);
    expect((await errorOf(res)).code).toBe("unavailable");
  });

  it("missing configuration is a 503, logged by name only", async () => {
    const { app, lines } = testApp({
      services: () => ({ ok: false, problems: ["SUPABASE_SECRET_KEY", "FORMS_IP_LIMIT"] }),
    });
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(503);
    expect(lines).toContainEqual(
      '{"level":"error","event":"forms_not_configured","problems":"SUPABASE_SECRET_KEY,FORMS_IP_LIMIT"}',
    );
  });

  it("an unexpected error is a generic 500 with the security headers, logged by class name", async () => {
    const { app, lines } = testApp({
      services: () => {
        throw new Error("boom with layla@example.com");
      },
    });
    const res = await record(post(app, ENQUIRY, enquiry()));
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "internal_error" } });
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    expect(lines).toEqual(['{"level":"error","event":"unhandled_error","error":"Error"}']);
  });
});

describe("CORS preflight", () => {
  it("allows POST with a JSON body from a registered site's origin only", async () => {
    const { app } = testApp();
    const res = await record(
      app.request(ENQUIRY, {
        method: "OPTIONS",
        headers: {
          Origin: ORIGIN_A,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
      }),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN_A);
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("POST");
    expect(res.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");
    expect(res.headers.get("Access-Control-Max-Age")).toBe("600");
    expect(res.headers.get("Vary")).toContain("Origin");
  });

  it("lets a registered site's page post to a form that is off, so it can show the refusal", async () => {
    const { app } = testApp();
    const res = await record(
      app.request(QUOTE, {
        method: "OPTIONS",
        headers: {
          Origin: "https://www.company-c.example",
          "Access-Control-Request-Method": "POST",
        },
      }),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://www.company-c.example");
  });

  it("answers 503 without CORS when the site lookup fails", async () => {
    const database = fakeDatabase({ lookupError: new TypeError("fetch failed") });
    const { app, lines } = testApp({ database });
    const res = await record(
      app.request(ENQUIRY, { method: "OPTIONS", headers: { Origin: ORIGIN_A } }),
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(lines.some((line) => line.includes('"event":"form_site_lookup_failed"'))).toBe(true);
  });

  it("refuses an unknown origin with no CORS headers", async () => {
    const { app } = testApp();
    const res = await record(
      app.request(ENQUIRY, { method: "OPTIONS", headers: { Origin: "https://evil.example" } }),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(res.headers.get("Access-Control-Allow-Methods")).toBeNull();
  });
});

describe("headers", () => {
  it("every answer carries the API's security headers", async () => {
    const { app } = testApp();
    const health = await record(app.request("/health"));
    expect(health.status).toBe(200);
    await expect(health.json()).resolves.toEqual({ ok: true });
    for (const res of [health, await record(post(app, ENQUIRY, enquiry({ website: "x" })))]) {
      expect(res.headers.get("Content-Security-Policy")).toBe(
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("X-Frame-Options")).toBe("DENY");
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
    }
  });
});

describe("no wildcard CORS (acceptance criterion 5)", () => {
  afterAll(() => {
    // Every response produced in this file, successes and refusals alike.
    expect(seen.length).toBeGreaterThan(50);
    for (const res of seen) {
      expect(res.headers.get("Access-Control-Allow-Origin")).not.toBe("*");
      expect(res.headers.get("Access-Control-Allow-Credentials")).toBeNull();
    }
  });

  it("answers an unknown origin's preflight and POST without allowing it", async () => {
    const { app } = testApp();
    const preflight = await record(
      app.request(QUOTE, { method: "OPTIONS", headers: { Origin: "https://attacker.example" } }),
    );
    const res = await record(post(app, QUOTE, enquiry(), { Origin: "https://attacker.example" }));
    for (const response of [preflight, res]) {
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  });
});
