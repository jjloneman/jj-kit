import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import ymlPlugin from "eslint-plugin-yml";

import type { ConfigWithExtends } from "./config.ts";

import { documentedOrder } from "./key-order.ts";

/** GitHub's YAML: workflows, issue forms, and an action's `action.yml`. */
const GITHUB_YAML_FILES: string[] = [
  ".github/**/*.{yml,yaml}",
  "action.{yml,yaml}",
  "actions/*/action.{yml,yaml}",
];

/**
 * Builds the YAML configs: keys alphabetized, then GitHub's YAML in its
 * documented order with every `uses:` pinned.
 *
 * @returns the configs, in the order they apply.
 */
export function yamlConfigs(): ConfigWithExtends[] {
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
     * GitHub's YAML files read in their documented order instead: a workflow
     * opens with `name` and `on`, a step with `name` and `uses`, and an issue
     * form with `name`, `description`, `title`, and `labels`.
     *
     * - Each mapping lists its well-known keys first, in that order; any
     *   other key follows, alphabetized.
     *
     * - The first `pathPattern` matching a mapping's path wins, so the
     *   alphabetical fallback comes last.
     */
    {
      files: GITHUB_YAML_FILES,
      name: "jj-kit-eslint-config/github-yaml",
      plugins: { "jj-kit": kitPlugin },
      rules: {
        // Every `uses:` is a local path or a full-SHA pin with its tag, so an
        // upstream can't move a tag under the repo's actions or workflows.
        "jj-kit/pinned-uses": "error",

        "yml/sort-keys": [
          "error",

          // A workflow's or an action's top level.
          documentedOrder({
            keys: [
              "name",
              "description",
              "title",
              "labels",
              "on",
              "inputs",
              "outputs",
              "concurrency",
              "permissions",
              "env",
              "defaults",
              "jobs",
              "runs",
            ],
            pathPattern: "^$",
          }),
          documentedOrder({
            keys: [
              "name",
              "if",
              "needs",
              "runs-on",
              "permissions",
              "strategy",
              "outputs",
              "env",
              "steps",
            ],
            pathPattern: String.raw`^jobs(?:\.[^.[]+|\[[^\]]+\])$`,
          }),
          documentedOrder({
            keys: ["name", "id", "if", "uses", "with", "env", "shell", "run"],
            pathPattern: String.raw`\.steps\[\d+\]$`,
          }),
          documentedOrder({ keys: ["using", "steps"], pathPattern: "^runs$" }),
          documentedOrder({
            keys: ["cron", "timezone"],
            pathPattern: String.raw`^on\.schedule\[\d+\]$`,
          }),
          documentedOrder({ keys: [], pathPattern: ".*" }),
        ],
      },
    },
  ];
}
