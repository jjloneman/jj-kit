import { defineConfig, type ViteUserConfig } from "vitest/config";

import { TEST_TIMEOUT_MS } from "./test/timeouts.ts";

/*
 * Each test gets longer than Vitest's 5-second default.
 *
 * - Many run real git in scratch repos, which a busy machine slows.
 */
const CONFIG: ViteUserConfig = defineConfig({
  test: { testTimeout: TEST_TIMEOUT_MS },
});

export default CONFIG;
