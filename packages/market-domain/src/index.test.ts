import { describe, expect, it } from "vitest";
import { MARKET_APPS, marketAppSchema } from "./index.ts";

describe("@alahillah/market-domain", () => {
  it("lists the two marketplace apps", () => {
    expect(MARKET_APPS).toEqual(["market", "partners"]);
  });

  it("accepts only a known app name", () => {
    expect(marketAppSchema.parse("partners")).toBe("partners");
    expect(marketAppSchema.safeParse("portal").success).toBe(false);
  });
});
