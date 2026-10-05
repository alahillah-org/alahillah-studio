import { describe, expect, it } from "vitest";
import {
  catalogUpdatesDisabled,
  readConfig,
  readFormsConfig,
  turnstileSecret,
} from "../src/config";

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

describe("readFormsConfig", () => {
  const limiter = { limit: async () => ({ success: true }) };
  const dev = {
    API_ENV: "development",
    SUPABASE_URL: "https://mrsjqgslrndoyxflrnkq.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_dummyvalue",
    DEMO_HOST_SUFFIX: "a-hillah.com",
    TURNSTILE_TEST_MODE: "false",
    FORMS_IP_LIMIT: limiter,
    FORMS_SITE_LIMIT: limiter,
  };

  it("reads the dev deployment", () => {
    expect(readFormsConfig(dev)).toMatchObject({
      ok: true,
      config: { apiEnv: "development", demoHostSuffix: "a-hillah.com", turnstileTestMode: false },
    });
  });

  it("reads production without demo hosts", () => {
    expect(readFormsConfig({ ...dev, API_ENV: "production", DEMO_HOST_SUFFIX: "" })).toMatchObject({
      ok: true,
      config: { apiEnv: "production", demoHostSuffix: null },
    });
  });

  it("reads a laptop against the local stack, in Turnstile test mode", () => {
    expect(
      readFormsConfig({
        ...dev,
        API_ENV: "local",
        SUPABASE_URL: "http://127.0.0.1:54321",
        DEMO_HOST_SUFFIX: "localhost",
        TURNSTILE_TEST_MODE: "true",
      }),
    ).toMatchObject({ ok: true, config: { apiEnv: "local", turnstileTestMode: true } });
  });

  it.each([
    ["an unknown deployment", { API_ENV: "staging" }, ["API_ENV"]],
    ["demo hosts in production", { API_ENV: "production" }, ["DEMO_HOST_SUFFIX"]],
    ["a demo suffix that isn't a domain", { DEMO_HOST_SUFFIX: "localhost" }, ["DEMO_HOST_SUFFIX"]],
    ["test mode on a hosted deployment", { TURNSTILE_TEST_MODE: "true" }, ["TURNSTILE_TEST_MODE"]],
    [
      "test mode against a hosted project, even locally",
      { API_ENV: "local", TURNSTILE_TEST_MODE: "true" },
      ["SUPABASE_URL", "TURNSTILE_TEST_MODE"],
    ],
    ["local mode against a hosted project", { API_ENV: "local" }, ["SUPABASE_URL"]],
    [
      "a local stack URL outside local mode",
      { SUPABASE_URL: "http://127.0.0.1:54321" },
      ["SUPABASE_URL"],
    ],
    [
      "a publishable key",
      { SUPABASE_SECRET_KEY: "sb_publishable_dummyvalue" },
      ["SUPABASE_SECRET_KEY"],
    ],
  ])("refuses %s, naming it", (_label, change, problems) => {
    const result = readFormsConfig({ ...dev, ...change });
    expect(result).toEqual({ ok: false, problems });
  });

  it("refuses a missing rate limiter, naming it", () => {
    const { FORMS_SITE_LIMIT: _missing, ...withoutSiteLimit } = dev;
    expect(readFormsConfig(withoutSiteLimit)).toEqual({
      ok: false,
      problems: ["FORMS_SITE_LIMIT"],
    });
  });
});

describe("turnstileSecret", () => {
  const real = ["0x", "4AAAAAAAA", "z".repeat(22)].join("");
  const test = `1x${"0".repeat(31)}AA`;

  it("reads the group's secret by its upper-case name", () => {
    expect(turnstileSecret({ TURNSTILE_SECRET_PROD_01: real }, "prod_01", false)).toEqual({
      ok: true,
      secret: real,
    });
  });

  it("names a missing secret without its value", () => {
    expect(turnstileSecret({}, "preview", false)).toEqual({
      ok: false,
      problem: "TURNSTILE_SECRET_PREVIEW",
    });
  });

  it("refuses a test secret outside test mode, and a real one in test mode", () => {
    expect(turnstileSecret({ TURNSTILE_SECRET_PREVIEW: test }, "preview", false)).toMatchObject({
      ok: false,
    });
    expect(turnstileSecret({ TURNSTILE_SECRET_PREVIEW: real }, "preview", true)).toMatchObject({
      ok: false,
    });
    expect(turnstileSecret({ TURNSTILE_SECRET_PREVIEW: test }, "preview", true)).toMatchObject({
      ok: true,
    });
  });

  it("refuses a group name that could reach another variable", () => {
    expect(turnstileSecret({}, "prod_01;x", false)).toEqual({
      ok: false,
      problem: "turnstile_group",
    });
    expect(turnstileSecret({}, "", false)).toEqual({ ok: false, problem: "turnstile_group" });
  });
});

describe("catalogUpdatesDisabled", () => {
  it("is off on purpose only when both App ids are empty", () => {
    expect(
      catalogUpdatesDisabled({ GITHUB_APP_CLIENT_ID: "", GITHUB_APP_INSTALLATION_ID: "" }),
    ).toBe(true);
    expect(catalogUpdatesDisabled({})).toBe(true);
    expect(
      catalogUpdatesDisabled({
        GITHUB_APP_CLIENT_ID: "Iv23liTESTCLIENT",
        GITHUB_APP_INSTALLATION_ID: "",
      }),
    ).toBe(false);
  });
});
