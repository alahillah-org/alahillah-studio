// TEMPORARY (P1-01 acceptance criterion 1), reverted in the next commit. It fails only in CI:
// the pre-push hook runs this suite and refuses to push a test that fails locally.
import { expect, it } from "vitest";

it("temporary failing unit test (P1-01 CI demo)", () => {
  expect(process.env["CI"], "this test fails whenever CI is set").toBeUndefined();
});
