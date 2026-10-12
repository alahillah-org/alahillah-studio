// From an outbox row to an email (acceptance criteria 2 and 3): who receives it (test and demo
// rows, and everything outside production, only ever reach the test inbox), Reply-To, the portal
// link, the idempotency key, and how Resend's answers become outbox outcomes.
import { describe, expect, it } from "vitest";
import {
  createEmailSender,
  createStaffAlerts,
  nextUtcDay,
  outcomeOf,
  recipientFor,
  renderItem,
  replyToFor,
} from "../src/email";
import {
  BUSINESS,
  EMAIL_CONFIG,
  fakeResend,
  item,
  NOW,
  OWNER,
  STAFF,
  TEST_INBOX,
  VISITOR,
} from "./notifications-support";

describe("recipientFor (demo and test mode)", () => {
  it("sends a real row to its own recipient in production", () => {
    expect(recipientFor(item("a"), EMAIL_CONFIG)).toBe(OWNER);
  });

  it("rewrites a test row to the test inbox, whatever address it holds", () => {
    expect(recipientFor(item("a", { isTest: true, recipient: null }), EMAIL_CONFIG)).toBe(
      TEST_INBOX,
    );
    // A test row can never hold an address (a database constraint); even if one did, it is ignored.
    expect(recipientFor(item("a", { isTest: true, recipient: OWNER }), EMAIL_CONFIG)).toBe(
      TEST_INBOX,
    );
  });

  it("sends every row to the test inbox outside production", () => {
    expect(recipientFor(item("a"), { ...EMAIL_CONFIG, forceTestInbox: true })).toBe(TEST_INBOX);
  });
});

describe("createEmailSender", () => {
  it("sends a test visitor confirmation only to the test inbox, never the visitor", async () => {
    const resend = fakeResend();
    const sender = createEmailSender(EMAIL_CONFIG, resend.fetch, () => NOW);
    const row = item("00000000-0000-4000-8000-000000000009", {
      template: "request_received_visitor",
      isTest: true,
      recipient: null,
    });
    await expect(sender.send(row)).resolves.toMatchObject({ kind: "sent" });
    expect(resend.calls).toHaveLength(1);
    expect(resend.calls[0]?.body.to).toEqual([TEST_INBOX]);
    expect(JSON.stringify(resend.calls[0]?.body.to)).not.toContain(VISITOR);
    expect(String(resend.calls[0]?.body.subject).startsWith("[تجريبي]")).toBe(true);
  });

  it("uses the row id as the idempotency key on every attempt", async () => {
    const resend = fakeResend({
      "00000000-0000-4000-8000-000000000001": () =>
        Response.json({ name: "application_error" }, { status: 500 }),
    });
    const sender = createEmailSender(EMAIL_CONFIG, resend.fetch, () => NOW);
    const first = item("00000000-0000-4000-8000-000000000001");
    const retry = { ...first, attempts: 1 };
    await sender.send(first);
    await sender.send(retry);
    expect(resend.calls.map((call) => call.headers["idempotency-key"])).toEqual([
      first.id,
      first.id,
    ]);
    // The same row renders the same body, which Resend requires for the same key.
    expect(resend.calls[0]?.body).toEqual(resend.calls[1]?.body);
  });

  it("sets Reply-To to the visitor on the owner's email, and to the business on the visitor's", async () => {
    const owner = item("a");
    const visitor = item("b", { template: "request_received_visitor", recipient: VISITOR });
    expect(replyToFor(owner, EMAIL_CONFIG)).toBe(VISITOR);
    expect(replyToFor(visitor, EMAIL_CONFIG)).toBe(BUSINESS);
    expect(
      replyToFor({ ...owner, request: { ...owner.request, email: null } }, EMAIL_CONFIG),
    ).toBeNull();

    const resend = fakeResend();
    const sender = createEmailSender(EMAIL_CONFIG, resend.fetch, () => NOW);
    await sender.send(visitor);
    expect(resend.calls[0]?.body).toMatchObject({
      from: EMAIL_CONFIG.from,
      to: [VISITOR],
      reply_to: BUSINESS,
      tags: [
        { name: "outbox_id", value: "b" },
        { name: "template", value: "request_received_visitor" },
      ],
    });
  });

  it("sets no Reply-To on what goes to the test inbox, so a reply can't reach a real visitor", () => {
    expect(replyToFor(item("a", { isTest: true, recipient: null }), EMAIL_CONFIG)).toBeNull();
    expect(replyToFor(item("a"), { ...EMAIL_CONFIG, forceTestInbox: true })).toBeNull();
  });

  it("never hands Resend an address with a display name, quotes or a query", async () => {
    const resend = fakeResend();
    const sender = createEmailSender(EMAIL_CONFIG, resend.fetch, () => NOW);
    for (const odd of ["evil<a@x.example>", "a@x.example?body=hi", '"a b"@x.example']) {
      await expect(
        sender.send(item("a", { template: "request_received_visitor", recipient: odd })),
      ).resolves.toEqual({ kind: "permanent", error: "invalid_recipient" });
      const owner = item("b", { request: { ...item("b").request, email: odd } });
      expect(replyToFor(owner, EMAIL_CONFIG)).toBeNull();
    }
    expect(resend.calls).toEqual([]);
  });

  it("links the owner to the request in My Business, and the visitor to nothing", () => {
    const owner = renderItem(item("a", { locale: "en" }), EMAIL_CONFIG);
    expect(owner.text).toContain(
      "https://portal.alahillah.example/requests/00000000-0000-4000-f000-000000000001",
    );
    expect(owner.subject).toBe("New quote request QT-0007 for Company A");
    const visitor = renderItem(item("a", { template: "request_received_visitor" }), EMAIL_CONFIG);
    expect(visitor.html).not.toContain("portal.alahillah.example");
    const noPortal = renderItem(item("a"), { ...EMAIL_CONFIG, portalUrl: null });
    expect(noPortal.html).not.toContain("/requests/");
  });

  it("refuses a real row without an address instead of guessing one", async () => {
    const resend = fakeResend();
    const sender = createEmailSender(EMAIL_CONFIG, resend.fetch, () => NOW);
    await expect(sender.send(item("a", { recipient: null }))).resolves.toEqual({
      kind: "permanent",
      error: "no_recipient",
    });
    expect(resend.calls).toEqual([]);
  });
});

