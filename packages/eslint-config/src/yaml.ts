import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import ymlPlugin from "eslint-plugin-yml";

import type { ConfigWithExtends } from "./config.ts";

import { type GithubYamlKeys, githubYamlOrder } from "./github-yaml.ts";

/** GitHub's YAML: workflows, issue forms, and an action's `action.yml`. */
const GITHUB_YAML_FILES: string[] = [
  ".github/**/*.{yml,yaml}",
  "action.{yml,yaml}",
  "actions/*/action.{yml,yaml}",
];

/**
 * Builds the YAML configs: keys alphabetized, multi-key list items spaced and
 * comments within 80 columns, then GitHub's YAML with a few keys pinned first
 * or last, every job and step named with an emoji, and every `uses:` pinned.
 *
 * @param githubYamlKeys - the GitHub YAML pins a repo changes, by mapping.
 * @returns the configs, in the order they apply.
 */
export function yamlConfigs(
  githubYamlKeys: GithubYamlKeys
): ConfigWithExtends[] {
  return [
    /*
     * YAML keys stay alphabetized too; `flat/prettier` defers formatting to
     * Prettier.
     *
     * - A list item that's a mapping with more than one key gets a blank line
     *   on each side, which Prettier keeps but never adds.
     *
     * - A comment ends within 80 columns, since Prettier never wraps one,
     *   unless no wrap could fit it, or it's a directive or a pin's tag.
     */
    {
      extends: [
        ymlPlugin.configs["flat/recommended"],
        ymlPlugin.configs["flat/prettier"],
      ],
      files: ["**/*.yaml", "**/*.yml"],
      name: "jj-kit-eslint-config/yaml",
      plugins: { "jj-kit": kitPlugin },
      rules: {
        "jj-kit/max-comment-length": "error",
        "jj-kit/multi-key-item-spacing": "error",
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
        // A job's or a named step's `name` opens with an emoji, so each stands
        // out in the Actions UI and in the PR's checks.
        "jj-kit/emoji-job-step-names": "error",

        // Every `uses:` is a local path or a full-SHA pin with its tag, so an
        // upstream can't move a tag under the repo's actions or workflows.
        "jj-kit/pinned-uses": "error",

        "yml/sort-keys": ["error", ...githubYamlOrder(githubYamlKeys)],
      },
    },
  ];
}
