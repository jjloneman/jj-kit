import jsoncPlugin from "eslint-plugin-jsonc";

import type { ConfigWithExtends } from "./config.ts";

import { packageJsonOrder } from "./package-json.ts";

/** The `.json` files whose tools read comments, linted as JSONC. */
const JSONC_FILES: readonly string[] = [
  "**/tsconfig.json",
  "**/tsconfig.*.json",
  ".vscode/*.json",
];

/**
 * Builds the JSON configs: keys alphabetized at every level, JSONC where a
 * file's tools read comments, and `package.json` in its own order.
 *
 * @returns the configs, in the order they apply.
 */
export function jsonConfigs({
  jsoncFiles,
  packageJsonKeys,
}: {
  /** Extra `.json` globs to lint as JSONC. */
  jsoncFiles: readonly string[];

  /** The keys `package.json` opens with, in order. */
  packageJsonKeys: readonly string[];
}): ConfigWithExtends[] {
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
        "jsonc/sort-keys": [
          "error",
          ...packageJsonOrder({ keys: packageJsonKeys }),
        ],
      },
    },
  ];
}
