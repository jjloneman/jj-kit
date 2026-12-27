import { defineConfig, type UserConfig } from "tsdown";

/*
 * ESM only, for Node 26, with one entry per command plus the library.
 *
 * - Declarations come from tsc, not Oxc, as the kit's other packages build
 *   them.
 *
 * - Declaration maps point at the shipped `src/`, so go-to-definition lands
 *   on the TypeScript source.
 */
const CONFIG: UserConfig = defineConfig({
  dts: { generator: "tsc", sourcemap: true },
  entry: [
    "src/index.ts",
    "src/commit-msg.ts",
    "src/pre-commit.ts",
    "src/pre-push.ts",
  ],

  // `"type": "module"` already makes `.js` ESM, the name `bin` uses.
  fixedExtension: false,
  format: "esm",
  platform: "node",
  target: "node26",
});

export default CONFIG;
