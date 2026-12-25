import { defineConfig, type ViteUserConfig } from "vitest/config";

/*
 * Each test gets longer than Vitest's 5-second default.
 *
 * - Some run the real Vitest, with coverage, over a scratch repo.
 */
const CONFIG: ViteUserConfig = defineConfig({ test: { testTimeout: 60_000 } });

export default CONFIG;
