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

      /** The rule's docs page, built by {@link ruleDocsUrl}. */
      url: string;
    };
  } & Rule.RuleMetaData;
} & Rule.RuleModule;

/** Where every rule's docs page lives on GitHub, on the default branch. */
const RULE_DOCS_BASE =
  "https://github.com/jjloneman/jj-kit/blob/main/packages/eslint-plugin/docs/rules";

/**
 * Builds a rule's `meta.docs.url`, its page under the plugin's `docs/rules/`.
 *
 * @param name - the rule's name without the namespace, such as `pinned-uses`.
 * @returns the page's URL, ending in `docs/rules/<name>.md`.
 */
export function ruleDocsUrl(name: string): string {
  return `${RULE_DOCS_BASE}/${name}.md`;
}
