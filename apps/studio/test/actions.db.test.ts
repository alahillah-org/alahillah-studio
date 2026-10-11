// Every studio server action refuses a password-only (aal1) session and a non-staff user, before it
// touches a file or a row (security review P1-07 L8). A new action that forgets requireStaff fails
// here. Designs go to a scratch root, never the repository.
import { cpSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { localStack } from "../../../scripts/local-supabase.mjs";
import * as actions from "../app/(studio)/(app)/actions.ts";
import { aal2Token, admin, createUser, passwordToken } from "./staff.ts";

const root = mkdtempSync(path.join(tmpdir(), "studio-actions-"));
cpSync(path.join(import.meta.dirname, "fixtures", "templates"), path.join(root, "templates"), {
  recursive: true,
});

const slug = `refused-${Date.now().toString(36)}`;
const form = {
  template: "starter",
  slug,
  nameEn: "Refused",
  nameAr: "مرفوض",
  websiteType: "services" as const,
  defaultLocale: "en" as const,
  phone: "",
  whatsapp: "",
  email: "",
};
const templateForm = {
  site: slug,
  template: `${slug}-t`,
  category: "cleaning",
  titleEn: "T",
  titleAr: "ت",
  descriptionEn: "D",
  descriptionAr: "و",
};

/** Every exported action, called with a token. Keep in step with actions.ts (checked below). */
const CALLS: Record<string, (token: string) => Promise<{ ok: boolean; error?: string }>> = {
  libraryAction: (token) => actions.libraryAction(token),
  createSiteAction: (token) => actions.createSiteAction(token, form),
  previewTemplateAction: (token) => actions.previewTemplateAction(token, templateForm),
  saveTemplateAction: (token) => actions.saveTemplateAction(token, templateForm),
  loadSettingsAction: (token) => actions.loadSettingsAction(token, "any"),
  saveSettingsAction: (token) => actions.saveSettingsAction(token, "any", {}),
};

const tokens: Record<string, string> = {};

beforeAll(async () => {
  const { url, publishableKey } = localStack();
  process.env["NEXT_PUBLIC_SUPABASE_URL"] = url;
  process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] = publishableKey;
  process.env["STUDIO_REPO_ROOT"] = root;
  tokens["password only"] = await passwordToken(await createUser("aal1", true));
  tokens["not staff"] = await aal2Token(await createUser("owner", false));
});

describe("server actions", () => {
  it("are all covered by this test", () => {
    const exported = Object.entries(actions)
      .filter(([, value]) => typeof value === "function")
      .map(([name]) => name)
      .sort();
    expect(exported).toEqual(Object.keys(CALLS).sort());
  });

  it.each(
    Object.keys(CALLS).flatMap((name) => [
      [name, "password only"],
      [name, "not staff"],
    ]),
  )("%s refuses a %s session", async (name, kind) => {
    const result = await CALLS[name]?.(tokens[kind] ?? "");
    expect(result?.ok).toBe(false);
    expect(result?.error).toBe(
      kind === "password only"
        ? "Two-factor sign-in is required."
        : "This account is not agency staff.",
    );
  });

  it("wrote nothing", async () => {
    expect(readdirSync(root).sort()).toEqual(["templates"]);
    expect(readdirSync(path.join(root, "templates"))).toEqual(["starter"]);
    expect(await admin(`/rest/v1/companies?slug=eq.${slug}&select=id`)).toEqual([]);
  });
});
