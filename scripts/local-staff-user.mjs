#!/usr/bin/env node
// Creates (or resets) an agency staff user on the LOCAL stack for trying the studio:
//   node scripts/local-staff-user.mjs [email]
// Password: LOCAL_STAFF_PASSWORD below (local stack only). Any TOTP factor is removed, so the next
// studio sign-in enrols a new authenticator. Refuses any stack but 127.0.0.1.
import { localStack } from "./local-supabase.mjs";

export const LOCAL_STAFF_PASSWORD = "local-studio-staff-only-1";

export async function createLocalStaff(
  email = "studio-dev@example.test",
  password = LOCAL_STAFF_PASSWORD,
) {
  const { url, secretKey } = localStack();
  const call = async (pathname, init = {}) => {
    const response = await fetch(`${url}${pathname}`, {
      ...init,
      headers: {
        apikey: secretKey,
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    if (!response.ok) throw new Error(`${pathname}: ${response.status} ${JSON.stringify(body)}`);
    return body;
  };
  const list = await call(`/auth/v1/admin/users?per_page=1000`);
  let user = list.users.find((candidate) => candidate.email === email);
  if (user) {
    await call(`/auth/v1/admin/users/${user.id}`, {
      method: "PUT",
      body: JSON.stringify({ password }),
    });
    for (const factor of user.factors ?? []) {
      await call(`/auth/v1/admin/users/${user.id}/factors/${factor.id}`, { method: "DELETE" });
    }
  } else {
    user = await call("/auth/v1/admin/users", {
      method: "POST",
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
  }
  await call("/rest/v1/staff_profiles?on_conflict=user_id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates" },
    body: JSON.stringify({ user_id: user.id, role: "developer" }),
  });
  return { id: user.id, email, password };
}

if (import.meta.main) {
  const user = await createLocalStaff(process.argv[2]);
  console.log(
    `Local staff user ready: ${user.email} (password in scripts/local-staff-user.mjs). Sign in at the studio to enrol TOTP.`,
  );
}
