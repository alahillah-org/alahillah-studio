// The root ESLint config keeps @alahillah/data/server (the Supabase secret-key client) out of
// everything except apps/api, scripts/ (CI) and packages/data itself: the portal, the studio, the
// site renderer and the shared packages they import (CLAUDE.md rule 5; P1-04 acceptance
// criterion 6). Lints sample files through the real config, at paths inside and outside the ban.
import { ESLint } from "eslint";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const eslint = new ESLint({ cwd: root });

// The first lint loads the whole root config (typescript-eslint, plugins): several seconds when
// turbo runs every workspace's tests at once.
beforeAll(async () => {
  await eslint.lintText("export {};\n", { filePath: `${root}apps/portal/src/warm-up.ts` });
}, 60_000);

async function ruleIds(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath: `${root}${filePath}` });
  return (result?.messages ?? []).map((message) => message.ruleId);
}

describe("@alahillah/data/server is refused outside apps/api, CI and packages/data", () => {
  it.each([
    [
      "apps/portal/src/supabase.ts",
      'import { createServerClient } from "@alahillah/data/server";\nexport { createServerClient };\n',
      "no-restricted-imports",
    ],
    [
      "apps/studio/app/page.tsx",
      'export { createServerClient } from "@alahillah/data/server";\n',
      "no-restricted-imports",
    ],
    [
      "apps/studio/lib/data.ts",
      'import type { DataClient } from "@alahillah/data/server";\nexport type X = DataClient;\n',
      "no-restricted-imports",
    ],
    [
      "apps/portal/src/deep.ts",
      'import { createServerClient } from "../../../packages/data/src/server.ts";\nexport { createServerClient };\n',
      "no-restricted-imports",
    ],
    [
      "apps/site-renderer/scripts/build.ts",
      'export const load = () => import("@alahillah/data/server");\n',
      "no-restricted-syntax",
    ],
    [
      "apps/studio/lib/legacy.js",
      'export const server = require("@alahillah/data/server");\n',
      "no-restricted-syntax",
    ],
    // Shared packages the apps import (P1-04 review): their server-side builds get the real module.
    [
      "packages/sections/src/services/load.ts",
      'import { createServerClient } from "@alahillah/data/server";\nexport { createServerClient };\n',
      "no-restricted-imports",
    ],
    [
      "packages/notifications/src/send.ts",
      'export const load = () => import("@alahillah/data/server");\n',
      "no-restricted-syntax",
    ],
  ])("%s", async (filePath, code, rule) => {
    expect(await ruleIds(filePath, code)).toContain(rule);
  });

  it.each([
    [
      "apps/api/src/forms.ts",
      'import { createServerClient } from "@alahillah/data/server";\nexport { createServerClient };\n',
    ],
    [
      "scripts/db/purge.mjs",
      'import { createServerClient } from "@alahillah/data/server";\nexport { createServerClient };\n',
    ],
    [
      "packages/data/test/fixtures/uses-server.ts",
      'export { createServerClient } from "@alahillah/data/server";\n',
    ],
    [
      "apps/portal/src/supabase.ts",
      'import { createBrowserClient } from "@alahillah/data";\nexport { createBrowserClient };\n',
    ],
  ])("allows %s", async (filePath, code) => {
    const ids = await ruleIds(filePath, code);
    expect(ids).not.toContain("no-restricted-imports");
    expect(ids).not.toContain("no-restricted-syntax");
  });
});
