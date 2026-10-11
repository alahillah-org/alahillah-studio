// The notification routes of the real app (Hono, in Node, with fakes): the owner's email goes out
// right after a submission (acceptance criterion 1 without the network), and the webhook is
// closed until it has a secret.
import { describe, expect, it } from "vitest";
import type { NotificationServices, NotificationsResult } from "../src/notify";
import type { OutboxItem } from "../src/outbox";
import { EMAIL_CONFIG, fakeStore, item } from "./notifications-support";
import { enquiry, post, testApp } from "./support";

const ENQUIRY = "/v1/forms/enquiry";

function ready(items: OutboxItem[], webhookSecret: string | null = null) {
  const store = fakeStore(items);
  const sends: string[] = [];
  const services: NotificationServices = {
    config: { ...EMAIL_CONFIG, webhookSecret },
    rpc: {
      async rpc() {
        throw new Error("not used");
      },
    },
    store: store.store,
    sender: {
      async send(next) {
        sends.push(next.id);
        return { kind: "sent", providerId: `p-${next.id}` };
      },
    },
    alerts: { notificationDead: async () => {}, send: async () => {} },
  };
  const result: NotificationsResult = { status: "ready", services };
  return { ...store, sends, notifications: () => result };
}

/** An execution context that collects waitUntil promises, as workerd would keep them alive. */
function executionContext() {
  const waiting: Promise<unknown>[] = [];
  return {
    waiting,
    ctx: {
      waitUntil: (promise: Promise<unknown>) => waiting.push(promise),
      passThroughOnException: () => {},
      props: {},
    },
  };
}

describe("after a submission", () => {
  it("sends the queued emails in the background, a small batch, after answering the visitor", async () => {
    const email = ready([item("a")]);
    const { app } = testApp({ notifications: email.notifications });
    const { waiting, ctx } = executionContext();
    const res = await app.request(
      ENQUIRY,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.company-a.example",
          "CF-Connecting-IP": "203.0.113.7",
        },
        body: JSON.stringify(enquiry()),
      },
      {},
      ctx,
    );
    expect(res.status).toBe(201);
    expect(waiting).toHaveLength(1);
    await Promise.all(waiting);
    expect(email.claims).toEqual([{ limit: 5, maxAttempts: 6 }]);
    expect(email.sent).toEqual([{ id: "a", providerId: "p-a" }]);
  });

  it("sends nothing after a refused submission", async () => {
    const email = ready([item("a")]);
    const { app } = testApp({ notifications: email.notifications });
    const res = await post(app, ENQUIRY, enquiry({ website: "spam" }));
    expect(res.status).toBe(400);
    expect(email.claims).toEqual([]);
  });

  it("answers the visitor the same while email is off", async () => {
    const { app } = testApp({ notifications: () => ({ status: "disabled" }) });
    const res = await post(app, ENQUIRY, enquiry());
    expect(res.status).toBe(201);
  });
});

describe("POST /v1/webhooks/resend", () => {
  const WEBHOOK = "/v1/webhooks/resend";
  const send = (
    app: ReturnType<typeof testApp>["app"],
    body = "{}",
    headers: Record<string, string> = {},
  ) =>
    app.request(WEBHOOK, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body,
    });

  it("is closed (503) while email is off or has no webhook secret", async () => {
    const cases: (() => NotificationsResult)[] = [
      () => ({ status: "disabled" }),
      ready([]).notifications,
      () => ({ status: "invalid", problems: ["TEST_INBOX"] }),
    ];
    for (const notifications of cases) {
      const { app, lines } = testApp({ notifications });
      const res = await send(app);
      expect(res.status).toBe(503);
      expect(lines.some((line) => line.includes('"event":"webhook_not_configured"'))).toBe(true);
    }
  });

  it("refuses an unsigned event with 401 and the API's security headers", async () => {
    const secret = ["whsec", btoa("a test signing key of 32 bytes!!")].join("_");
    const { app } = testApp({ notifications: ready([], secret).notifications });
    const res = await send(app);
    expect(res.status).toBe(401);
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
  });

  it("refuses a body over 64 KiB with 413 before checking anything", async () => {
    const secret = ["whsec", btoa("a test signing key of 32 bytes!!")].join("_");
    const { app } = testApp({ notifications: ready([], secret).notifications });
    const res = await send(app, "x".repeat(64 * 1024 + 1));
    expect(res.status).toBe(413);
  });
});
