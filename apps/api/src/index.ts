// api Worker entry (plan §6, §20, §21; P1-05, P1-13): website forms and Resend's webhook over HTTP,
// and the scheduled jobs. This file only wires real dependencies from the Worker's env; the logic
// and its tests live in app.ts, forms.ts, outbox.ts, webhook.ts and scheduled.ts. Only the default export: workerd treats every export of the entry
// module as a handler.
import {
  createServerRpc,
  createServerStorage,
  type Fetch,
  type Rpc,
  type Storage,
} from "@alahillah/data/server";
import { createApp, type ServicesResult } from "./app";
import { readFormsConfig, readSupabase } from "./config";
import type { Bindings } from "./env";
import { INTERNAL_ERROR, setSecurityHeaders } from "./http";
import { createLogger, errorName } from "./log";
import { buildNotifications, type NotificationsResult } from "./notify";
import { runScheduled } from "./scheduled";

// The generated Env (wrangler.jsonc vars and bindings, and the secret names in .dev.vars.example)
// must fit the type the code is written against. (The TURNSTILE_SECRET_* pattern is left out: an
// interface never matches an index signature.)
type EnvFits = Env extends Omit<Bindings, `TURNSTILE_SECRET_${string}`> ? true : false;
const envFits: EnvFits = true;
void envFits;

const log = createLogger((line) => console.log(line));
const fetchFn: Fetch = (input, init) => fetch(input, init);
const now = () => Date.now();

function services(env: Bindings): ServicesResult {
  const result = readFormsConfig(env);
  if (!result.ok) return result;
  const { config, limiters } = result;
  return {
    ok: true,
    services: {
      config,
      env,
      rpc: createServerRpc(config.supabaseUrl, config.supabaseSecretKey, fetchFn),
      limiters,
      fetch: fetchFn,
      now,
    },
  };
}

function notifications(env: Bindings): NotificationsResult {
  return buildNotifications({
    env,
    rpcFor: (url, secretKey) => createServerRpc(url, secretKey, fetchFn),
    fetch: fetchFn,
    now,
    log,
  });
}

const app = createApp({ services, notifications, now, log });

function supabaseClients(env: Bindings): {
  rpc: Rpc | null;
  storage: Storage | null;
  configProblems: string[];
} {
  const configProblems: string[] = [];
  const settings = readSupabase(env, configProblems);
  return settings === null
    ? { rpc: null, storage: null, configProblems }
    : {
        rpc: createServerRpc(settings.url, settings.secretKey, fetchFn),
        storage: createServerStorage(settings.url, settings.secretKey, fetchFn),
        configProblems,
      };
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await app.fetch(request, env, ctx);
    } catch (error) {
      // Something thrown that isn't an Error (Hono's onError only sees Errors).
      log("unhandled_error", { error: errorName(error) }, "error");
      const response = Response.json(INTERNAL_ERROR, { status: 500 });
      setSecurityHeaders(response.headers);
      return response;
    }
  },
  async scheduled(controller, env) {
    try {
      await runScheduled(controller.cron, {
        env,
        ...supabaseClients(env),
        notifications: notifications(env),
        fetch: fetchFn,
        now,
        log,
      });
    } catch (error) {
      // runScheduled catches its own jobs; this covers building the clients (class name only).
      log("scheduled_failed", { cron: controller.cron, error: errorName(error) }, "error");
    }
  },
} satisfies ExportedHandler<Bindings>;
