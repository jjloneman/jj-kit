import jsoncPlugin from "eslint-plugin-jsonc";

import type { KitConfig } from "./config.ts";

import { ALPHABETICAL, documentedOrder } from "./key-order.ts";

/** The `.json` files whose tools read comments, linted as JSONC. */
const JSONC_FILES: readonly string[] = [
  "**/tsconfig.json",
  "**/tsconfig.*.json",
  ".vscode/*.json",
];

/**
 * `package.json`'s key order, one `jsonc/sort-keys` option per path; the
 * first whose `pathPattern` matches an object's path wins.
 *
 * - The root opens with `name`, `version` and `description`, then every other
 *   key alphabetized.
 *
 * - `exports`, `imports` and `typesVersions` keep their order at any depth,
 *   `publishConfig.exports` included, since the first matching condition,
 *   range or pattern wins.
 *
 * - Every other object is alphabetized, `scripts` included: npm and pnpm find
 *   a `pre` or `post` hook by its name, not its place.
 *
 * - The rule never sorts arrays, so `files` negations keep working.
 */
const PACKAGE_JSON_ORDER = [
  documentedOrder({
    keys: ["name", "version", "description"],
    pathPattern: "^$",
  }),
  {
    order: { type: "ignore" },
    pathPattern: String.raw`(?:^|\.)(?:exports|imports|typesVersions)(?:$|[.[])`,
  },
  { order: ALPHABETICAL, pathPattern: ".*" },
];

/**
 * Builds the JSON configs: keys alphabetized at every level, JSONC where a
 * file's tools read comments, and `package.json` in its own order.
 *
 * @param jsoncFiles - extra `.json` globs to lint as JSONC.
 * @returns the configs, in the order they apply.
 */
export function jsonConfigs(jsoncFiles: readonly string[]): KitConfig[] {
  const jsonc = [...JSONC_FILES, ...jsoncFiles];

  return [
    /*
     * JSON keys stay alphabetized at every level, like object keys in
     * TypeScript.
     *
     * - `tsconfig.json`, VS Code's `.vscode/*.json` and any `jsoncFiles` are
     *   JSONC — their tools read comments in them — so they get the JSONC
     *   preset, which allows them.
     */
    {
      extends: [jsoncPlugin.configs["flat/recommended-with-json"]],
      files: ["**/*.json"],
      ignores: jsonc,
      name: "jj-kit-eslint-config/json",
    },
    {
      extends: [jsoncPlugin.configs["flat/recommended-with-jsonc"]],
      files: ["**/*.jsonc", ...jsonc],
      name: "jj-kit-eslint-config/jsonc",
    },
    {
      extends: [jsoncPlugin.configs["flat/prettier"]],
      files: ["**/*.json", "**/*.jsonc"],
      name: "jj-kit-eslint-config/json-keys",
      rules: {
        "jsonc/sort-keys": ["error", "asc", { caseSensitive: false }],
      },
    },
    {
      files: ["**/package.json"],
      name: "jj-kit-eslint-config/package-json",
      rules: {
        "jsonc/sort-keys": ["error", ...PACKAGE_JSON_ORDER],
      },
    },
  ];
}
