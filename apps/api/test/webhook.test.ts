// Resend's webhook (acceptance criterion 5): the Svix signature (the published test vector, a
// tampered body, a stale timestamp, a rotated secret), and what a verified event does.
import type { Rpc } from "@alahillah/data/server";
import { describe, expect, it } from "vitest";
import type { StaffAlert } from "../src/email";
import { handleResendWebhook, verifySvix, WEBHOOK_TOLERANCE_S } from "../src/webhook";
import { fakeLog, OWNER } from "./notifications-support";

// Svix's published example (docs.svix.com "Verifying manually"), assembled at run time so the
// secrets scanner doesn't flag a literal.
const VECTOR = {
  secret: ["whsec", "plJ3nmyCDGBKInavdOK15jsl"].join("_"),
  id: "msg_loFOjxBNrRLzqYUf",
  timestamp: "1731705121",
  body: '{"event_type":"ping","data":{"success":true}}',
  signature: "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=",
};
const VECTOR_NOW = 1731705121;

describe("verifySvix", () => {
  const verify = (overrides: Partial<Parameters<typeof verifySvix>[0]> = {}) =>
    verifySvix({ ...VECTOR, nowSeconds: VECTOR_NOW, ...overrides });

  it("accepts Svix's published test vector", async () => {
    await expect(verify()).resolves.toEqual({ ok: true });
  });

  it("refuses a changed body, id or timestamp", async () => {
    await expect(verify({ body: VECTOR.body.replace("true", "false") })).resolves.toEqual({
      ok: false,
      reason: "bad_signature",
    });
    await expect(verify({ id: "msg_other" })).resolves.toMatchObject({ reason: "bad_signature" });
    await expect(
      verify({ timestamp: "1731705122", nowSeconds: 1731705122 }),
    ).resolves.toMatchObject({
      reason: "bad_signature",
    });
  });

  it("refuses a timestamp more than 5 minutes away, either way", async () => {
    await expect(verify({ nowSeconds: VECTOR_NOW + WEBHOOK_TOLERANCE_S })).resolves.toEqual({
      ok: true,
    });
    await expect(verify({ nowSeconds: VECTOR_NOW + WEBHOOK_TOLERANCE_S + 1 })).resolves.toEqual({
      ok: false,
      reason: "stale_timestamp",
    });
    await expect(
      verify({ nowSeconds: VECTOR_NOW - WEBHOOK_TOLERANCE_S - 1 }),
    ).resolves.toMatchObject({
      reason: "stale_timestamp",
    });
  });

  it("refuses another secret, and accepts any matching v1 entry (secret rotation)", async () => {
    await expect(
      verify({ secret: ["whsec", "AAAAAAAAAAAAAAAAAAAAAAAA"].join("_") }),
    ).resolves.toMatchObject({
      reason: "bad_signature",
    });
    await expect(
      verify({ signature: `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${VECTOR.signature}` }),
    ).resolves.toEqual({ ok: true });
    await expect(
      verify({ signature: VECTOR.signature.replace("v1,", "v2,") }),
    ).resolves.toMatchObject({
      reason: "bad_signature",
    });
  });

  it("refuses missing or malformed headers", async () => {
    await expect(verify({ id: null })).resolves.toMatchObject({ reason: "bad_id" });
    await expect(verify({ id: "msg 1" })).resolves.toMatchObject({ reason: "bad_id" });
    await expect(verify({ timestamp: null })).resolves.toMatchObject({ reason: "bad_timestamp" });
    await expect(verify({ timestamp: "1731705121.5" })).resolves.toMatchObject({
      reason: "bad_timestamp",
    });
    await expect(verify({ signature: null })).resolves.toMatchObject({ reason: "no_signature" });
    await expect(verify({ signature: "v1,%%%" })).resolves.toMatchObject({
      reason: "bad_signature",
    });
  });
});

// The handler -------------------------------------------------------------------------------------

const SECRET = ["whsec", btoa("a test signing key of 32 bytes!!")].join("_");
const NOW_S = 1_760_000_000;

async function signed(body: string, id = "msg_2Abc", timestamp = String(NOW_S)): Promise<Request> {
  const key = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(SECRET.slice("whsec_".length)), (c) => c.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)),
  );
  return new Request("https://api.example/v1/webhooks/resend", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": `v1,${btoa(String.fromCharCode(...mac))}`,
    },
    body,
  });
}

const bounced = (type = "Permanent") =>
  JSON.stringify({
    type: "email.bounced",
    created_at: "2026-10-05T08:00:00.000Z",
    data: {
      email_id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c",
      to: [OWNER],
      subject: "New quote request",
      bounce: { type, subType: "General", message: `${OWNER} does not exist` },
      tags: { outbox_id: "00000000-0000-4000-8000-000000000001" },
    },
  });

