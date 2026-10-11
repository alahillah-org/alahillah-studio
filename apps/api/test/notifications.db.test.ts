// Email notifications end to end against the local Supabase stack (P1-13 acceptance criteria 2, 3
// and 5): the real app, submit_request, the outbox functions and the dispatcher, with Resend,
// Turnstile and the limiters faked (no third-party calls in tests). Needs `pnpm db:start`.
//
// It creates two throwaway companies (X published, Y a demo) with an owner each, and parks every
// other due outbox row for the duration, so the dispatcher sends only this file's rows.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServerRpc, type Rpc } from "@alahillah/data/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import type { EmailConfig } from "../src/config";
import { createEmailSender, type StaffAlert } from "../src/email";
import { dispatchNotifications, type NotificationsResult } from "../src/notify";
import { createOutboxStore } from "../src/outbox";
import { EMAIL_CONFIG, fakeResend, TEST_INBOX } from "./notifications-support";
import {
  enquiry,
  fakeLimiter,
  fakeLog,
  fakeSiteverify,
  PREVIEW_SECRET,
  PROD_SECRET,
} from "./support";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function localStack(): { API_URL: string; SECRET_KEY: string } {
  const output = execFileSync(
    "pnpm",
    ["exec", "supabase", "status", "-o", "json", "--agent", "no"],
    {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  const status = JSON.parse(output.slice(output.indexOf("{"))) as Record<
    string,
    string | undefined
  >;
  const { API_URL, SECRET_KEY } = status;
  if (!API_URL || !SECRET_KEY || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(API_URL)) {
    throw new Error("the local stack must be running (pnpm db:start)");
  }
  return { API_URL, SECRET_KEY };
}

/** SQL as postgres in the local database container. Every interpolated value comes from this file. */
function localSql(query: string): string {
  const config = readFileSync(`${root}supabase/config.toml`, "utf8");
  const projectId = /^project_id = "([^"]+)"/m.exec(config)?.[1];
  if (!projectId) throw new Error("project_id not found in supabase/config.toml");
  return execFileSync(
    "docker",
    [
      "exec",
      `supabase_db_${projectId}`,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
      "-c",
      query,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

const stack = localStack();
const rpc: Rpc = createServerRpc(stack.API_URL, stack.SECRET_KEY, (input, init) =>
  fetch(input, init),
);
const run = randomUUID().slice(0, 8);
const company = { x: randomUUID(), y: randomUUID() };
const site = { x: randomUUID(), y: randomUUID() };
const owner = { x: randomUUID(), y: randomUUID() };
const ownerEmail = { x: `owner-x-${run}@example.test`, y: `owner-y-${run}@example.test` };
const slug = { x: `mail-x-${run}`, y: `mail-y-${run}` };
const hostX = `www.mail-x-${run}.example.test`;
const ORIGIN_X = `https://${hostX}`;
const ORIGIN_Y = `https://${slug.y}.demo.test`;
const VISITOR = `visitor-${run}@example.test`;
const MODULES =
  '{"display": {"enabled": true}, "services": {"enabled": true}, "quotes": {"enabled": true}}';
const WEBHOOK_SECRET = ["whsec", btoa("a test signing key of 32 bytes!!")].join("_");
let parked: string[] = [];

/** The Worker with email on: a deployment, a fake Resend, and staff alerts collected. */
function worker(deployment: "production" | "development", resend: ReturnType<typeof fakeResend>) {
  const { lines, log } = fakeLog();
  const ip = fakeLimiter();
  const limit = fakeLimiter();
  const alerts: StaffAlert[] = [];
  const config: EmailConfig = {
    ...EMAIL_CONFIG,
    forceTestInbox: deployment !== "production",
    webhookSecret: WEBHOOK_SECRET,
  };
  const notifications: NotificationsResult = {
    status: "ready",
    services: {
      config,
      rpc,
      store: createOutboxStore(rpc, log),
      sender: createEmailSender(config, resend.fetch, () => Date.now()),
      alerts: {
        notificationDead: async () => {},
        send: async (alert) => {
          alerts.push(alert);
        },
      },
    },
  };
  const app = createApp({
    log,
    now: () => Date.now(),
    notifications: () => notifications,
    services: () => ({
      ok: true,
      services: {
        config: {
          apiEnv: deployment,
          supabaseUrl: stack.API_URL,
          supabaseSecretKey: stack.SECRET_KEY,
          demoHostSuffix: deployment === "development" ? "demo.test" : null,
          turnstileTestMode: false,
        },
        env: { TURNSTILE_SECRET_PROD_01: PROD_SECRET, TURNSTILE_SECRET_PREVIEW: PREVIEW_SECRET },
        rpc,
        limiters: { ip: ip.limiter, site: limit.limiter },
        fetch: fakeSiteverify().fetch,
        now: () => Date.now(),
      },
    }),
  });
  return { app, lines, alerts, store: notifications.services.store, notifications };
}

/** Posts a form inside an execution context, then waits for what it sent in the background. */
async function submit(
  target: ReturnType<typeof worker>,
  type: "enquiry" | "quote",
  origin: string,
  overrides: Record<string, unknown> = {},
): Promise<{ status: number; reference: string }> {
  const waiting: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (p: Promise<unknown>) => waiting.push(p),
    passThroughOnException: () => {},
    props: {},
  };
  const res = await target.app.request(
    `/v1/forms/${type}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "CF-Connecting-IP": "203.0.113.9",
      },
      body: JSON.stringify(
        enquiry({
          turnstile_token: `pass:${new URL(origin).hostname}:${type}`,
          email: VISITOR,
          ...overrides,
        }),
      ),
    },
    {},
    ctx,
  );
  await Promise.all(waiting);
  const body = (await res.json()) as { reference?: string };
  return { status: res.status, reference: body.reference ?? "" };
}

/** This file's outbox rows: template|status|attempts|recipient-or-null, oldest first. */
function outboxOf(companyId: string): string[] {
  const out = localSql(
    `select o.template || '|' || o.status || '|' || o.attempts || '|' || coalesce(o.recipient, 'null')
     from private.notification_outbox o where o.company_id = '${companyId}'
     order by o.created_at, o.template`,
  );
  return out === "" ? [] : out.split("\n");
}

beforeAll(() => {
  const user = (id: string, email: string) =>
    `('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${email}', now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')`;
  localSql(
    `insert into auth.users (instance_id, id, aud, role, email, email_confirmed_at, raw_app_meta_data,
       raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
       email_change_token_new, email_change)
     values ${user(owner.x, ownerEmail.x)}, ${user(owner.y, ownerEmail.y)};
     insert into public.companies (id, slug, name, default_locale) values
       ('${company.x}', '${slug.x}', '{"en": "Mail X", "ar": "بريد س"}', 'ar'),
       ('${company.y}', '${slug.y}', '{"en": "Mail Y", "ar": "بريد ص"}', 'en');
     insert into public.memberships (user_id, company_id, role) values
       ('${owner.x}', '${company.x}', 'owner'), ('${owner.y}', '${company.y}', 'owner');
     insert into public.sites (id, company_id, slug, live_commit_sha, mode, hostnames, modules,
       turnstile_group, notify_visitor, reply_to_email) values
       ('${site.x}', '${company.x}', '${slug.x}', repeat('c', 40), 'production', '["${hostX}"]', '${MODULES}',
        'prod_01', true, 'hello@mail-x.example.test'),
       ('${site.y}', '${company.y}', '${slug.y}', repeat('d', 40), 'demo', '[]', '${MODULES}', null,
        true, 'hello@mail-y.example.test');`,
  );
  // Other files' due rows wait until this file is done.
  const ids = localSql(
    `with parked as (
       update private.notification_outbox set next_attempt_at = now() + interval '1 day'
       where status in ('pending', 'failed') and next_attempt_at <= now()
         and company_id not in ('${company.x}', '${company.y}')
       returning id
     )
     select id from parked`,
  );
  parked = ids === "" ? [] : ids.split("\n");
});

afterAll(() => {
  const ids = `'${company.x}', '${company.y}'`;
  localSql(
    `delete from public.requests where company_id in (${ids});
     delete from public.sites where company_id in (${ids});
     delete from public.memberships where company_id in (${ids});
     delete from public.companies where id in (${ids});
     delete from auth.users where id in ('${owner.x}', '${owner.y}');`,
  );
  if (parked.length > 0) {
    localSql(
      `update private.notification_outbox set next_attempt_at = now()
       where id in (${parked.map((id) => `'${id}'`).join(", ")})`,
    );
  }
});

describe("a real request on a published site (production Worker)", () => {
  it("emails the owner in the company language and confirms to the visitor, right after the submission", async () => {
    const resend = fakeResend();
    const target = worker("production", resend);
    const { status, reference } = await submit(target, "enquiry", ORIGIN_X, { locale: "en" });
    expect(status).toBe(201);
    expect(reference).toBe("EQ-0001");

    // One email each (the batch's order is the database's).
    const sentTo = (address: string) =>
      resend.calls.filter((call) => JSON.stringify(call.body.to) === JSON.stringify([address]));
    expect(resend.calls).toHaveLength(2);
    const [toOwner] = sentTo(ownerEmail.x);
    const [toVisitor] = sentTo(VISITOR);
    // Company X writes Arabic; the visitor used the English page.
    expect(toOwner?.body.subject).toContain("استفسار جديد");
    expect(toOwner?.body.reply_to).toBe(VISITOR);
    expect(String(toOwner?.body.html)).toContain('<html lang="ar" dir="rtl">');
    expect(toVisitor?.body.subject).toBe("We received your request EQ-0001");
    expect(toVisitor?.body.reply_to).toBe("hello@mail-x.example.test");
    expect(outboxOf(company.x)).toEqual([
      `request_received_owner|sent|1|${ownerEmail.x}`,
      `request_received_visitor|sent|1|${VISITOR}`,
    ]);
  });
});

describe("test and demo submissions reach only the test inbox (acceptance criterion 2)", () => {
  it("a demo site's request: the owner and the visitor are never mailed", async () => {
    const resend = fakeResend();
    // A demo host posts to the dev Worker.
    const target = worker("development", resend);
    const { status, reference } = await submit(target, "quote", ORIGIN_Y);
    expect(status).toBe(201);
    expect(reference).toBe("TEST-QT-0001");
    expect(resend.calls.map((call) => call.body.to)).toEqual([[TEST_INBOX], [TEST_INBOX]]);
    const sentTo = JSON.stringify(resend.calls.map((call) => call.body.to));
    expect(sentTo).not.toContain(VISITOR);
    expect(sentTo).not.toContain(ownerEmail.y);
    expect(outboxOf(company.y)).toEqual([
      "request_received_owner|sent|1|null",
      "request_received_visitor|sent|1|null",
    ]);
  });

  it("the dev Worker sends a published site's request to the test inbox too", async () => {
    const resend = fakeResend();
    const target = worker("development", resend);
    // Another visitor: confirmations are capped at one per address and site a day.
    const { reference } = await submit(target, "enquiry", ORIGIN_X, { email: `dev-${VISITOR}` });
    expect(reference).toMatch(/^TEST-EQ-/);
    expect(resend.calls.map((call) => call.body.to)).toEqual([[TEST_INBOX], [TEST_INBOX]]);
  });
});

describe("confirmation caps (security review M1)", () => {
  it("confirms an address once a day per site, and still alerts the owner every time", async () => {
    const resend = fakeResend();
    const target = worker("production", resend);
    // VISITOR was confirmed by the first test today.
    const { status } = await submit(target, "enquiry", ORIGIN_X, { customer_name: "Again" });
    expect(status).toBe(201);
    expect(resend.calls.map((call) => call.body.to)).toEqual([[ownerEmail.x]]);
  });
});

describe("retries and idempotency against the database (acceptance criterion 3)", () => {
  it("retries a failed send with backoff and the same idempotency key, and delivers it once", async () => {
    // Resend fails until it is told to recover.
    let down = true;
    const resend = fakeResend();
    const flaky = {
      calls: resend.calls,
      fetch: async (url: string, init?: RequestInit) => {
        if (!down) return resend.fetch(url, init);
        const headers = Object.fromEntries(new Headers(init?.headers).entries());
        resend.calls.push({
          url,
          headers,
          body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        });
        return Response.json({ name: "application_error" }, { status: 500 });
      },
    };
    const target = worker("production", flaky);
    const { status } = await submit(target, "enquiry", ORIGIN_X, {
      locale: "ar",
      email: `retry-${VISITOR}`,
    });
    expect(status).toBe(201);

    const rows = localSql(
      `select id from private.notification_outbox
       where company_id = '${company.x}' and status <> 'sent' order by template`,
    ).split("\n");
    expect(rows).toHaveLength(2);
    const rowState = () =>
      localSql(
        `select status || '|' || attempts || '|' || coalesce(last_error, '-') || '|' ||
           (next_attempt_at between now() + interval '50 seconds' and now() + interval '70 seconds')
         from private.notification_outbox where id in ('${rows.join("', '")}') order by template`,
      ).split("\n");
    // First attempt failed: retried in a minute.
    expect(rowState()).toEqual([
      "failed|1|resend_500_application_error|true",
      "failed|1|resend_500_application_error|true",
    ]);

    // A minute later Resend is fine again; the cron's run sends both.
    down = false;
    localSql(
      `update private.notification_outbox set next_attempt_at = now() - interval '1 second'
       where id in ('${rows.join("', '")}')`,
    );
    if (target.notifications.status !== "ready") throw new Error("email is not ready");
    const summary = await dispatchNotifications(
      target.notifications.services,
      15,
      () => Date.now(),
      () => {},
    );
    expect(summary).toMatchObject({ claimed: 2, sent: 2, retrying: 0, dead: 0 });

    // Each row: the failed attempt and the retry, both keyed by the row id, and no third send.
    const keys = resend.calls.map((call) => call.headers["idempotency-key"]);
    for (const id of rows) expect(keys.filter((key) => key === id)).toHaveLength(2);
    // The retry sent the same bytes (Resend refuses a reused key with another body).
    for (const id of rows) {
      const [first, second] = resend.calls.filter((call) => call.headers["idempotency-key"] === id);
      expect(second?.body).toEqual(first?.body);
    }
    expect(
      localSql(
        `select status || '|' || attempts from private.notification_outbox where id in ('${rows.join("', '")}')`,
      ).split("\n"),
    ).toEqual(["sent|2", "sent|2"]);
  });
});

describe("the bounce webhook against the database (acceptance criterion 5)", () => {
  async function signed(body: string, id: string): Promise<Request> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const key = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(atob(WEBHOOK_SECRET.slice("whsec_".length)), (c) => c.charCodeAt(0)),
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

  it("records a hard bounce of the owner's email against the owner's address, once, and alerts staff", async () => {
    const providerId = localSql(
      `select provider_message_id from private.notification_outbox
       where company_id = '${company.x}' and template = 'request_received_owner' and status = 'sent'
       order by created_at limit 1`,
    );
    expect(providerId).toMatch(/^[0-9a-f-]{36}$/);
    const target = worker("production", fakeResend());
    const body = JSON.stringify({
      type: "email.bounced",
      data: {
        email_id: providerId,
        to: [ownerEmail.x],
        bounce: { type: "Permanent", subType: "General" },
      },
    });
    const eventId = `msg_${run}`;
    const first = await target.app.fetch(await signed(body, eventId));
    expect(first.status).toBe(200);
    const again = await target.app.fetch(await signed(body, eventId));
    expect(again.status).toBe(200);
    expect(
      localSql(
        `select kind || '|' || template || '|' || recipient from private.email_bounces where event_id = '${eventId}'`,
      ),
    ).toBe(`bounce|request_received_owner|${ownerEmail.x}`);
    expect(target.alerts.map((alert) => alert.key)).toEqual([`alert-bounce-${eventId}`]);
  });
});
