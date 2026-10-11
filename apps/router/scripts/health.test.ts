import { describe, expect, it } from "vitest";
import { evaluate, fetchRows, MIN_REQUESTS, variables, type Row } from "./health.ts";

const row = (status: string, requests: number): Row => ({
  sum: { requests, errors: status === "success" ? 0 : requests },
  dimensions: { status },
});

describe("router error rate", () => {
  it("is healthy with only successes and client disconnects", () => {
    expect(evaluate([row("success", 900), row("clientDisconnected", 100)])).toMatchObject({
      requests: 1000,
      failed: 0,
      healthy: true,
    });
  });

  it("fails above 2 % uncaught exceptions or exceeded resources", () => {
    const result = evaluate([
      row("success", 950),
      row("scriptThrewException", 30),
      row("exceededResources", 20),
    ]);
    expect(result).toMatchObject({ requests: 1000, failed: 50, rate: 0.05, healthy: false });
    expect(result.byStatus).toEqual({
      success: 950,
      scriptThrewException: 30,
      exceededResources: 20,
    });
    expect(evaluate([row("success", 980), row("internalError", 20)]).healthy).toBe(true);
  });

  it("says nothing about too little traffic", () => {
    expect(evaluate([row("scriptThrewException", MIN_REQUESTS - 1)]).healthy).toBe(true);
    expect(evaluate([]).healthy).toBe(true);
  });

  it("asks for the last hour of one Worker", () => {
    expect(variables("acc", "alahillah-router", new Date("2026-10-11T12:00:00Z"))).toEqual({
      account: "acc",
      script: "alahillah-router",
      start: "2026-10-11T11:00:00.000Z",
      end: "2026-10-11T12:00:00.000Z",
    });
  });

  it("reads the rows, and turns a GraphQL error into a failure without the token", async () => {
    const vars = variables("acc", "r", new Date("2026-10-11T12:00:00Z"));
    const rows = [row("success", 1)];
    const ok = async () =>
      new Response(
        JSON.stringify({ data: { viewer: { accounts: [{ workersInvocationsAdaptive: rows }] } } }),
      );
    expect(await fetchRows(ok, "secret-token", vars)).toEqual(rows);
    const denied = async () =>
      new Response(JSON.stringify({ data: null, errors: [{ message: "not authorized" }] }));
    const error = await fetchRows(denied, "secret-token", vars).catch((e: unknown) => e);
    expect(String(error)).toContain("not authorized");
    expect(String(error)).not.toContain("secret-token");
  });
});
