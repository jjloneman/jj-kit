import { defineConfig, type UserConfig } from "tsdown";

/*
 * ESM only, for Node 26: Vitest loads a config with `import()`.
 *
 * - `non-empty-reporter` is an entry of its own, since Vitest loads it by its
 *   file's path, which `src/index.ts` finds beside itself.
 *
 * - Declaration maps point at the shipped `src/`, so go-to-definition lands
 *   on the TypeScript source.
 */
const CONFIG: UserConfig = defineConfig({
  dts: { sourcemap: true },
  entry: ["src/index.ts", "src/non-empty-reporter.ts"],

  // `"type": "module"` already makes `.js` ESM, the name `exports` uses.
  fixedExtension: false,
  format: "esm",
  platform: "node",
  target: "node26",
});

export default CONFIG;
