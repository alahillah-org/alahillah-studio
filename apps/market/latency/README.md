# M1-01 latency spike: Jubail → Supabase Frankfurt and Mumbai

**Temporary.** Delete `latency/`, `vite.latency.config.ts`, `wrangler.latency.jsonc`, the `latency*` scripts and the `@supabase/supabase-js` / `wrangler` dev dependencies of this app once the results are recorded (follow-up in `docs/prompts/README.md`).

This page measures round trips **from a phone browser** to two Supabase projects: a REST read, an RPC call and a Realtime `postgres_changes` subscribe (from `subscribe()` to the server's confirmation). For each probe it drops 3 warm-up requests, times 60 more (at least 50), and reports p50, p95, min, max, errors and the cold first request. Method and the reasons behind it: [docs/research/2026-10-31-M1-01-foundation.md](../../../docs/research/2026-10-31-M1-01-foundation.md) section 5.

Why it matters: the prompt's stop condition is a **Frankfurt read p95 above 400 ms**. The result goes into the research note (section 5.4) and a dated note in ADR-0022.

## 1. Create two throwaway projects (about 10 minutes)

Never use `market-dev` or any studio project for this.

1. In the Supabase dashboard, create two **free** projects in the Al Ahillah organization:
   - `khidmah-latency-fra`, region **Central EU (Frankfurt)**;
   - `khidmah-latency-bom`, region **South Asia (Mumbai)**.

   The free plan limits how many active free projects an organization can have. If the dashboard refuses, pause another free project for the day or use a personal organization.

2. In each project's **SQL editor**, run the whole of [`supabase-market/latency-spike.sql`](../../../supabase-market/latency-spike.sql). It creates one table with one row of fixed text, its RLS policy, a `latency_ping()` function, and adds the table to Realtime. It refuses to run in a project that already has tables or migrations, so it cannot touch `market-dev` or a studio project by mistake.
3. From each project's **Settings → API keys**, note the project URL and the **publishable** key (`sb_publishable_…`). Never use the secret key: the page refuses `sb_secret_…` and `eyJ…` keys.

## 2. Put the page where the phone can open it

**Option A (recommended): a temporary Worker on the dev account's workers.dev.** On your laptop, logged in to the **Al Ahillah Dev** Cloudflare account (`pnpm --filter @alahillah/market exec wrangler login` if needed):

```sh
pnpm --filter @alahillah/market latency:deploy
```

Wrangler prints the URL, `https://khidmah-latency-spike.<subdomain>.workers.dev`. The page is static: no Worker code, no secrets, `noindex`. It talks only to `*.supabase.co` (its CSP blocks everything else).

**Option B: no hosting.** Tether the laptop to the phone's STC or Mobily hotspot (laptop Wi-Fi off), run `pnpm --filter @alahillah/market latency` and open http://127.0.0.1:3420 in the laptop's browser. This measures the same mobile network but not the phone's own browser, so note "Option B" in the Place field.

To avoid typing keys on the phone, open the page with the settings in the URL fragment. The fragment is never sent to any server. Build the link on the laptop and send it to yourself:

```text
https://khidmah-latency-spike.<subdomain>.workers.dev/#fra_url=https://<ref>.supabase.co&fra_key=sb_publishable_…&bom_url=https://<ref>.supabase.co&bom_key=sb_publishable_…
```

## 3. Measure in Jubail

1. On the phone, turn **Wi-Fi off** and use **STC or Mobily** mobile data. Note whether it shows 5G or 4G.
2. Open the page (or the link with the fragment). Choose the network, check the place, keep 60 samples.
3. Tap **Run both regions** and keep the screen on. It takes about 2–3 minutes.
4. Tap **Copy results** and send the JSON (WhatsApp to yourself, then paste it to Claude).
5. If you can: one run at a busy time (evening) and one at a quiet time, and one run on the other operator.

The JSON holds the network and place you chose, your browser's user agent, and the numbers. Nothing else, and the page stores nothing.

## 4. Clean up the same day

1. `pnpm --filter @alahillah/market latency:delete` (option A only), and confirm in the Cloudflare dashboard that `khidmah-latency-spike` is gone.
2. Delete both Supabase projects (**Settings → General → Delete project**).

## Local dry run (no phone)

To check the page itself against the local marketplace stack (Realtime must be on, so don't pass `-x realtime`):

```sh
pnpm market:db:start
docker exec -i supabase_db_alahillah-market psql -U postgres -v ON_ERROR_STOP=1 -c 'set latency_spike.local = on' -f - < supabase-market/latency-spike.sql
pnpm --filter @alahillah/market latency    # http://127.0.0.1:3420, URL http://127.0.0.1:55321 and the local publishable key from `pnpm market:db:status`
pnpm market:db:reset                       # removes the probe again
```

Local numbers say nothing about Jubail. Never record them as results.
