// Owners and companies on the LOCAL stack for the portal e2e (scripts/local-supabase.mjs refuses
// anything else). The secret key stays in this test process: it creates companies, users and
// memberships and reads rows back, nothing else. The browser only ever gets the owner's session.
import { randomBytes, randomUUID } from "node:crypto";
import { localStack } from "../../../scripts/local-supabase.mjs";

type Row = Record<string, unknown>;

export async function admin(
  pathname: string,
  init: { method?: string; body?: unknown } = {},
): Promise<Row[]> {
  const { url, secretKey } = localStack();
  const response = await fetch(`${url}${pathname}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: secretKey,
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${pathname}: ${response.status} ${text}`);
  const json: unknown = text ? JSON.parse(text) : [];
  return Array.isArray(json) ? (json as Row[]) : [json as Row];
}

export async function createCompany(label: string): Promise<string> {
  const slug = `e2e-${label}-${randomUUID().slice(0, 8)}`;
  const [row] = await admin("/rest/v1/companies", {
    method: "POST",
    body: { slug, name: { en: "Bright Clean", ar: "برايت كلين" }, default_locale: "en" },
  });
  return String(row?.["id"]);
}

export type OwnerSession = { access_token: string; refresh_token: string };

/** A new owner of `companyId`, signed in with a password through the Auth API. */
export async function ownerSession(companyId: string): Promise<OwnerSession> {
  const { url, publishableKey } = localStack();
  const email = `e2e-owner-${randomUUID()}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const [user] = await admin("/auth/v1/admin/users", {
    method: "POST",
    body: { email, password, email_confirm: true },
  });
  await admin("/rest/v1/memberships", {
    method: "POST",
    body: { user_id: user?.["id"], company_id: companyId, role: "owner" },
  });
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await response.json()) as Row;
  if (!response.ok) throw new Error(`sign in: ${JSON.stringify(body)}`);
  return {
    access_token: String(body["access_token"]),
    refresh_token: String(body["refresh_token"]),
  };
}

/** The company's services as stored (name, sort, removal), in order. */
export async function storedServices(companyId: string) {
  return (await admin(
    `/rest/v1/services?company_id=eq.${companyId}&select=name,sort,deleted_at&order=sort`,
  )) as { name: { en?: string; ar?: string }; sort: number; deleted_at: string | null }[];
}

export async function storedPhotos(companyId: string) {
  return (await admin(
    `/rest/v1/photos?company_id=eq.${companyId}&select=storage_path,width,height,alt,focal_x,focal_y`,
  )) as {
    storage_path: string;
    width: number;
    height: number;
    alt: { en?: string; ar?: string } | null;
    focal_x: number;
    focal_y: number;
  }[];
}

export async function storedCategories(companyId: string) {
  return (await admin(
    `/rest/v1/service_categories?company_id=eq.${companyId}&select=name,deleted_at&order=sort`,
  )) as { name: { en?: string; ar?: string }; deleted_at: string | null }[];
}
