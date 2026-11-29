import type { KeyOrder } from "./key-order.ts";

import { keyOrder } from "./key-order.ts";

/**
 * The pinned keys of each GitHub YAML mapping; a mapping not named here keeps
 * the kit's pins, and every key not pinned is alphabetized.
 */
export type GithubYamlKeys = {
  /**
   * A job, `jobs.<id>`; `name`, `needs`, `if` first and `steps` last by
   * default.
   *
   * @example `{ first: ["name", "if"] }`
   */
  job?: KeyPins | undefined;

  /**
   * An action's `runs`; `using` first and `steps` last by default.
   *
   * @example `{ first: ["using", "main"] }`
   */
  runs?: KeyPins | undefined;

  /**
   * A step, `steps[<n>]`; `name`, `id`, `if` first and `run` last by default.
   *
   * @example `{ first: ["name", "if"] }`
   */
  step?: KeyPins | undefined;

  /**
   * A workflow's, an action's or an issue form's top level; `name`,
   * `run-name`, `description`, `on` first and `jobs`, `runs`, `body` last by
   * default.
   *
   * @example `{ last: ["jobs", "runs", "body", "branding"] }`
   */
  top?: KeyPins | undefined;
};

/** One mapping's pinned keys: those first, the rest alphabetized, those last. */
export type KeyPins = {
  /** The keys pinned first, in order. */
  first?: readonly string[] | undefined;

  /** The keys pinned last, in order, such as a long `steps`. */
  last?: readonly string[] | undefined;
};

/**
 * The kit's pins, each for a reason: identity and the conditions on whether
 * the thing runs first, the long block last, so nothing hides beneath it.
 *
 * - `docs/decisions/github-yaml-order.md` in jj-kit gives each key's reason.
 */
export const DEFAULT_GITHUB_YAML_KEYS: Readonly<
  Record<keyof GithubYamlKeys, Readonly<Required<KeyPins>>>
> = {
  job: { first: ["name", "needs", "if"], last: ["steps"] },
  runs: { first: ["using"], last: ["steps"] },
  step: { first: ["name", "id", "if"], last: ["run"] },
  top: {
    first: ["name", "run-name", "description", "on"],
    last: ["jobs", "runs", "body"],
  },
};

/** Each mapping's path, as a regex source matched against a mapping's path. */
const PATH_PATTERNS: Readonly<Record<keyof GithubYamlKeys, string>> = {
  job: String.raw`^jobs(?:\.[^.[]+|\[[^\]]+\])$`,
  runs: "^runs$",
  step: String.raw`\.steps\[\d+\]$`,
  top: "^$",
};

/** The mappings, in the order their options apply; the first match wins. */
const MAPPINGS: readonly (keyof GithubYamlKeys)[] = [
  "top",
  "job",
  "step",
  "runs",
];

/**
 * Builds GitHub YAML's `yml/sort-keys` options: each mapping's pins, then
 * every other mapping alphabetized.
 *
 * - An override replaces only the pins it names: `{ step: { first } }` keeps
 *   the step's default `last`, and every other mapping its defaults.
 *
 * - A repo that wires `yml/sort-keys` itself spreads the result after the
 *   severity, since the rule's options replace the kit's rather than adding
 *   to them.
 *
 * @example `["error", ...githubYamlOrder({ step: { first: ["name", "if"] } })]`
 * @param overrides - the pins to change, by mapping; none by default.
 * @returns the rule's options, in the order they apply.
 */
export function githubYamlOrder(overrides: GithubYamlKeys = {}): KeyOrder[] {
  return [
    ...MAPPINGS.map((mapping) => {
      const defaults = DEFAULT_GITHUB_YAML_KEYS[mapping];
      const override = overrides[mapping];

      return keyOrder({
        first: override?.first ?? defaults.first,
        last: override?.last ?? defaults.last,
        pathPattern: PATH_PATTERNS[mapping],
      });
    }),
    keyOrder({ pathPattern: ".*" }),
  ];
}
