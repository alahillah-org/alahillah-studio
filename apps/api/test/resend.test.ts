// The Resend client: what it sends, and how every answer is sorted (research note sections 1-3).
import { describe, expect, it } from "vitest";
import { RESEND_EMAILS_URL, sendEmail, type OutgoingEmail } from "../src/resend";
import { fakeResend, RESEND_KEY, TEST_INBOX } from "./notifications-support";

const EMAIL: OutgoingEmail = {
  from: "Al Ahillah <notifications@mail.alahillah.example>",
  to: TEST_INBOX,
  replyTo: "visitor@example.test",
  subject: "New enquiry EQ-0001",
  html: "<p>Hi</p>",
  text: "Hi\n",
  idempotencyKey: "00000000-0000-4000-8000-000000000001",
  tags: [{ name: "outbox_id", value: "00000000-0000-4000-8000-000000000001" }],
};

const errorAnswer =
  (status: number, name: string, headers: Record<string, string> = {}) =>
  () =>
    Response.json(
      { statusCode: status, name, message: `to ${TEST_INBOX} refused` },
      { status, headers },
    );

describe("sendEmail", () => {
  it("posts one email with the idempotency key, reply_to and both parts", async () => {
    const resend = fakeResend();
    await expect(sendEmail(resend.fetch, RESEND_KEY, EMAIL)).resolves.toEqual({
      kind: "sent",
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    expect(resend.calls).toHaveLength(1);
    const [call] = resend.calls;
    expect(call?.url).toBe(RESEND_EMAILS_URL);
    expect(call?.headers.authorization).toBe(`Bearer ${RESEND_KEY}`);
    expect(call?.headers["idempotency-key"]).toBe(EMAIL.idempotencyKey);
    expect(call?.body).toEqual({
      from: EMAIL.from,
      to: [TEST_INBOX],
      reply_to: "visitor@example.test",
      subject: EMAIL.subject,
      html: EMAIL.html,
      text: EMAIL.text,
      tags: EMAIL.tags,
    });
  });

  it("leaves reply_to out when there is none", async () => {
    const resend = fakeResend();
    await sendEmail(resend.fetch, RESEND_KEY, { ...EMAIL, replyTo: null });
    expect(resend.calls[0]?.body).not.toHaveProperty("reply_to");
  });

  it.each([
    [
      429,
      "rate_limit_exceeded",
      { "retry-after": "2" },
      { kind: "retry", error: "resend_429_rate_limit_exceeded", retryAfterMs: 2000 },
    ],
    [
      429,
      "daily_quota_exceeded",
      {},
      { kind: "quota", error: "resend_429_daily_quota_exceeded", scope: "daily" },
    ],
    [
      429,
      "monthly_quota_exceeded",
      {},
      { kind: "quota", error: "resend_429_monthly_quota_exceeded", scope: "monthly" },
    ],
    [
      409,
      "concurrent_idempotent_requests",
      {},
      { kind: "retry", error: "resend_409_concurrent_idempotent_requests", retryAfterMs: null },
    ],
    [
      409,
      "invalid_idempotent_request",
      {},
      { kind: "permanent", error: "resend_409_invalid_idempotent_request" },
    ],
    [401, "missing_api_key", {}, { kind: "config", error: "resend_401_missing_api_key" }],
    [403, "validation_error", {}, { kind: "config", error: "resend_403_validation_error" }],
    [422, "invalid_parameter", {}, { kind: "permanent", error: "resend_422_invalid_parameter" }],
    [400, "validation_error", {}, { kind: "permanent", error: "resend_400_validation_error" }],
    [
      500,
      "application_error",
      {},
      { kind: "retry", error: "resend_500_application_error", retryAfterMs: null },
    ],
    [
      503,
      "service_unavailable",
      {},
      { kind: "retry", error: "resend_503_service_unavailable", retryAfterMs: null },
    ],
  ] as const)("sorts %i %s", async (status, name, headers, expected) => {
    const resend = fakeResend({ [EMAIL.idempotencyKey]: errorAnswer(status, name, headers) });
    const result = await sendEmail(resend.fetch, RESEND_KEY, EMAIL);
    expect(result).toEqual(expected);
    // Resend's message can quote the address: it never reaches the error code.
    expect(JSON.stringify(result)).not.toContain(TEST_INBOX);
  });

  it("retries a network failure, and an accepted email without an id (same key, no duplicate)", async () => {
    const network = async () => {
      throw new TypeError(`fetch failed for ${RESEND_EMAILS_URL}`);
    };
    await expect(sendEmail(network, RESEND_KEY, EMAIL)).resolves.toEqual({
      kind: "retry",
      error: "resend_network",
      retryAfterMs: null,
    });
    const noId = fakeResend({ [EMAIL.idempotencyKey]: () => Response.json({}) });
    await expect(sendEmail(noId.fetch, RESEND_KEY, EMAIL)).resolves.toMatchObject({
      kind: "retry",
    });
  });

  it("refuses tags Resend would refuse (an address in a tag) without calling it", async () => {
    const resend = fakeResend();
    await expect(
      sendEmail(resend.fetch, RESEND_KEY, { ...EMAIL, tags: [{ name: "to", value: TEST_INBOX }] }),
    ).resolves.toEqual({ kind: "permanent", error: "invalid_tag" });
    expect(resend.calls).toEqual([]);
  });
});