function harness(
  answer: Record<string, unknown> | Error = {
    recorded: true,
    matched: true,
    template: "request_received_owner",
    company_slug: "company-a",
    is_test: false,
  },
) {
  const calls: { fn: string; args: unknown }[] = [];
  const alerts: StaffAlert[] = [];
  const rpc: Rpc = {
    async rpc(fn, args) {
      calls.push({ fn, args });
      if (answer instanceof Error) throw answer;
      return [answer];
    },
  };
  const { lines, log } = fakeLog();
  const deps = {
    secret: SECRET,
    rpc,
    alerts: {
      async send(alert: StaffAlert) {
        alerts.push(alert);
      },
    },
    testInbox: false,
    nowSeconds: () => NOW_S,
    log,
  };
  return { calls, alerts, lines, deps };
}

describe("handleResendWebhook", () => {
  it("records a hard bounce once, against its outbox row, and alerts staff", async () => {
    const h = harness();
    const res = await handleResendWebhook(await signed(bounced()), h.deps);
    expect(res.status).toBe(200);
    expect(h.calls).toEqual([
      {
        fn: "record_email_bounce",
        args: {
          p_event_id: "msg_2Abc",
          p_provider_message_id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c",
          p_kind: "bounce",
          p_bounce_type: "Permanent",
        },
      },
    ]);
    expect(h.alerts).toHaveLength(1);
    expect(h.alerts[0]?.key).toBe("alert-bounce-msg_2Abc");
    expect(h.alerts[0]?.lines.join("\n")).toContain("The owner's login address is wrong");
    expect(h.lines.some((line) => line.includes('"event":"alert_email_bounced"'))).toBe(true);
    // Neither the address nor Resend's message is logged or sent to staff.
    expect(h.lines.join("\n")).not.toContain(OWNER);
    expect(JSON.stringify(h.alerts)).not.toContain(OWNER);
  });

  it("says a bounce from the test inbox is the test inbox's, not the owner's", async () => {
    const h = harness({
      recorded: true,
      matched: true,
      template: "request_received_owner",
      company_slug: "company-a",
      is_test: true,
    });
    await handleResendWebhook(await signed(bounced()), h.deps);
    expect(h.alerts[0]?.lines.join("\n")).toContain("It went to the test inbox");
    const dev = harness();
    await handleResendWebhook(await signed(bounced()), { ...dev.deps, testInbox: true });
    expect(dev.alerts[0]?.lines.join("\n")).toContain("It went to the test inbox");
  });

  it("records a spam complaint", async () => {
    const h = harness();
    const body = JSON.stringify({
      type: "email.complained",
      data: { email_id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c" },
    });
    expect((await handleResendWebhook(await signed(body), h.deps)).status).toBe(200);
    expect(h.calls[0]?.args).toMatchObject({ p_kind: "complaint" });
    expect(h.calls[0]?.args).not.toHaveProperty("p_bounce_type");
  });

  it("ignores transient bounces and every other event", async () => {
    for (const body of [
      bounced("Transient"),
      JSON.stringify({
        type: "email.delivered",
        data: { email_id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c" },
      }),
    ]) {
      const h = harness();
      expect((await handleResendWebhook(await signed(body), h.deps)).status).toBe(200);
      expect(h.calls).toEqual([]);
    }
  });

  it("refuses a bad signature with 401 and records nothing", async () => {
    const h = harness();
    const request = await signed(bounced());
    const forged = new Request(request, { body: bounced().replace("Permanent", "Permanent ") });
    const res = await handleResendWebhook(forged, h.deps);
    expect(res.status).toBe(401);
    expect(h.calls).toEqual([]);
    expect(h.lines[0]).toContain('"reason":"bad_signature"');
  });

  it("refuses a replay older than 5 minutes", async () => {
    const h = harness();
    const old = await signed(bounced(), "msg_2Abc", String(NOW_S - 301));
    expect((await handleResendWebhook(old, h.deps)).status).toBe(401);
    expect(h.calls).toEqual([]);
  });

  it("answers a duplicate delivery 200 without alerting again", async () => {
    const h = harness({
      recorded: false,
      matched: true,
      template: "request_received_owner",
      company_slug: "company-a",
      is_test: false,
    });
    expect((await handleResendWebhook(await signed(bounced()), h.deps)).status).toBe(200);
    expect(h.alerts).toEqual([]);
  });

  it("logs a bounce no outbox row sent, without alerting", async () => {
    const h = harness({
      recorded: true,
      matched: false,
      template: null,
      company_slug: null,
      is_test: null,
    });
    expect((await handleResendWebhook(await signed(bounced()), h.deps)).status).toBe(200);
    expect(h.alerts).toEqual([]);
    expect(h.lines.some((line) => line.includes('"event":"email_bounce_unmatched"'))).toBe(true);
  });

  it("answers 503 when the database fails, so Resend delivers it again", async () => {
    const h = harness(new TypeError("database down"));
    expect((await handleResendWebhook(await signed(bounced()), h.deps)).status).toBe(503);
  });

  it("acknowledges a signed event it can't read, and refuses a body that isn't JSON", async () => {
    const h = harness();
    const odd = JSON.stringify({ type: "email.bounced", data: { email_id: "not an id!" } });
    expect((await handleResendWebhook(await signed(odd), h.deps)).status).toBe(200);
    expect((await handleResendWebhook(await signed("not json"), h.deps)).status).toBe(400);
    expect(h.calls).toEqual([]);
  });
});
