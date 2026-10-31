// Statistics for the latency spike (docs/research/2026-10-31-M1-01-foundation.md section 5).

export type Summary = {
  /** Timed samples (warm-up excluded). */
  n: number;
  errors: number;
  /** The first warm-up sample: includes DNS, TLS and (Realtime) the socket connection. */
  coldMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  minMs: number | null;
  maxMs: number | null;
};

/**
 * Percentile by the nearest-rank method: the smallest sample with at least p % of samples at or
 * below it. No interpolation, so every reported value is a real measurement.
 */
export function percentile(samples: readonly number[], p: number): number | null {
  if (samples.length === 0) return null;
  if (!(p > 0 && p <= 100)) throw new RangeError(`percentile must be in (0, 100], got ${p}`);
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[rank - 1] ?? null;
}

const round = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

export function summarize(
  samples: readonly number[],
  errors: number,
  coldMs: number | null,
): Summary {
  return {
    n: samples.length,
    errors,
    coldMs: round(coldMs),
    p50Ms: round(percentile(samples, 50)),
    p95Ms: round(percentile(samples, 95)),
    minMs: round(samples.length ? Math.min(...samples) : null),
    maxMs: round(samples.length ? Math.max(...samples) : null),
  };
}

/** Problems with a project's settings, so a typo or a secret key never reaches a request. */
export function projectProblems(url: string, key: string): string[] {
  const problems: string[] = [];
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    problems.push("the project URL is not a URL");
  }
  // Plain http only for a local stack on this machine (the dry run in latency/README.md).
  const loopback = parsed?.hostname === "127.0.0.1" || parsed?.hostname === "localhost";
  if (parsed && parsed.protocol !== "https:" && !(loopback && parsed.protocol === "http:")) {
    problems.push("the project URL must use https");
  }
  if (key.startsWith("sb_secret_") || key.startsWith("eyJ")) {
    problems.push("that is not a publishable key: never paste a secret or service_role key");
  } else if (!key.startsWith("sb_publishable_")) {
    problems.push("the key must be the project's publishable key (sb_publishable_…)");
  }
  return problems;
}
