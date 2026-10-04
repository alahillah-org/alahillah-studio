// Self-tests of the shared layout checks: no web server, pages are built with setContent.
import { defineE2EConfig } from "./playwright/index.ts";

const config = defineE2EConfig({ testDir: "./playwright/self-test" });

// Several tests expect a check to fail; a short assertion timeout keeps them fast.
export default { ...config, expect: { ...config.expect, timeout: 1_000 } };
