// Where a release goes (ADR-0012; docs/runbooks/environments.md section 4). Identifiers only, never
// secrets. The workflows load one target into their environment with
//
//   node scripts/release/targets.ts <dev|production> >> "$GITHUB_ENV"
//
// `dev` is the development account and project: demos always, and publish, rollback and catalog
// updates until the launch gate (ADR-0011). `production` has no KV namespace yet: its buckets and
// namespace are created at the launch gate, so a production run stops here before any build.
export type TargetName = "dev" | "production";

export type Target = {
  name: TargetName;
  cloudflareAccountId: string;
  r2Bucket: string;
  /** null until the production namespace exists (launch gate). */
  kvNamespaceId: string | null;
  supabaseUrl: string;
  /** Demo hosts are `<slug>.<previewDomain>`; dev live hosts `live-<slug>.<previewDomain>`. */
  previewDomain: string;
  /** The api Worker's origin, for website forms (P1-05). */
  formsApiUrl: string;
};

export const TARGETS: Readonly<Record<TargetName, Target>> = {
  dev: {
    name: "dev",
    cloudflareAccountId: "488b79677e487128ef355c3e54b2faed", // Al Ahillah Dev
    r2Bucket: "alahillah-sites-dev",
    kvNamespaceId: "832e277a21044de3a70099e150268a5a", // alahillah-routes-dev
    supabaseUrl: "https://mrsjqgslrndoyxflrnkq.supabase.co", // alahillah-dev
    previewDomain: "a-hillah.com",
    formsApiUrl: "https://alahillah-api-dev.alahillah-dev.workers.dev",
  },
  production: {
    name: "production",
    cloudflareAccountId: "232eb72ed717d760071d1f57981e3ebd", // Al Ahillah
    r2Bucket: "alahillah-sites",
    kvNamespaceId: null, // alahillah-routes: created at the launch gate
    supabaseUrl: "https://ulzacfzmhlvfbuttirsu.supabase.co", // alahillah-prod
    previewDomain: "a-hillah.com",
    formsApiUrl: "https://api.alahillah.com",
  },
};

export function target(name: string | undefined): Target {
  if (name !== "dev" && name !== "production") throw new Error("target must be dev or production");
  return TARGETS[name];
}

/** `KEY=value` lines for $GITHUB_ENV. Fails for a target that isn't set up yet. */
export function envLines(t: Target): string[] {
  if (t.kvNamespaceId === null) {
    throw new Error(
      `the ${t.name} target has no KV namespace yet: production releases start at the launch gate (ADR-0011)`,
    );
  }
  return [
    `RELEASE_TARGET=${t.name}`,
    `CLOUDFLARE_ACCOUNT_ID=${t.cloudflareAccountId}`,
    `R2_ACCOUNT_ID=${t.cloudflareAccountId}`,
    `R2_BUCKET=${t.r2Bucket}`,
    `KV_NAMESPACE_ID=${t.kvNamespaceId}`,
    `SUPABASE_URL=${t.supabaseUrl}`,
    `PREVIEW_DOMAIN=${t.previewDomain}`,
    `FORMS_API_URL=${t.formsApiUrl}`,
  ];
}

if (import.meta.main) {
  try {
    console.log(envLines(target(process.argv[2])).join("\n"));
  } catch (error: unknown) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
