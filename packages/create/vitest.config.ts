import { defineConfig, type ViteUserConfig } from "vitest/config";

/**
 * How long a test may take, in milliseconds: 5 minutes, over Vitest's 5-second
 * default.
 *
 * - The slowest lints, typechecks, tests and builds a whole new repo, which
 *   took about 12 seconds on a quiet Mac as of 2027-01-01.
 */
const TEST_TIMEOUT_MS = 300_000;

const CONFIG: ViteUserConfig = defineConfig({
  test: { testTimeout: TEST_TIMEOUT_MS },
});

export default CONFIG;
