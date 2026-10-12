// Businesses, owners, sites and requests on the LOCAL stack for the portal e2e (P1-14). The secret
// key stays in this test process (owner.ts): it seeds rows and plays the release workflow's part
// (catalog_update_begin / _finish), the "mocked build" of acceptance criterion 1. The browser only
// ever signs in itself, with the emailed code.
import { randomBytes, randomUUID } from "node:crypto";
import { localStack } from "../../../scripts/local-supabase.mjs";
import { totp } from "../../../scripts/totp.mjs";
import { admin } from "./owner";

const COMMIT = "a".repeat(40);

export type Business = { companyId: string; siteId: string; slug: string };

/** A business with a published website (production mode, quotes on) and one service. */
export async function createBusiness(label: string): Promise<Business> {
  const slug = `e2e-${label}-${randomUUID().slice(0, 8)}`;
  const [company] = await admin("/rest/v1/companies", {
    method: "POST",
    body: { slug, name: { en: "Bright Clean", ar: "برايت كلين" }, default_locale: "en" },
  });
  const companyId = String(company?.["id"]);
  const [site] = await admin("/rest/v1/sites", {
    method: "POST",
    body: { company_id: companyId, slug },
  });
  // The service first, so the release below publishes the current catalog: nothing pending.
  await admin("/rest/v1/services", {
    method: "POST",
    body: { company_id: companyId, name: { en: "Carpet cleaning", ar: "تنظيف السجاد" }, sort: 1 },
  });
  const [current] = await admin(
    `/rest/v1/sites?id=eq.${String(site?.["id"])}&select=catalog_version`,
  );
  await admin("/rest/v1/rpc/record_release", {
    method: "POST",
    body: {
      p_slug: slug,
      p_release_id: `r1-${slug}`,
      p_kind: "production",
      p_commit_sha: COMMIT,
      p_catalog_version: Number(current?.["catalog_version"]),
      p_run_id: 1,
      p_actor: "alahillah",
      p_engine_version: "1.0.0",
      p_component_manifest: [],
      p_note: "e2e",
      p_site: { hostnames: [`${slug}.example.test`], modules: { quotes: { enabled: true } } },
    },
  });
  return { companyId, siteId: String(site?.["id"]), slug };
}

/** A confirmed owner of the given businesses (no password: they sign in with a code). */
export async function createOwner(...companyIds: string[]): Promise<{ id: string; email: string }> {
  const email = `e2e-owner-${randomUUID()}@example.test`;
  const [user] = await admin("/auth/v1/admin/users", {
    method: "POST",
    body: { email, email_confirm: true },
  });
  const id = String(user?.["id"]);
  for (const companyId of companyIds) {
    await admin("/rest/v1/memberships", {
      method: "POST",
      body: { user_id: id, company_id: companyId, role: "owner" },
    });
  }
  return { id, email };
}

/** An owner signed in with a password through the Auth API, for crafted API calls. */
export async function ownerToken(companyId: string): Promise<string> {
  const { url, publishableKey } = localStack();
  const email = `e2e-api-${randomUUID()}@example.test`;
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
  const body = (await response.json()) as Record<string, unknown>;
  if (!response.ok) throw new Error(`sign in: ${response.status}`);
  return String(body["access_token"]);
}

/** A quote request as the website's form sends it (through the api Worker in real life). */
export async function submitQuote(
  business: Business,
  visitor: { name: string; phone: string; locale: "en" | "ar"; message?: string },
): Promise<{ id: string; number: number }> {
  const [row] = await admin("/rest/v1/rpc/submit_request", {
    method: "POST",
    body: {
      p_site_id: business.siteId,
      p_type: "quote",
      p_locale: visitor.locale,
      p_customer_name: visitor.name,
      p_consent_text_version: "v1",
      p_phone: visitor.phone,
      p_message: visitor.message ?? null,
    },
  });
  return { id: String(row?.["request_id"]), number: Number(row?.["request_number"]) };
}

/** The release workflow picks the pending change up… */
export async function beginBuild(business: Business, runId: number): Promise<number> {
  const [begun] = await admin("/rest/v1/rpc/catalog_update_begin", {
    method: "POST",
    body: { p_slug: business.slug, p_commit_sha: COMMIT, p_run_id: runId },
  });
  return Number(begun?.["catalogVersion"]);
}

/** …and publishes the new catalog. */
export async function finishBuild(business: Business, runId: number, catalogVersion: number) {
  await admin("/rest/v1/rpc/catalog_update_finish", {
    method: "POST",
    body: {
      p_slug: business.slug,
      p_run_id: runId,
      p_release_id: `r${runId}-${business.slug}`.slice(0, 64),
      p_commit_sha: COMMIT,
      p_catalog_version: catalogVersion,
      p_actor: "alahillah",
    },
  });
}

/**
 * The newest sign-in code Mailpit caught for this address. The email shows only the code
 * (supabase/templates/magic_link.html); a link would fail this on purpose.
 */
export async function latestCode(email: string, after: number): Promise<string> {
  const { mailpitUrl } = localStack();
  if (!mailpitUrl) throw new Error("Mailpit is not running on the local stack");
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await fetch(
      `${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=1`,
    );
    const found = (await search.json()) as {
      messages?: { ID: string; Created: string }[];
    };
    const message = found.messages?.[0];
    if (message && Date.parse(message.Created) >= after - 1000) {
      const full = (await (await fetch(`${mailpitUrl}/api/v1/message/${message.ID}`)).json()) as {
        Text?: string;
        HTML?: string;
      };
      const text = `${full.Text ?? ""} ${full.HTML ?? ""}`;
      if (/\/auth\/v1\/verify/.test(text)) throw new Error("The sign-in email contains a link");
      const code = /\b(\d{6,10})\b/.exec(text)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No sign-in code reached ${email}`);
}

/**
 * An agency staff account with a verified authenticator, as the studio leaves it (P1-07): the
 * password and the TOTP secret, for the portal's staff sign-in. Enrolled through the Auth API with
 * the staff member's own aal1 session, like the database security tests do.
 */
export async function createStaff(): Promise<{ email: string; password: string; secret: string }> {
  const { url, publishableKey } = localStack();
  const email = `e2e-staff-${randomUUID()}@example.test`;
  const password = randomBytes(18).toString("base64url");
  const [user] = await admin("/auth/v1/admin/users", {
    method: "POST",
    body: { email, password, email_confirm: true },
  });
  await admin("/rest/v1/staff_profiles", {
    method: "POST",
    body: { user_id: user?.["id"], role: "developer" },
  });
  const auth = async (path: string, token: string | null, body: unknown) => {
    const response = await fetch(`${url}/auth/v1${path}`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  };
  const session = await auth("/token?grant_type=password", null, { email, password });
  const token = String(session["access_token"]);
  const factor = await auth("/factors", token, { factor_type: "totp", friendly_name: "e2e" });
  const id = String(factor["id"]);
  const secret = String((factor["totp"] as Record<string, unknown>)["secret"]);
  const challenge = await auth(`/factors/${id}/challenge`, token, {});
  await auth(`/factors/${id}/verify`, token, {
    challenge_id: challenge["id"],
    code: totp(secret),
  });
  return { email, password, secret };
}
