import type { ESLint, Linter } from "eslint";

import type { KitRule } from "./kit-rule.ts";

import PACKAGE from "../package.json" with { type: "json" };
import { NO_BLANK_LINE_IN_IMPORT_GROUP } from "./no-blank-line-in-import-group.ts";
import { NO_DOTTED_JSDOC_PARAM } from "./no-dotted-jsdoc-param.ts";
import { PINNED_USES } from "./pinned-uses.ts";

/** The plugin's flat-config shape, with the members it always sets. */
export type KitPlugin = {
  /** Ready-made configs, each registering the plugin under `jj-kit`. */
  configs: {
    /**
     * Every rule whose `meta.docs.recommended` is `true`, turned on as an
     * error; read-only, since it's a getter.
     */
    readonly recommended: Linter.Config;
  };

  /** Identifies the plugin to ESLint, in caches and in `--print-config`. */
  meta: {
    /** The npm package's name. */
    name: string;

    /**
     * The prefix of every rule ID, `jj-kit`, which `defineConfig` uses to
     * rename `recommended`'s rules when a repo registers the plugin under
     * another key.
     */
    namespace: string;

    /** The npm package's version. */
    version: string;
  };

  /** The rules, keyed by their name without the namespace. */
  rules: KitRules;
} & ESLint.Plugin;

/** The rules, keyed by their name without the namespace. */
export type KitRules = {
  /** Reports a blank line inside an import group with no comment under it. */
  "no-blank-line-in-import-group": KitRule;

  /** Reports a dotted TSDoc `@param options.key`. */
  "no-dotted-jsdoc-param": KitRule;

  /** Reports a GitHub Actions `uses:` not pinned by full SHA and tag. */
  "pinned-uses": KitRule;
};

/** The key `recommended` registers the plugin under, and each rule's prefix. */
const NAMESPACE = "jj-kit";

/** The rules, typed as the kit's own so `recommended` can read their meta. */
const RULES: KitRules = {
  "no-blank-line-in-import-group": NO_BLANK_LINE_IN_IMPORT_GROUP,
  "no-dotted-jsdoc-param": NO_DOTTED_JSDOC_PARAM,
  "pinned-uses": PINNED_USES,
};

/**
 * The plugin, ready to register under `plugins` or to extend through
 * `configs.recommended`.
 *
 * - `recommended` is a getter, since it registers this same object, which
 *   doesn't exist yet while the literal is built: a repo that also registers
 *   the plugin by hand under `jj-kit` hands ESLint the same object twice,
 *   which flat config accepts.
 */
const PLUGIN: KitPlugin = {
  configs: {
    /**
     * Reads the `recommended` config, built once below.
     *
     * @returns the config.
     */
    get recommended(): Linter.Config {
      return RECOMMENDED;
    },
  },
  meta: {
    name: PACKAGE.name,
    namespace: NAMESPACE,
    version: PACKAGE.version,
  },
  rules: RULES,
};

/*
 * Every rule the plugin recommends, on as an error.
 *
 * - Built from `RULES`, so a new rule is on the day it's added unless
 *   its `meta.docs.recommended` says otherwise, as `pinned-uses`' does: it
 *   reads YAML, which no repo extends this config for; so does
 *   `no-blank-line-in-import-group`'s, which needs perfectionist and the
 *   repo's own `sort-imports` options.
 *
 * - No `files`, as in ESLint's own plugin docs and typescript-eslint's
 *   rules: the repo scopes it with `extends` beside its own `files`, which
 *   intersect with any `files` set here, so a fixed list would silently skip
 *   a `.vue` or `.svelte` file the repo names.
 */
const RECOMMENDED: Linter.Config = {
  name: `${NAMESPACE}/recommended`,
  plugins: { [NAMESPACE]: PLUGIN },
  rules: Object.fromEntries(
    Object.entries(RULES)
      .filter(([_name, rule]) => rule.meta.docs.recommended)
      .map(([name]): [string, Linter.RuleEntry] => [
        `${NAMESPACE}/${name}`,
        "error",
      ])
  ),
};

export type { KitRule } from "./kit-rule.ts";

export { NO_BLANK_LINE_IN_IMPORT_GROUP, NO_DOTTED_JSDOC_PARAM, PINNED_USES };

export default PLUGIN;
