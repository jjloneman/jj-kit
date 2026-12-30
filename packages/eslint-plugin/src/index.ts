import type { ESLint, Linter } from "eslint";

import type { KitRule } from "./kit-rule.ts";

import PACKAGE from "../package.json" with { type: "json" };
import { EMOJI_JOB_STEP_NAMES } from "./emoji-job-step-names.ts";
import { HEADER_COMMENT_SPACING } from "./header-comment-spacing.ts";
import { LINES_AROUND_COMMENT } from "./lines-around-comment.ts";
import { LONG_COMMENT_BLOCK } from "./long-comment-block.ts";
import { MAX_COMMENT_LENGTH } from "./max-comment-length.ts";
import { MAX_REGEX_LENGTH } from "./max-regex-length.ts";
import { MULTI_KEY_ITEM_SPACING } from "./multi-key-item-spacing.ts";
import { NO_BLANK_LINE_IN_IMPORT_GROUP } from "./no-blank-line-in-import-group.ts";
import { NO_DOTTED_JSDOC_PARAM } from "./no-dotted-jsdoc-param.ts";
import { NO_FIRST_ONLY_REPLACE } from "./no-first-only-replace.ts";
import { PINNED_USES } from "./pinned-uses.ts";
import { PREFER_OBJECT_PARAM } from "./prefer-object-param.ts";
import { TABLE_TEST_DESCRIPTION } from "./table-test-description.ts";
import { PHASE_PATTERN, TEST_PHASE_COMMENTS } from "./test-phase-comments.ts";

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
  /** Reports a GitHub Actions job's or step's `name` with no leading emoji. */
  "emoji-job-step-names": KitRule;

  /** Reports a header right above a first import, re-export or declaration. */
  "header-comment-spacing": KitRule;

  /** Reports a comment with no blank line above it, unless it opens a value. */
  "lines-around-comment": KitRule;

  /** Reports a comment of three lines or more written as stacked `//`. */
  "long-comment-block": KitRule;

  /** Reports a comment that runs past the column limit. */
  "max-comment-length": KitRule;

  /** Reports a regex that runs past the column limit. */
  "max-regex-length": KitRule;

  /** Reports a multi-key YAML list item with no blank line beside it. */
  "multi-key-item-spacing": KitRule;

  /** Reports a blank line inside an import group with no comment under it. */
  "no-blank-line-in-import-group": KitRule;

  /** Reports a dotted TSDoc `@param options.key`. */
  "no-dotted-jsdoc-param": KitRule;

  /** Reports a `.replace` that changes only the first of what it escapes. */
  "no-first-only-replace": KitRule;

  /** Reports a GitHub Actions `uses:` not pinned by full SHA and tag. */
  "pinned-uses": KitRule;

  /** Reports a named function with two or more parameters. */
  "prefer-object-param": KitRule;

  /** Reports a table test not named by its rows' `description`. */
  "table-test-description": KitRule;

  /** Reports a test with no Given, When or Then comment. */
  "test-phase-comments": KitRule;
};

/** The key `recommended` registers the plugin under, and each rule's prefix. */
const NAMESPACE = "jj-kit";

/** The rules, typed as the kit's own so `recommended` can read their meta. */
const RULES: KitRules = {
  "emoji-job-step-names": EMOJI_JOB_STEP_NAMES,
  "header-comment-spacing": HEADER_COMMENT_SPACING,
  "lines-around-comment": LINES_AROUND_COMMENT,
  "long-comment-block": LONG_COMMENT_BLOCK,
  "max-comment-length": MAX_COMMENT_LENGTH,
  "max-regex-length": MAX_REGEX_LENGTH,
  "multi-key-item-spacing": MULTI_KEY_ITEM_SPACING,
  "no-blank-line-in-import-group": NO_BLANK_LINE_IN_IMPORT_GROUP,
  "no-dotted-jsdoc-param": NO_DOTTED_JSDOC_PARAM,
  "no-first-only-replace": NO_FIRST_ONLY_REPLACE,
  "pinned-uses": PINNED_USES,
  "prefer-object-param": PREFER_OBJECT_PARAM,
  "table-test-description": TABLE_TEST_DESCRIPTION,
  "test-phase-comments": TEST_PHASE_COMMENTS,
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
 *   its `meta.docs.recommended` says otherwise, as each YAML rule's does:
 *   a repo extends this config for JavaScript and TypeScript, not YAML; so
 *   does `no-blank-line-in-import-group`'s, which needs perfectionist and the
 *   repo's own `sort-imports` options, and `table-test-description`'s and
 *   `test-phase-comments`', since only the repo knows which files are tests.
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

export {
  EMOJI_JOB_STEP_NAMES,
  HEADER_COMMENT_SPACING,
  LINES_AROUND_COMMENT,
  LONG_COMMENT_BLOCK,
  MAX_COMMENT_LENGTH,
  MAX_REGEX_LENGTH,
  MULTI_KEY_ITEM_SPACING,
  NO_BLANK_LINE_IN_IMPORT_GROUP,
  NO_DOTTED_JSDOC_PARAM,
  NO_FIRST_ONLY_REPLACE,
  PHASE_PATTERN,
  PINNED_USES,
  PREFER_OBJECT_PARAM,
  TABLE_TEST_DESCRIPTION,
  TEST_PHASE_COMMENTS,
};

export default PLUGIN;