describe("the reply hint follows Reply-To (live test email, 2026-10-12)", () => {
  it("tells the owner they can reply only when a reply reaches the visitor", () => {
    expect(renderItem(item("a", { locale: "en" }), EMAIL_CONFIG).text).toContain(
      "Reply to this email to write to the visitor directly.",
    );
    const test = renderItem(
      item("a", { locale: "en", isTest: true, recipient: null }),
      EMAIL_CONFIG,
    );
    expect(test.text).not.toContain("Reply to this email");
    const dev = renderItem(item("a", { locale: "en" }), { ...EMAIL_CONFIG, forceTestInbox: true });
    expect(dev.text).not.toContain("Reply to this email");
  });

  it("tells the visitor they can reply only when the business has an address", () => {
    const visitor = item("a", {
      locale: "en",
      template: "request_received_visitor",
      recipient: VISITOR,
    });
    expect(renderItem(visitor, EMAIL_CONFIG).text).toContain(
      "To add anything, reply to this email.",
    );
    expect(renderItem({ ...visitor, businessEmail: null }, EMAIL_CONFIG).text).not.toContain(
      "reply to this email",
    );
  });
});

describe("outcomeOf", () => {
  it("waits for the next UTC day after the daily quota, without counting the attempt", () => {
    expect(nextUtcDay(Date.UTC(2026, 9, 5, 23, 59))).toEqual(new Date(Date.UTC(2026, 9, 6, 0, 5)));
    expect(outcomeOf({ kind: "quota", error: "q", scope: "daily" }, NOW)).toEqual({
      kind: "blocked",
      error: "q",
      retryAt: new Date(Date.UTC(2026, 9, 6, 0, 5)),
    });
  });

  it("blocks on our own key or domain, and passes Retry-After through", () => {
    expect(outcomeOf({ kind: "config", error: "c" }, NOW)).toEqual({
      kind: "blocked",
      error: "c",
      retryAt: new Date(NOW + 300_000),
    });
    expect(outcomeOf({ kind: "retry", error: "r", retryAfterMs: 2000 }, NOW)).toEqual({
      kind: "retry",
      error: "r",
      notBefore: new Date(NOW + 2000),
    });
  });
});

describe("staff alerts", () => {
  it("emails the alert inbox once per dead row, in English, without the visitor's details", async () => {
    const resend = fakeResend();
    const alerts = createStaffAlerts(EMAIL_CONFIG, resend.fetch);
    await alerts.notificationDead(
      item("00000000-0000-4000-8000-000000000003"),
      "resend_422_validation_error",
    );
    expect(resend.calls).toHaveLength(1);
    const call = resend.calls[0];
    expect(call?.body.to).toEqual([STAFF]);
    expect(call?.headers["idempotency-key"]).toBe(
      "alert-dead-00000000-0000-4000-8000-000000000003",
    );
    expect(String(call?.body.subject)).toBe(
      "[Al Ahillah alert] Notification not delivered: request_received_owner for QT-0007",
    );
    const body = JSON.stringify(call?.body);
    for (const personal of [OWNER, VISITOR, "Layla", "+971"]) expect(body).not.toContain(personal);
    expect(body).toContain("resend_422_validation_error");
  });

  it("throws when the alert itself can't be sent (the caller logs it)", async () => {
    const resend = fakeResend({
      "alert-dead-a": () => Response.json({ name: "validation_error" }, { status: 403 }),
    });
    const alerts = createStaffAlerts(EMAIL_CONFIG, resend.fetch);
    await expect(alerts.notificationDead(item("a"), "x")).rejects.toThrow("staff alert not sent");
  });
});
