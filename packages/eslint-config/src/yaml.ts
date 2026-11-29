import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import ymlPlugin from "eslint-plugin-yml";

import type { ConfigWithExtends } from "./config.ts";
import type { GithubYamlKeys } from "./github-yaml.ts";

import { githubYamlOrder } from "./github-yaml.ts";

/** GitHub's YAML: workflows, issue forms, and an action's `action.yml`. */
const GITHUB_YAML_FILES: string[] = [
  ".github/**/*.{yml,yaml}",
  "action.{yml,yaml}",
  "actions/*/action.{yml,yaml}",
];

/**
 * Builds the YAML configs: keys alphabetized, then GitHub's YAML with a few
 * keys pinned first or last and every `uses:` pinned.
 *
 * @param githubYamlKeys - the GitHub YAML pins a repo changes, by mapping.
 * @returns the configs, in the order they apply.
 */
export function yamlConfigs(
  githubYamlKeys: GithubYamlKeys
): ConfigWithExtends[] {
  return [
    // YAML keys stay alphabetized too; `flat/prettier` defers formatting to
    // Prettier.
    {
      extends: [
        ymlPlugin.configs["flat/recommended"],
        ymlPlugin.configs["flat/prettier"],
      ],
      files: ["**/*.yaml", "**/*.yml"],
      name: "jj-kit-eslint-config/yaml",
      rules: {
        "yml/sort-keys": ["error", "asc", { caseSensitive: false }],
      },
    },

    /*
     * GitHub's YAML stays alphabetized too, except a few keys pinned first or
     * last, each for a reason the record gives key by key: identity first,
     * then the conditions that decide whether it runs, and the long block
     * last, so nothing hides beneath it.
     *
     * - See docs/decisions/github-yaml-order.md, "How GitHub YAML keys are
     *   ordered", in jj-kit:
     *   https://github.com/jjloneman/jj-kit/blob/main/docs/decisions/github-yaml-order.md
     *
     * - A repo changes a mapping's pins with `githubYamlKeys`; the mappings it
     *   doesn't name keep the kit's.
     */
    {
      files: GITHUB_YAML_FILES,
      name: "jj-kit-eslint-config/github-yaml",
      plugins: { "jj-kit": kitPlugin },
      rules: {
        // Every `uses:` is a local path or a full-SHA pin with its tag, so an
        // upstream can't move a tag under the repo's actions or workflows.
        "jj-kit/pinned-uses": "error",

        "yml/sort-keys": ["error", ...githubYamlOrder(githubYamlKeys)],
      },
    },
  ];
}
