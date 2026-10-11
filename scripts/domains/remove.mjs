// Domain onboarding: `remove` (docs/runbooks/domain-onboarding.md). A thin entry point; the code
// and its tests live in apps/router/scripts/domains.ts. Changes nothing without --apply.
//
//   Usage: see the header of apps/router/scripts/domains.ts
import { main } from "../../apps/router/scripts/domains.ts";

try {
  await main(["remove", ...process.argv.slice(2)]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
