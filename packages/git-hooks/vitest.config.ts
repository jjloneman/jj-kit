import type { ViteUserConfig } from "vitest/config";

import { defineConfig } from "vitest/config";

/*
 * Each test gets longer than Vitest's 5-second default.
 *
 * - They run real git, ESLint and Prettier in scratch repos, a second or more
 *   per run under a full workspace's load.
 */
const CONFIG: ViteUserConfig = defineConfig({ test: { testTimeout: 60_000 } });

export default CONFIG;
