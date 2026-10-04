import { describe, expect, it } from "vitest";
import { readConfig } from "../src/config";

const dashes = "-".repeat(5); // assembled at run time; see test/github.test.ts

const valid = {
  SUPABASE_URL: "https://mrsjqgslrndoyxflrnkq.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_dummyvalue",
  GITHUB_REPOSITORY: "alahillah-org/alahillah-studio",
  GITHUB_WORKFLOW: "catalog-update.yml",
  GITHUB_REF: "basith/p0-05",
  GITHUB_APP_CLIENT_ID: "Iv23liTESTCLIENT",
  GITHUB_APP_INSTALLATION_ID: "98765432",
  GITHUB_APP_PRIVATE_KEY: `${dashes}BEGIN PRIVATE KEY${dashes}\nAAAA\n${dashes}END PRIVATE KEY${dashes}`,
};

describe("readConfig", () => {
  it("reads the dev deployment's vars and secrets", () => {
    const result = readConfig(valid);
    expect(result).toMatchObject({
      ok: true,
      config: {
        repository: { owner: "alahillah-org", name: "alahillah-studio" },
        workflow: "catalog-update.yml",
        ref: "basith/p0-05",
        appInstallationId: "98765432",
      },
    });
  });

  it("names every missing setting (the committed placeholders are empty)", () => {
    const result = readConfig({
      ...valid,
      GITHUB_APP_CLIENT_ID: "",
      GITHUB_APP_INSTALLATION_ID: "",
    });
    expect(result).toEqual({
      ok: false,
      problems: ["GITHUB_APP_CLIENT_ID", "GITHUB_APP_INSTALLATION_ID"],
    });
  });

  it.each([
    ["SUPABASE_URL", "https://evil.example.com"],
    ["SUPABASE_URL", "http://mrsjqgslrndoyxflrnkq.supabase.co"],
    ["SUPABASE_SECRET_KEY", "sb_publishable_dummyvalue"],
    ["SUPABASE_SECRET_KEY", "eyJhbGciOiJIUzI1NiJ9.e30.x"],
    ["GITHUB_REF", "-x"],
    ["GITHUB_REF", "a/../b"],
    ["GITHUB_WORKFLOW", "../publish.yml"],
    ["GITHUB_APP_PRIVATE_KEY", "not a key"],
  ])("refuses %s = %j and reports only the name", (name, value) => {
    const result = readConfig({ ...valid, [name]: value });
    expect(result).toEqual({ ok: false, problems: [name] });
    expect(JSON.stringify(result)).not.toContain(value);
  });
});
