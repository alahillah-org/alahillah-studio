// requireStaff against the local stack (P1-07 acceptance criterion 1): server actions refuse a
// password-only (aal1) session and a non-staff user, and act as the staff member with aal2.
import { localStack } from "../../../scripts/local-supabase.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { NotStaffError, requireStaff } from "../lib/server/auth.ts";
import { aal2Token, createUser, passwordToken, type TestUser } from "./staff.ts";

let staff: TestUser;
let owner: TestUser;
let staffToken: string;

beforeAll(async () => {
  const { url, publishableKey } = localStack();
  process.env["NEXT_PUBLIC_SUPABASE_URL"] = url;
  process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] = publishableKey;
  staff = await createUser("staff", true);
  owner = await createUser("not-staff", false);
  staffToken = await aal2Token(staff);
});

describe("requireStaff", () => {
  it("accepts agency staff with a two-factor session and acts as them (RLS)", async () => {
    const result = await requireStaff(staffToken);
    expect(result.userId).toBe(staff.id);
    const companies = await result.client.from("companies").select("id").limit(1);
    expect(companies.error).toBeNull();
  });

  it("refuses staff signed in with a password only (aal1)", async () => {
    await expect(requireStaff(await passwordToken(staff))).rejects.toThrow(
      new NotStaffError("Two-factor sign-in is required."),
    );
  });

  it("refuses a user with two-factor who is not agency staff", async () => {
    await expect(requireStaff(await aal2Token(owner))).rejects.toThrow(
      new NotStaffError("This account is not agency staff."),
    );
  });

  it("refuses missing, malformed and forged tokens", async () => {
    await expect(requireStaff(undefined)).rejects.toBeInstanceOf(NotStaffError);
    await expect(requireStaff("not-a-token-but-long-enough")).rejects.toBeInstanceOf(NotStaffError);
    const forged = staffToken.replace(/\.[^.]+$/, ".invalidsignature");
    await expect(requireStaff(forged)).rejects.toBeInstanceOf(NotStaffError);
  });
});
