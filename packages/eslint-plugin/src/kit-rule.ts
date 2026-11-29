import type { Rule } from "eslint";

/**
 * A rule the kit ships, with the `meta` ESLint leaves optional always set.
 *
 * - `docs.recommended` decides whether the plugin's `recommended` config turns
 *   the rule on, so every rule says so outright.
 */
export type KitRule = {
  /** The rule's metadata, always present. */
  meta: {
    /** What the rule reports, and whether `recommended` includes it. */
    docs: {
      /** The rule's one-line summary. */
      description: string;

      /** Whether the plugin's `recommended` config turns the rule on. */
      recommended: boolean;

      /** The rule's section of the plugin's README. */
      url: string;
    };
  } & Rule.RuleMetaData;
} & Rule.RuleModule;
