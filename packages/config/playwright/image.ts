// The pinned browser for every e2e run and every screenshot baseline (docs/testing.md).
//
// The tag must match the installed @playwright/test version: image.test.ts fails when they drift,
// for example after a Dependabot bump. To upgrade, bump the catalog version, then:
//   docker pull --platform linux/amd64 mcr.microsoft.com/playwright:v<version>-noble
//   docker image inspect --format '{{index .RepoDigests 0}}' mcr.microsoft.com/playwright:v<version>-noble
// and paste the version and digest below. Re-run `pnpm e2e:update` and review every baseline diff.
export const PLAYWRIGHT_VERSION = "1.63.0";

export const PLAYWRIGHT_IMAGE =
  `mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble` +
  "@sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27";

// The GitHub runners are amd64. Laptops use the same platform (emulated on Apple Silicon), so
// every machine renders with the same Chromium build. E2E_DOCKER_PLATFORM overrides it.
export const DOCKER_PLATFORM = "linux/amd64";
