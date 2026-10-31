// M1-01 latency spike (docs/research/2026-10-31-M1-01-foundation.md section 5): REST read, RPC and
// Realtime subscribe round trips from this browser to two Supabase projects, as p50/p95.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { projectProblems, summarize, type Summary } from "./stats";

const WARM_UP = 3;
const PAUSE_MS = 100;
const REGIONS = [
  { id: "fra", name: "Frankfurt (eu-central-1)" },
  { id: "bom", name: "Mumbai (ap-south-1)" },
] as const;
type Probe = "rest" | "rpc" | "realtime";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from latency/index.html`);
  return found as T;
}

const form = element<HTMLFormElement>("form");
const status = element<HTMLParagraphElement>("status");
const results = element<HTMLTableSectionElement>("results");
const json = element<HTMLTextAreaElement>("json");

// Settings can come from the URL fragment (#fra_url=…&fra_key=…), which browsers never send to a
// server, so a link prepared on a laptop fills the form on the phone.
for (const [name, value] of new URLSearchParams(window.location.hash.slice(1))) {
  const field = form.elements.namedItem(name);
  if (field instanceof HTMLInputElement) field.value = value;
}

function field(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function client(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // Every request must reach the project: no HTTP cache.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

async function timed(run: () => Promise<void>): Promise<number> {
  const start = performance.now();
  await run();
  return performance.now() - start;
}

let channelCount = 0;

const PROBES: Record<Probe, (supabase: SupabaseClient) => Promise<void>> = {
  async rest(supabase) {
    const { error } = await supabase.from("latency_probe").select("id,label").eq("id", 1).single();
    if (error) throw new Error(error.message);
  },
  async rpc(supabase) {
    const { error } = await supabase.rpc("latency_ping");
    if (error) throw new Error(error.message);
  },
  // From subscribe() to SUBSCRIBED, with `wait` so SUBSCRIBED means the server confirmed the
  // postgres_changes subscription, then the channel is removed. The socket stays open between
  // samples (as in the app); the first, cold sample includes connecting it.
  async realtime(supabase) {
    channelCount += 1;
    const channel = supabase.channel(`latency-${channelCount}`, {
      config: { postgres_changes_options: { wait: true } },
    });
    channel.on("postgres_changes", { event: "*", schema: "public", table: "latency_probe" }, () => {
      // Only the subscription round trip is measured; no change is ever written.
    });
    try {
      await new Promise<void>((resolve, reject) => {
        channel.subscribe((state, error) => {
          if (state === "SUBSCRIBED") resolve();
          else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            reject(error ?? new Error(state));
          }
        });
      });
    } finally {
      await supabase.removeChannel(channel);
    }
  },
};

async function measure(
  supabase: SupabaseClient,
  probe: Probe,
  samples: number,
  report: (done: number) => void,
): Promise<{ summary: Summary; lastError: string | null }> {
  const times: number[] = [];
  let errors = 0;
  let cold: number | null = null;
  let lastError: string | null = null;
  for (let index = 0; index < WARM_UP + samples; index += 1) {
    try {
      const ms = await timed(() => PROBES[probe](supabase));
      if (index === 0) cold = ms;
      if (index >= WARM_UP) times.push(ms);
    } catch (error) {
      if (index >= WARM_UP) errors += 1;
      lastError = error instanceof Error ? error.message : String(error);
    }
    report(index + 1);
    await pause(PAUSE_MS);
  }
  return { summary: summarize(times, errors, cold), lastError };
}

function addRow(cells: Array<string | number | null>) {
  const row = results.insertRow();
  for (const value of cells) row.insertCell().textContent = value === null ? "–" : String(value);
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void run(new FormData(form));
});

async function run(data: FormData) {
  // Between 50 (the prompt's minimum) and 500, also for a value from a crafted link.
  const samples = Math.min(500, Math.max(50, Number(field(data, "samples")) || 60));
  const projects = REGIONS.map((region) => ({
    ...region,
    url: field(data, `${region.id}_url`),
    key: field(data, `${region.id}_key`),
  })).filter((project) => project.url || project.key);
  const problems = projects.flatMap((project) =>
    projectProblems(project.url, project.key).map((problem) => `${project.name}: ${problem}`),
  );
  if (!field(data, "network")) problems.push("choose the network");
  if (projects.length === 0) problems.push("enter at least one project");
  status.className = problems.length ? "error" : "";
  if (problems.length) {
    status.textContent = problems.join("; ");
    return;
  }

  const button = form.querySelector("button");
  if (button) button.disabled = true;
  results.replaceChildren();
  const output = {
    spike: "M1-01 Supabase latency",
    startedAt: new Date().toISOString(),
    network: field(data, "network"),
    place: field(data, "place"),
    userAgent: navigator.userAgent,
    samplesPerProbe: samples,
    warmUp: WARM_UP,
    pauseMs: PAUSE_MS,
    regions: {} as Record<string, Record<Probe, Summary & { lastError: string | null }>>,
  };
  try {
    for (const project of projects) {
      const supabase = client(project.url, project.key);
      const byProbe = {} as Record<Probe, Summary & { lastError: string | null }>;
      for (const probe of ["rest", "rpc", "realtime"] as const) {
        const { summary, lastError } = await measure(supabase, probe, samples, (done) => {
          status.textContent = `${project.name}: ${probe} ${done}/${WARM_UP + samples}`;
        });
        byProbe[probe] = { ...summary, lastError };
        addRow([
          project.name,
          probe,
          summary.n,
          summary.p50Ms,
          summary.p95Ms,
          summary.coldMs,
          summary.errors,
        ]);
      }
      await supabase.removeAllChannels();
      output.regions[project.name] = byProbe;
    }
    status.textContent = "Done. Copy the results and send them.";
  } catch (error) {
    // A phone has no console: show the failure instead of a progress line that never moves.
    status.className = "error";
    status.textContent = `Failed: ${error instanceof Error ? error.message : String(error)}. The results so far are below.`;
  } finally {
    if (button) button.disabled = false;
    json.value = JSON.stringify({ ...output, finishedAt: new Date().toISOString() }, null, 2);
  }
}

element<HTMLButtonElement>("copy").addEventListener("click", () => {
  json.select();
  navigator.clipboard.writeText(json.value).then(
    () => (status.textContent = "Copied."),
    () => (status.textContent = "Copy failed: select the text and copy it by hand."),
  );
});
