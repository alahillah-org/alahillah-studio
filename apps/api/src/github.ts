// Starts GitHub Actions workflows as the organization's GitHub App (P0-05; ADR-0013).
//
// Per cron tick that has work: sign a 9-minute JWT with the App's private key (WebCrypto,
// RS256), exchange it for an installation token down-scoped to this one repository and
// `actions: write`, then call `workflow_dispatch`. Tokens live for one hour and are never stored
// or logged. See docs/research/2026-10-01-P0-05-owner-change-loop.md section 3.

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

const API = "https://api.github.com";
/** Always returns 200 with the run id from workflow_dispatch (GitHub changelog 2026-02-19). */
const API_VERSION = "2026-03-10";
/** GitHub refuses requests without a User-Agent (403). */
const USER_AGENT = "alahillah-api";

/** A GitHub API failure. The message holds the status and GitHub's own text, never a token. */
export class GitHubError extends Error {
  constructor(
    readonly operation: string,
    readonly status: number,
    detail: string,
  ) {
    super(`${operation} failed: HTTP ${status}${detail ? ` ${detail}` : ""}`);
    this.name = "GitHubError";
  }
}

function headers(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": API_VERSION,
  };
}

async function failure(operation: string, res: Response): Promise<GitHubError> {
  let detail = "";
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === "string") detail = body.message.slice(0, 200);
  } catch (_notJson) {
    detail = "(no JSON body)";
  }
  return new GitHubError(operation, res.status, detail);
}

// JWT ----------------------------------------------------------------------------------------------

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** DER bytes of a PKCS#8 PEM. GitHub issues PKCS#1 keys; they must be converted once. */
export function pkcs8Der(pem: string): Uint8Array<ArrayBuffer> {
  if (pem.includes("BEGIN RSA PRIVATE KEY")) {
    throw new Error(
      "GITHUB_APP_PRIVATE_KEY is PKCS#1; convert it with `openssl pkcs8 -topk8 -nocrypt`",
    );
  }
  const match = /-{5}BEGIN PRIVATE KEY-{5}([A-Za-z0-9+/=\s]+)-{5}END PRIVATE KEY-{5}/.exec(pem);
  if (!match?.[1]) throw new Error("GITHUB_APP_PRIVATE_KEY is not a PKCS#8 PEM private key");
  const binary = atob(match[1].replace(/\s+/g, ""));
  const der = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) der[i] = binary.charCodeAt(i);
  return der;
}

/**
 * A GitHub App JWT: `iat` 60 s in the past (clock drift), `exp` 9 minutes ahead (GitHub allows
 * 10), `iss` the App's client ID (GitHub's recommendation).
 */
export async function createAppJwt(
  clientId: string,
  privateKeyPem: string,
  nowSeconds: number,
): Promise<string> {
  const header = base64url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = base64url(
    encoder.encode(JSON.stringify({ iat: nowSeconds - 60, exp: nowSeconds + 540, iss: clientId })),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8Der(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    encoder.encode(`${header}.${claims}`),
  );
  return `${header}.${claims}.${base64url(new Uint8Array(signature))}`;
}

// Installation token --------------------------------------------------------------------------------

export type Repository = { owner: string; name: string };

/**
 * An installation token limited to one repository and `actions: write`, whatever else the App
 * may be granted later. The answer is checked, so a wider token is never used.
 */
export async function mintInstallationToken(options: {
  fetch: Fetch;
  jwt: string;
  installationId: string;
  repository: Repository;
}): Promise<string> {
  const res = await options.fetch(
    `${API}/app/installations/${options.installationId}/access_tokens`,
    {
      method: "POST",
      headers: { ...headers(options.jwt), "Content-Type": "application/json" },
      body: JSON.stringify({
        repositories: [options.repository.name],
        permissions: { actions: "write" },
      }),
    },
  );
  if (res.status !== 201) throw await failure("installation token", res);
  const body = (await res.json()) as {
    token?: unknown;
    permissions?: Record<string, unknown>;
    repositories?: { full_name?: unknown }[];
  };
  if (typeof body.token !== "string" || body.token === "") {
    throw new GitHubError("installation token", res.status, "no token in the answer");
  }
  // Only `actions: write` may be writable (GitHub may add read-only `metadata`).
  const permissions = Object.entries(body.permissions ?? {});
  const wider = permissions.filter(([name, level]) => name !== "actions" && level !== "read");
  const repositories = (body.repositories ?? []).map((r) => r.full_name);
  const fullName = `${options.repository.owner}/${options.repository.name}`;
  if (
    body.permissions?.actions !== "write" ||
    wider.length > 0 ||
    repositories.length !== 1 ||
    repositories[0] !== fullName
  ) {
    throw new GitHubError("installation token", res.status, "token scope is not as requested");
  }
  return body.token;
}

// workflow_dispatch -----------------------------------------------------------------------------

/** Starts a workflow on a branch. Returns the run id (null if GitHub answered 204). */
export async function dispatchWorkflow(options: {
  fetch: Fetch;
  token: string;
  repository: Repository;
  workflow: string;
  ref: string;
  inputs: Record<string, string>;
}): Promise<{ runId: number | null }> {
  const { owner, name } = options.repository;
  const res = await options.fetch(
    `${API}/repos/${owner}/${name}/actions/workflows/${options.workflow}/dispatches`,
    {
      method: "POST",
      headers: { ...headers(options.token), "Content-Type": "application/json" },
      body: JSON.stringify({ ref: options.ref, inputs: options.inputs }),
    },
  );
  if (res.status === 204) return { runId: null };
  if (res.status !== 200) throw await failure("workflow dispatch", res);
  const body = (await res.json()) as { workflow_run_id?: unknown };
  const runId = body.workflow_run_id;
  return { runId: typeof runId === "number" && Number.isSafeInteger(runId) ? runId : null };
}
