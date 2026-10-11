import { RELEASE as ROUTER_RELEASE, SLUG as ROUTER_SLUG } from "@alahillah/router/route";
import { describe, expect, it } from "vitest";
import {
  createTag,
  demoCommentBody,
  failureTitle,
  marker,
  reportFailure,
  RELEASE,
  SLUG,
  tagName,
  upsertDemoComment,
  type GitHub,
} from "./github.ts";

const SHA = "0123456789abcdef0123456789abcdef01234567";
type Route = { status: number; body?: unknown };

/** A GitHub API stand-in: answers by "METHOD path" and records every request. */
function fake(routes: Record<string, Route | Route[]>) {
  const calls: { method: string; path: string; body: unknown; auth: string | null }[] = [];
  const gh: GitHub = {
    token: "ghs_test",
    repository: "alahillah-org/alahillah-studio",
    fetch: async (url, init) => {
      const u = new URL(url);
      const method = init?.method ?? "GET";
      const key = `${method} ${u.pathname}${u.search}`;
      calls.push({
        method,
        path: `${u.pathname}${u.search}`,
        body: init?.body ? JSON.parse(String(init.body)) : null,
        auth: new Headers(init?.headers).get("authorization"),
      });
      const route = routes[key];
      const answer = Array.isArray(route) ? route.shift() : route;
      if (!answer) throw new Error(`unexpected ${key}`);
      return new Response(answer.body === undefined ? "" : JSON.stringify(answer.body), {
        status: answer.status,
      });
    },
  };
  return { gh, calls };
}

const PULLS =
  "GET /repos/alahillah-org/alahillah-studio/pulls?state=open&head=alahillah-org%3Asite%2Fpalm";
const COMMENTS = "GET /repos/alahillah-org/alahillah-studio/issues/7/comments?per_page=100&page=1";
const body = demoCommentBody({
  slug: "palm",
  url: "https://palm.a-hillah.com/",
  release: "r-1",
  expiresAt: "2026-10-25T20:00:00.000Z",
  runUrl: null,
});

describe("upsertDemoComment", () => {
  it("does nothing on a branch without a pull request yet", async () => {
    const { gh } = fake({ [PULLS]: { status: 200, body: [] } });
    await expect(upsertDemoComment(gh, { branch: "site/palm", slug: "palm", body })).resolves.toBe(
      "no-pull-request",
    );
  });

  it("creates the comment once, then updates the bot's own comment", async () => {
    const created = fake({
      [PULLS]: { status: 200, body: [{ number: 7 }] },
      [COMMENTS]: { status: 200, body: [] },
      "POST /repos/alahillah-org/alahillah-studio/issues/7/comments": { status: 201, body: {} },
    });
    await expect(
      upsertDemoComment(created.gh, { branch: "site/palm", slug: "palm", body }),
    ).resolves.toBe("created");
    expect(created.calls.at(-1)?.body).toEqual({ body });
    expect(created.calls[0]?.auth).toBe("Bearer ghs_test");

    const updated = fake({
      [PULLS]: { status: 200, body: [{ number: 7 }] },
      [COMMENTS]: {
        status: 200,
        body: [
          { id: 1, body: `${marker("palm")} typed by a person`, user: { login: "someone" } },
          { id: 2, body: `${marker("palm")} old`, user: { login: "github-actions[bot]" } },
        ],
      },
      "PATCH /repos/alahillah-org/alahillah-studio/issues/comments/2": { status: 200, body: {} },
    });
    await expect(
      upsertDemoComment(updated.gh, { branch: "site/palm", slug: "palm", body }),
    ).resolves.toBe("updated");
  });

  it("refuses a branch name that could change the query", async () => {
    const { gh, calls } = fake({});
    await expect(
      upsertDemoComment(gh, { branch: "x&state=closed", slug: "palm", body }),
    ).rejects.toThrow("invalid branch");
    expect(calls).toEqual([]);
  });

  it("puts the marker first and the link in the body", () => {
    expect(body.startsWith(marker("palm"))).toBe(true);
    expect(body).toContain("https://palm.a-hillah.com/");
  });
});

describe("createTag", () => {
  const REFS = "POST /repos/alahillah-org/alahillah-studio/git/refs";
  const REF = "GET /repos/alahillah-org/alahillah-studio/git/ref/tags/site/palm/v3";

  it("creates site/<slug>/v<N> on the commit", async () => {
    const { gh, calls } = fake({ [REFS]: { status: 201, body: {} } });
    await expect(createTag(gh, { slug: "palm", number: 3, commit: SHA })).resolves.toBe("created");
    expect(calls[0]?.body).toEqual({ ref: "refs/tags/site/palm/v3", sha: SHA });
  });

  it("accepts an existing tag on the same commit and refuses one on another commit", async () => {
    const same = fake({
      [REFS]: { status: 422 },
      [REF]: { status: 200, body: { object: { sha: SHA } } },
    });
    await expect(createTag(same.gh, { slug: "palm", number: 3, commit: SHA })).resolves.toBe(
      "exists",
    );
    const other = fake({
      [REFS]: { status: 422 },
      [REF]: { status: 200, body: { object: { sha: "f".repeat(40) } } },
    });
    await expect(createTag(other.gh, { slug: "palm", number: 3, commit: SHA })).rejects.toThrow(
      "another commit",
    );
  });

  it("validates the name parts", () => {
    expect(tagName("palm", 1)).toBe("site/palm/v1");
    expect(() => tagName("../x", 1)).toThrow("invalid slug");
    expect(() => tagName("palm", 0)).toThrow("invalid publish number");
  });
});

describe("patterns", () => {
  it("are the router's own", () => {
    expect(SLUG.source).toBe(ROUTER_SLUG.source);
    expect(RELEASE.source).toBe(ROUTER_RELEASE.source);
  });
});

describe("reportFailure", () => {
  const ISSUES =
    "GET /repos/alahillah-org/alahillah-studio/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100";
  const args = {
    slug: "palm",
    runUrl: "https://github.com/alahillah-org/alahillah-studio/actions/runs/1",
    reason: "catalog-change",
  };

  it("opens one issue per failing site", async () => {
    const { gh, calls } = fake({
      [ISSUES]: { status: 200, body: [] },
      "POST /repos/alahillah-org/alahillah-studio/issues": { status: 201, body: {} },
    });
    await expect(reportFailure(gh, args)).resolves.toBe("created");
    expect(calls.at(-1)?.body).toMatchObject({ title: failureTitle("palm") });
  });

  it("comments on the bot's open issue instead of opening another, ignoring look-alikes", async () => {
    const { gh } = fake({
      [ISSUES]: {
        status: 200,
        body: [
          { number: 3, title: failureTitle("palm"), user: { login: "someone" } },
          {
            number: 4,
            title: failureTitle("palm"),
            user: { login: "github-actions[bot]" },
            pull_request: {},
          },
          { number: 5, title: failureTitle("palm"), user: { login: "github-actions[bot]" } },
        ],
      },
      "POST /repos/alahillah-org/alahillah-studio/issues/5/comments": { status: 201, body: {} },
    });
    await expect(reportFailure(gh, args)).resolves.toBe("commented");
  });
});
