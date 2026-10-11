// GitHub calls of the release workflows, with the job's own GITHUB_TOKEN (never a personal token):
//
//   node scripts/release/github.ts demo-comment --site <slug> --branch <name> --url <demo url> \
//        --release <id> --expires-at <ISO> [--run-url <url>]          (pull-requests: write)
//   node scripts/release/github.ts failure-issue --site <slug> --run-url <url> --reason <reason>
//        (issues: write; one open issue per failing site)
//   node scripts/release/github.ts tag --site <slug> --number <N> --commit <sha>  (contents: write)
//
// demo-comment keeps one comment per site on the branch's open pull request, found by a hidden
// marker AND the github-actions[bot] author (anyone can type the marker). No pull request yet (a
// first push): nothing to do. `tag` creates `site/<slug>/v<N>` on the published commit; if the tag
// already points at that commit (a re-run) it succeeds, if it points elsewhere it fails.
//
// Environment: GITHUB_TOKEN, GITHUB_REPOSITORY (owner/name).
import { parseArgs } from "node:util";
// No workspace imports: the `tag` job (contents: write) runs this file without `pnpm install`
// (security review L3). Same patterns as the router's route.ts (a test checks they match).
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RELEASE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type GitHub = { fetch: Fetch; token: string; repository: string };

const API = "https://api.github.com";
const BOT = "github-actions[bot]";
const REPOSITORY = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
/** A git branch name as GitHub allows it, without anything that could break a query string. */
const BRANCH = /^(?!.*\.\.)(?!\/)[A-Za-z0-9._/-]{1,200}(?<![/.])$/;

async function call<T>(
  gh: GitHub,
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; body: T }> {
  const res = await gh.fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${gh.token}`,
      "X-GitHub-Api-Version": "2026-03-10",
      "User-Agent": "alahillah-ci/release",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const text = await res.text();
  return { status: res.status, body: (text === "" ? null : JSON.parse(text)) as T };
}

function check<T>(result: { status: number; body: T }, what: string): T {
  if (result.status < 200 || result.status >= 300)
    throw new Error(`${what}: HTTP ${result.status}`);
  return result.body;
}

export function marker(slug: string): string {
  return `<!-- alahillah-demo:${slug} -->`;
}

export function demoCommentBody(args: {
  slug: string;
  url: string;
  release: string;
  expiresAt: string;
  runUrl: string | null;
}): string {
  return [
    marker(args.slug),
    `### Demo: \`${args.slug}\``,
    "",
    `**[${args.url}](${args.url})** (English \`/en/\`, Arabic \`/ar/\`)`,
    "",
    `| | |`,
    `| --- | --- |`,
    `| Release | \`${args.release}\` |`,
    `| Expires | ${args.expiresAt} |`,
    ...(args.runUrl ? [`| Run and screenshots | [workflow run](${args.runUrl}) |`] : []),
    "",
    "Updated on every push that changes this site. Demos are noindex and their forms are in test mode.",
  ].join("\n");
}

