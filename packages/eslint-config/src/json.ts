import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import jsoncPlugin from "eslint-plugin-jsonc";

import type { ConfigWithExtends } from "./config.ts";

import { packageJsonOrder } from "./package-json.ts";

/** The `.json` files whose tools read comments, linted as JSONC. */
const JSONC_FILES: readonly string[] = [
  "**/tsconfig.json",
  "**/tsconfig.*.json",
  ".vscode/*.json",
  "okf.config.json",
];

/**
 * Builds the JSON configs: keys alphabetized at every level, JSONC where a
 * file's tools read comments, which end within 80 columns, JSON5 for `.json5`
 * files, and `package.json` in its own order.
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
     * - `tsconfig.json`, VS Code's `.vscode/*.json`, okf-tools'
     *   `okf.config.json` and any `jsoncFiles` are JSONC — their tools read
     *   comments in them — so they get the JSONC preset, which allows them.
     *
     * - A `.json5` file gets the JSON5 preset, which allows unquoted keys,
     *   single quotes and hex numbers, even under a `jsoncFiles` glob, since
     *   the JSONC preset would report them.
     *
     * - `flat/prettier` comes after the presets, so it turns off their
     *   formatting rules, JSON5's included, leaving formatting to Prettier.
     *
     * - A comment ends within 80 columns, since Prettier never wraps one,
     *   unless no wrap could fit it or it's a directive; plain JSON's
     *   `jsonc/no-comments` already reports any comment.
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
      ignores: ["**/*.json5"],
      name: "jj-kit-eslint-config/jsonc",
    },
    {
      extends: [jsoncPlugin.configs["flat/recommended-with-json5"]],
      files: ["**/*.json5"],
      name: "jj-kit-eslint-config/json5",
    },
    {
      extends: [jsoncPlugin.configs["flat/prettier"]],
      files: ["**/*.json", "**/*.jsonc", "**/*.json5"],
      name: "jj-kit-eslint-config/json-keys",
      plugins: { "jj-kit": kitPlugin },
      rules: {
        "jj-kit/max-comment-length": "error",
        "jsonc/sort-keys": ["error", "asc", { caseSensitive: false }],
      },
    },
    {
      files: ["**/package.json", "**/package.json5"],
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
