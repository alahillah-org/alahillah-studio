import { afterEach, describe, expect, it, vi } from "vitest";
import { createServerRpc, createServerStorage, RpcError, SERVER_USER_AGENT } from "./server.ts";

// Fake keys in the documented formats (not real credentials).
const URL = "http://127.0.0.1:54321";
const SECRET = "sb_secret_fakefakefakefake";
const PUBLISHABLE = "sb_publishable_fakefakefakefake";

type Call = { url: string; init: RequestInit };

function fakeFetch(status: number, body: string) {
  const calls: Call[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init ?? {} });
    return new Response(body === "" ? null : body, { status });
  };
  return { calls, fetchFn };
}

describe("createServerRpc", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the arguments to the function with the secret key as apikey only", async () => {
    const { calls, fetchFn } = fakeFetch(200, JSON.stringify([{ site_id: "x" }]));
    const rpc = createServerRpc(URL, SECRET, fetchFn);
    await expect(rpc.rpc("form_site", { p_hostname: "a.example.test" })).resolves.toEqual([
      { site_id: "x" },
    ]);
    const [call] = calls;
    expect(call?.url).toBe(`${URL}/rest/v1/rpc/form_site`);
    expect(call?.init.method).toBe("POST");
    const headers = new Headers(call?.init.headers);
    expect(headers.get("apikey")).toBe(SECRET);
    // A secret key is not a JWT, and a visitor's token must never ride along.
    expect(headers.get("authorization")).toBeNull();
    expect(headers.get("user-agent")).toBe(SERVER_USER_AGENT);
    expect(headers.get("content-type")).toBe("application/json");
    expect(JSON.parse(String(call?.init.body))).toEqual({ p_hostname: "a.example.test" });
  });

  it("returns null for an empty answer (a void function)", async () => {
    const { fetchFn } = fakeFetch(204, "");
    await expect(
      createServerRpc(URL, SECRET, fetchFn).rpc("purge_test_requests", {}),
    ).resolves.toBe(null);
  });

  it("reports PostgREST's status, code and message, never the key or the arguments", async () => {
    const { fetchFn } = fakeFetch(
      400,
      JSON.stringify({ code: "22023", message: "submit_request: invalid phone" }),
    );
    const error = await createServerRpc(URL, SECRET, fetchFn)
      .rpc("submit_request", {
        p_site_id: "00000000-0000-4000-e000-00000000000a",
        p_type: "enquiry",
        p_locale: "en",
        p_customer_name: "Visitor Name",
        p_consent_text_version: "v1",
        p_phone: "not a phone",
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RpcError);
    expect(error).toMatchObject({ status: 400, code: "22023" });
    const message = (error as RpcError).message;
    expect(message).toBe("submit_request failed: HTTP 400 22023: submit_request: invalid phone");
    expect(message).not.toContain(SECRET);
    expect(message).not.toContain("Visitor Name");
  });

  it("survives an answer that is not JSON", async () => {
    const { fetchFn } = fakeFetch(502, "<html>Bad gateway</html>");
    await expect(
      createServerRpc(URL, SECRET, fetchFn).rpc("purge_test_requests", {}),
    ).rejects.toThrow("purge_test_requests failed: HTTP 502: (no JSON body)");
  });

  it("refuses a publishable key, a foreign URL, and a browser", () => {
    const { fetchFn } = fakeFetch(200, "");
    expect(() => createServerRpc(URL, PUBLISHABLE, fetchFn)).toThrow(/secret key/);
    expect(() => createServerRpc("https://example.com", SECRET, fetchFn)).toThrow(/project URL/);
    vi.stubGlobal("document", {});
    expect(() => createServerRpc(URL, SECRET, fetchFn)).toThrow(/server-only/);
  });
});

describe("createServerStorage", () => {
  const paths = ["companies/00000000-0000-4000-a000-00000000000a/a.jpg"];

  it("deletes the keys in one call and returns the ones that existed", async () => {
    const { calls, fetchFn } = fakeFetch(
      200,
      JSON.stringify([{ name: paths[0], bucket_id: "photos" }]),
    );
    await expect(
      createServerStorage(URL, SECRET, fetchFn).remove("photos", [
        ...paths,
        "companies/x/missing.jpg",
      ]),
    ).resolves.toEqual(paths);
    const [call] = calls;
    expect(call?.url).toBe(`${URL}/storage/v1/object/photos`);
    expect(call?.init.method).toBe("DELETE");
    expect(new Headers(call?.init.headers).get("apikey")).toBe(SECRET);
    expect(JSON.parse(String(call?.init.body))).toEqual({
      prefixes: [...paths, "companies/x/missing.jpg"],
    });
  });

  it("makes no call for nothing, and refuses more than 1000 keys or a strange bucket", async () => {
    const { calls, fetchFn } = fakeFetch(200, "[]");
    const storage = createServerStorage(URL, SECRET, fetchFn);
    await expect(storage.remove("photos", [])).resolves.toEqual([]);
    expect(calls).toEqual([]);
    await expect(
      storage.remove(
        "photos",
        Array.from({ length: 1001 }, () => "x"),
      ),
    ).rejects.toThrow(/at most 1000/);
    await expect(storage.remove("../photos", paths)).rejects.toThrow(/invalid bucket/);
  });

  it("reports a refusal with its status", async () => {
    const { fetchFn } = fakeFetch(
      403,
      JSON.stringify({ error: "Unauthorized", message: "denied" }),
    );
    await expect(createServerStorage(URL, SECRET, fetchFn).remove("photos", paths)).rejects.toThrow(
      "storage remove photos failed: HTTP 403: denied",
    );
  });
});