/** Creates or updates the site's demo comment. Returns what it did. */
export async function upsertDemoComment(
  gh: GitHub,
  args: { branch: string; slug: string; body: string },
): Promise<"created" | "updated" | "no-pull-request"> {
  if (!BRANCH.test(args.branch)) throw new Error("invalid branch name");
  const owner = gh.repository.split("/")[0];
  const pulls = check(
    await call<{ number: number }[]>(
      gh,
      `/repos/${gh.repository}/pulls?state=open&head=${encodeURIComponent(`${owner}:${args.branch}`)}`,
    ),
    "list pull requests",
  );
  const pull = pulls[0];
  if (!pull) return "no-pull-request";
  for (let page = 1; page <= 10; page++) {
    const comments = check(
      await call<{ id: number; body: string; user: { login: string } | null }[]>(
        gh,
        `/repos/${gh.repository}/issues/${pull.number}/comments?per_page=100&page=${page}`,
      ),
      "list comments",
    );
    const mine = comments.find(
      (c) => c.user?.login === BOT && c.body.startsWith(marker(args.slug)),
    );
    if (mine) {
      check(
        await call(gh, `/repos/${gh.repository}/issues/comments/${mine.id}`, {
          method: "PATCH",
          body: JSON.stringify({ body: args.body }),
        }),
        "update comment",
      );
      return "updated";
    }
    if (comments.length < 100) break;
  }
  check(
    await call(gh, `/repos/${gh.repository}/issues/${pull.number}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: args.body }),
    }),
    "create comment",
  );
  return "created";
}

/** The title of a site's open "failing" issue (one per site, reused while it stays open). */
export function failureTitle(slug: string): string {
  return `Website update failing: ${slug}`;
}

/**
 * Tells staff that a catalog update failed (code review #4): cron runs are started by the App's
 * bot, which has no inbox, so GitHub's own failed-run e-mail reaches nobody. Opens one issue per
 * site, or comments on the open one; everyone watching the repository is notified.
 */
export async function reportFailure(
  gh: GitHub,
  args: { slug: string; runUrl: string; reason: string },
): Promise<"created" | "commented"> {
  if (!SLUG.test(args.slug)) throw new Error("invalid slug");
  const title = failureTitle(args.slug);
  const body = [
    `The catalog update of \`${args.slug}\` failed (${args.reason}). The live website still shows the previous version; the owner's portal shows "update failed".`,
    "",
    `Run: ${args.runUrl}`,
    "",
    "What to do: docs/runbooks/publishing.md section 6. Close this issue once updates succeed again.",
  ].join("\n");
  const open = check(
    await call<
      { number: number; title: string; user: { login: string } | null; pull_request?: unknown }[]
    >(
      gh,
      `/repos/${gh.repository}/issues?state=open&creator=${encodeURIComponent(BOT)}&per_page=100`,
    ),
    "list issues",
  );
  const existing = open.find((i) => i.title === title && i.user?.login === BOT && !i.pull_request);
  if (existing) {
    check(
      await call(gh, `/repos/${gh.repository}/issues/${existing.number}/comments`, {
        method: "POST",
        body: JSON.stringify({ body }),
      }),
      "comment on issue",
    );
    return "commented";
  }
  check(
    await call(gh, `/repos/${gh.repository}/issues`, {
      method: "POST",
      body: JSON.stringify({ title, body }),
    }),
    "create issue",
  );
  return "created";
}

export function tagName(slug: string, number: number): string {
  if (!SLUG.test(slug)) throw new Error("invalid slug");
  if (!Number.isSafeInteger(number) || number < 1) throw new Error("invalid publish number");
  return `site/${slug}/v${number}`;
}

/** Tags the published commit (plan §18.1). Idempotent for the same commit. */
export async function createTag(
  gh: GitHub,
  args: { slug: string; number: number; commit: string },
): Promise<"created" | "exists"> {
  if (!/^[0-9a-f]{40}$/.test(args.commit)) throw new Error("invalid commit");
  const name = tagName(args.slug, args.number);
  const created = await call(gh, `/repos/${gh.repository}/git/refs`, {
    method: "POST",
    body: JSON.stringify({ ref: `refs/tags/${name}`, sha: args.commit }),
  });
  if (created.status === 201) return "created";
  if (created.status !== 422) throw new Error(`create tag ${name}: HTTP ${created.status}`);
  const existing = check(
    await call<{ object: { sha: string } }>(gh, `/repos/${gh.repository}/git/ref/tags/${name}`),
    `read tag ${name}`,
  );
  if (existing.object.sha !== args.commit) {
    throw new Error(`tag ${name} already points at another commit`);
  }
  return "exists";
}

function github(): GitHub {
  const token = process.env.GITHUB_TOKEN ?? "";
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  if (token === "") throw new Error("GITHUB_TOKEN is not set");
  if (!REPOSITORY.test(repository)) throw new Error("GITHUB_REPOSITORY is not owner/name");
  return { fetch, token, repository };
}

async function main(argv: string[]) {
  const [command, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    options: {
      site: { type: "string" },
      branch: { type: "string" },
      url: { type: "string" },
      release: { type: "string" },
      "expires-at": { type: "string" },
      "run-url": { type: "string" },
      number: { type: "string" },
      commit: { type: "string" },
      reason: { type: "string" },
    },
    strict: true,
  });
  const slug = values.site ?? "";
  if (!SLUG.test(slug)) throw new Error("invalid site");
  if (command === "demo-comment") {
    const url = values.url ?? "";
    if (!/^https:\/\/[a-z0-9.-]+\/$/.test(url)) throw new Error("invalid demo url");
    if (!RELEASE.test(values.release ?? "")) throw new Error("invalid release id");
    const expiresAt = values["expires-at"] ?? "";
    if (Number.isNaN(Date.parse(expiresAt))) throw new Error("invalid expiry");
    const runUrl = values["run-url"] ?? null;
    if (runUrl !== null && !/^https:\/\/github\.com\/[\w./-]+$/.test(runUrl))
      throw new Error("invalid run url");
    const result = await upsertDemoComment(github(), {
      branch: values.branch ?? "",
      slug,
      body: demoCommentBody({ slug, url, release: values.release ?? "", expiresAt, runUrl }),
    });
    console.log(JSON.stringify({ comment: result }));
    return;
  }
  if (command === "failure-issue") {
    const runUrl = values["run-url"] ?? "";
    if (!/^https:\/\/github\.com\/[\w./-]+$/.test(runUrl)) throw new Error("invalid run url");
    const reason = values.reason ?? "";
    if (!/^(catalog-change|initial|manual)$/.test(reason)) throw new Error("invalid reason");
    console.log(JSON.stringify({ issue: await reportFailure(github(), { slug, runUrl, reason }) }));
    return;
  }
  if (command === "tag") {
    const result = await createTag(github(), {
      slug,
      number: Number(values.number),
      commit: values.commit ?? "",
    });
    console.log(JSON.stringify({ tag: tagName(slug, Number(values.number)), result }));
    return;
  }
  throw new Error("usage: github.ts demo-comment|failure-issue|tag …");
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
