import { MODULES } from "@alahillah/modules";
import { describe, expect, it } from "vitest";
import { REQUEST_STATUSES } from "./schemas.ts";
import { nextStatuses, REQUEST_TYPE_MODULE, requestTransitions } from "./transitions.ts";

describe("request transitions from the module registry", () => {
  it("uses exactly the request statuses of the registry's modules", () => {
    for (const module of Object.values(REQUEST_TYPE_MODULE)) {
      expect([...MODULES[module].statuses].sort()).toEqual([...REQUEST_STATUSES].sort());
    }
  });

  it("matches the transitions seeded in the database (also checked live by test:db)", () => {
    // Same rows, same order as public.request_status_transitions() and 18-set-request-status.test.sql.
    expect(requestTransitions()).toEqual([
      { type: "enquiry", from: "contacted", to: "cancelled" },
      { type: "enquiry", from: "contacted", to: "completed" },
      { type: "enquiry", from: "new", to: "cancelled" },
      { type: "enquiry", from: "new", to: "contacted" },
      { type: "quote", from: "contacted", to: "cancelled" },
      { type: "quote", from: "contacted", to: "completed" },
      { type: "quote", from: "new", to: "cancelled" },
      { type: "quote", from: "new", to: "contacted" },
    ]);
  });

  it("lists the next statuses, and none for a final one", () => {
    expect(nextStatuses("quote", "new")).toEqual(["cancelled", "contacted"]);
    expect(nextStatuses("enquiry", "completed")).toEqual([]);
  });
});
