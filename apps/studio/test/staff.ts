// Test users on the LOCAL stack (scripts/local-supabase.mjs refuses anything else). The secret
// key stays in the test process: it creates users and staff rows, nothing else.
import { randomBytes, randomUUID } from "node:crypto";
import { localStack } from "../../../scripts/local-supabase.mjs";
import { freshWindow, totp } from "../../../scripts/totp.mjs";

type Json = Record<string, unknown>;

export async function admin(
  pathname: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
) {
  const { url, secretKey } = localStack();
  const response = await fetch(`${url}${pathname}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${pathname}: ${response.status} ${text}`);
  return (text ? JSON.parse(text) : null) as Json | Json[] | null;
}

export type TestUser = { id: string; email: string; password: string };

export async function createUser(label: string, staff: boolean): Promise<TestUser> {
  const email = `e2e-${label}-${randomUUID()}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const user = (await admin("/auth/v1/admin/users", {
    method: "POST",
    body: { email, password, email_confirm: true },
  })) as Json;
  const id = String(user["id"]);
  if (staff) {
    await admin("/rest/v1/staff_profiles", {
      method: "POST",
      body: { user_id: id, role: "developer" },
    });
  }
  return { id, email, password };
}

/** Password sign-in through the Auth API: an aal1 session. */
export async function passwordToken(user: TestUser): Promise<string> {
  const { url, publishableKey } = localStack();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  const body = (await response.json()) as Json;
  if (!response.ok) throw new Error(`sign in: ${JSON.stringify(body)}`);
  return String(body["access_token"]);
}

/** Enrols TOTP and verifies it: an aal2 session, as the studio's sign-in does. */
export async function aal2Token(user: TestUser): Promise<string> {
  const { url, publishableKey } = localStack();
  const call = async (pathname: string, token: string, body: unknown) => {
    const response = await fetch(`${url}/auth/v1${pathname}`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const json = (await response.json()) as Json;
    if (!response.ok) throw new Error(`${pathname}: ${JSON.stringify(json)}`);
    return json;
  };
  const first = await passwordToken(user);
  const factor = await call("/factors", first, {
    factor_type: "totp",
    friendly_name: `e2e-${randomUUID()}`,
  });
  const secret = String((factor["totp"] as Json)["secret"]);
  await freshWindow();
  const challenge = await call(`/factors/${String(factor["id"])}/challenge`, first, {});
  const verified = await call(`/factors/${String(factor["id"])}/verify`, first, {
    challenge_id: challenge["id"],
    code: totp(secret),
  });
  return String(verified["access_token"]);
}
