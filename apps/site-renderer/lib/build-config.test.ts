import { describe, expect, it } from "vitest";
import { BuildConfigError, parseApiUrl, readBuildConfig } from "./build-config.ts";

const BASE = { SITE_SNAPSHOT_PATH: "snapshot.json" };
const NOW = new Date("2026-12-31T21:00:00Z"); // already 1 January 2027 in Dubai

describe("readBuildConfig", () => {
  it("needs a snapshot; forms stay off without their settings", () => {
    expect(() => readBuildConfig({}, "/app", NOW)).toThrow(/SITE_SNAPSHOT_PATH is not set/);
    expect(readBuildConfig(BASE, "/app", NOW)).toEqual({
      snapshotPath: "/app/snapshot.json",
      photosDir: null,
      imageCacheDir: "/app/.cache/images",
      forms: undefined,
      releaseId: null,
      year: 2027,
    });
  });

  it("turns forms on with both the api address and the Turnstile site key, never one alone", () => {
    const forms = {
      ...BASE,
      PUBLIC_FORMS_API_URL: "https://api.alahillah.com/",
      PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAAB1cD2eF3gH4iJ5",
    };
    expect(readBuildConfig(forms, "/app", NOW).forms).toEqual({
      apiUrl: "https://api.alahillah.com",
      turnstileSiteKey: "0x4AAAAAAAB1cD2eF3gH4iJ5",
    });
    expect(() =>
      readBuildConfig({ ...BASE, PUBLIC_FORMS_API_URL: "https://api.alahillah.com" }, "/app", NOW),
    ).toThrow(/both/);
    expect(() =>
      readBuildConfig({ ...forms, PUBLIC_TURNSTILE_SITE_KEY: "<script>" }, "/app", NOW),
    ).toThrow(/not a Turnstile site key/);
    // A secret key (35 characters) pasted by mistake: refused, and never printed.
    const secret = "1x0000000000000000000000000000000AA";
    expect(() =>
      readBuildConfig({ ...forms, PUBLIC_TURNSTILE_SITE_KEY: secret }, "/app", NOW),
    ).toThrow("PUBLIC_TURNSTILE_SITE_KEY is not a Turnstile site key (35 characters, expected 24)");
  });

  it("takes the year from SOURCE_DATE_EPOCH so a rebuild gives the same bytes", () => {
    expect(readBuildConfig({ ...BASE, SOURCE_DATE_EPOCH: "1791244800" }, "/app", NOW).year).toBe(
      2026,
    );
    expect(() => readBuildConfig({ ...BASE, SOURCE_DATE_EPOCH: "soon" }, "/app", NOW)).toThrow(
      BuildConfigError,
    );
  });

  it("checks the release id like the router does", () => {
    expect(
      readBuildConfig({ ...BASE, SITE_RELEASE_ID: "r_2026-10-06" }, "/app", NOW).releaseId,
    ).toBe("r_2026-10-06");
    expect(() => readBuildConfig({ ...BASE, SITE_RELEASE_ID: "../x" }, "/app", NOW)).toThrow(
      /not a valid release id/,
    );
  });
});

describe("parseApiUrl", () => {
  it("accepts only an https origin, so forms can never post elsewhere", () => {
    expect(parseApiUrl("https://alahillah-api-dev.alahillah-dev.workers.dev")).toBe(
      "https://alahillah-api-dev.alahillah-dev.workers.dev",
    );
    for (const bad of [
      "http://api.alahillah.com",
      "https://api.alahillah.com/v1/forms/enquiry",
      "https://user:pass@api.alahillah.com",
      "https://api.alahillah.com:8443",
      "https://api.alahillah.com/?next=evil",
      "javascript:alert(1)",
      "api.alahillah.com",
    ]) {
      expect(() => parseApiUrl(bad), bad).toThrow(BuildConfigError);
    }
  });
});
