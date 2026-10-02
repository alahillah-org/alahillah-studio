// API Worker. P0-05 adds the catalog-update cron (dev deployment only); P1-05 adds forms and
// translate, P1-13 notifications. Only the default export: workerd treats every export of the
// entry module as a handler.
import { Hono } from "hono";
import { CATALOG_UPDATE_CRON, createDispatcher, runCatalogUpdates } from "./catalog-updates";
import { readConfig } from "./config";
import { createSupabase } from "./supabase";

/** Secrets are set in the dashboard, so `wrangler types` cannot see them. */
type WorkerEnv = Env & { SUPABASE_SECRET_KEY?: string; GITHUB_APP_PRIVATE_KEY?: string };

const app = new Hono<{ Bindings: WorkerEnv }>();

app.get("/health", (c) => c.json({ ok: true }));

const log = (entry: Record<string, unknown>) => console.log(JSON.stringify(entry));
const fetchFn = (input: string, init?: RequestInit) => fetch(input, init);

export default {
  fetch: app.fetch,
  async scheduled(controller, env) {
    if (controller.cron !== CATALOG_UPDATE_CRON) return;
    const result = readConfig(env);
    if (!result.ok) {
      // Names only, never values.
      log({ event: "catalog_update_not_configured", problems: result.problems.join(",") });
      return;
    }
    const { config } = result;
    const summary = await runCatalogUpdates({
      supabase: createSupabase(config.supabaseUrl, config.supabaseSecretKey, fetchFn),
      dispatcher: createDispatcher(config, fetchFn, () => Math.floor(Date.now() / 1000)),
      log,
    });
    if (summary.claimed > 0) log({ event: "catalog_update_tick", ...summary });
  },
} satisfies ExportedHandler<WorkerEnv>;
