import { Linter as ESLintLinter, type Linter } from "eslint";
import { defineConfig } from "eslint/config";
import { describe, expect, test } from "vitest";

import PACKAGE from "../package.json" with { type: "json" };
import KIT_PLUGIN, {
  EMOJI_JOB_STEP_NAMES,
  HEADER_COMMENT_SPACING,
  type KitRules,
  LONG_COMMENT_BLOCK,
  MAX_COMMENT_LENGTH,
  MAX_REGEX_LENGTH,
  MULTI_KEY_ITEM_SPACING,
  NO_BLANK_LINE_IN_IMPORT_GROUP,
  NO_DOTTED_JSDOC_PARAM,
  NO_FIRST_ONLY_REPLACE,
  PINNED_USES,
  PREFER_OBJECT_PARAM,
  TABLE_TEST_DESCRIPTION,
  TEST_PHASE_COMMENTS,
} from "./index.ts";

/** A doc block with one dotted `@param`, the rule's one report. */
const DOTTED_SOURCE = [
  "/**",
  " * Formats a label.",
  " *",
  " * @param options.prefix - the text before the label.",
  " */",
  "function label(options) {",
  "  return options.prefix;",
  "}",
].join("\n");

/** Lints flat-config source with no config file of its own. */
const LINTER = new ESLintLinter({ configType: "flat" });

/**
 * Lints {@link DOTTED_SOURCE} under a flat config, as a file named
 * `label.js` unless told otherwise, one of the files ESLint lints when no
 * config names any.
 *
 * @returns the rule IDs it reports, in order.
 */
function reportedRuleIds({
  config,
  filename = "label.js",
}: {
  /** The config array to lint with. */
  config: Linter.Config[];

  /** The linted file's name, which decides the configs that apply. */
  filename?: string;
}): (null | string)[] {
  return LINTER.verify(DOTTED_SOURCE, config, filename).map(
    ({ ruleId }) => ruleId
  );
}

describe("jj-kit-eslint-plugin", () => {
  test("names itself after the package, under the jj-kit namespace", () => {
    // Given - the plugin's default export

    // When - its meta is read
    const { meta } = KIT_PLUGIN;

    // Then - it matches the package and the namespace
    expect(meta).toEqual({
      name: "@jjloneman/jj-kit-eslint-plugin",
      namespace: "jj-kit",
      version: PACKAGE.version,
    });
  });

  test("exports the rule by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object, so either registration runs the same rule
    expect(NO_DOTTED_JSDOC_PARAM).toBe(
      KIT_PLUGIN.rules["no-dotted-jsdoc-param"]
    );
  });

  test("reports a dotted @param under recommended", () => {
    // Given - a config that only extends recommended
    const config = [KIT_PLUGIN.configs.recommended];

    // When - a dotted @param is linted
    const ruleIds = reportedRuleIds({ config });

    // Then - the rule reports it under the jj-kit namespace
    expect(ruleIds).toEqual(["jj-kit/no-dotted-jsdoc-param"]);
  });

  test("accepts recommended beside a hand registration under jj-kit", () => {
    // Given - the same plugin object registered twice under one key
    const config = [
      { plugins: { "jj-kit": KIT_PLUGIN } },
      KIT_PLUGIN.configs.recommended,
    ];

    // When - a dotted @param is linted
    const ruleIds = reportedRuleIds({ config });

    // Then - ESLint accepts it and reports once
    expect(ruleIds).toEqual(["jj-kit/no-dotted-jsdoc-param"]);
  });

  test("turns every recommended rule on in recommended", () => {
    // Given - the rules whose meta recommends them
    const kitRules: KitRules = KIT_PLUGIN.rules;

    const ruleIds = Object.entries(kitRules)
      .filter(([_name, rule]) => rule.meta.docs.recommended)
      .map(([name]) => `jj-kit/${name}`);

    // When - recommended's rules are read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - each is on as an error, and no other rule is
    expect(rules).toEqual(
      Object.fromEntries(ruleIds.map((ruleId) => [ruleId, "error"]))
    );
  });

  test("leaves pinned-uses, a YAML rule, out of recommended", () => {
    // Given - the plugin's recommended config

    // When - its rules are read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - the YAML rule isn't on, so a JavaScript-only extend stays valid
    expect(rules).not.toHaveProperty("jj-kit/pinned-uses");
  });

  test("exports header-comment-spacing by name, on in recommended", () => {
    // Given - the named export and the plugin's recommended config

    // When - it's compared with the plugin's rule and recommended is read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - it's the plugin's object, and on, since it needs no other plugin
    expect(HEADER_COMMENT_SPACING).toBe(
      KIT_PLUGIN.rules["header-comment-spacing"]
    );

    expect(rules).toHaveProperty("jj-kit/header-comment-spacing", "error");
  });

  test("exports long-comment-block by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object
    expect(LONG_COMMENT_BLOCK).toBe(KIT_PLUGIN.rules["long-comment-block"]);
  });

  test("exports max-comment-length by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object
    expect(MAX_COMMENT_LENGTH).toBe(KIT_PLUGIN.rules["max-comment-length"]);
  });

  test("exports max-regex-length by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object
    expect(MAX_REGEX_LENGTH).toBe(KIT_PLUGIN.rules["max-regex-length"]);
  });

  test("exports no-first-only-replace by name, on in recommended", () => {
    // Given - the named export and the plugin's recommended config

    // When - it's compared with the plugin's rule and recommended is read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - it's the plugin's object, reads JavaScript only, and is on
    expect(NO_FIRST_ONLY_REPLACE).toBe(
      KIT_PLUGIN.rules["no-first-only-replace"]
    );

    expect(NO_FIRST_ONLY_REPLACE.meta.languages).toEqual(["js/js"]);
    expect(rules).toHaveProperty("jj-kit/no-first-only-replace", "error");
  });

  test("exports prefer-object-param by name, on in recommended", () => {
    // Given - the named export and the plugin's recommended config

    // When - it's compared with the plugin's rule and recommended is read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - it's the plugin's object, reads JavaScript only, and is on
    expect(PREFER_OBJECT_PARAM).toBe(KIT_PLUGIN.rules["prefer-object-param"]);
    expect(PREFER_OBJECT_PARAM.meta.languages).toEqual(["js/js"]);
    expect(rules).toHaveProperty("jj-kit/prefer-object-param", "error");
  });

  test("exports pinned-uses by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object
    expect(PINNED_USES).toBe(KIT_PLUGIN.rules["pinned-uses"]);
  });

  test.each([
    {
      description: "emoji-job-step-names",
      name: "emoji-job-step-names",
      rule: EMOJI_JOB_STEP_NAMES,
    },
    {
      description: "multi-key-item-spacing",
      name: "multi-key-item-spacing",
      rule: MULTI_KEY_ITEM_SPACING,
    },
  ] as const)(
    "exports $description by name, YAML-only and off by default",
    ({ name, rule }) => {
      // Given - the named export

      // When - it's compared with the plugin's rule and recommended is read
      const { rules } = KIT_PLUGIN.configs.recommended;

      // Then - it's the plugin's object, reads YAML only, and recommended
      // leaves it out
      expect(rule).toBe(KIT_PLUGIN.rules[name]);
      expect(rule.meta.languages).toEqual(["yml/yaml"]);
      expect(rules).not.toHaveProperty(`jj-kit/${name}`);
    }
  );

  test("leaves no-blank-line-in-import-group out of recommended", () => {
    // Given - the plugin's recommended config

    // When - its rules are read
    const { rules } = KIT_PLUGIN.configs.recommended;

    // Then - it's off, since it needs perfectionist and sort-imports' options
    expect(rules).not.toHaveProperty("jj-kit/no-blank-line-in-import-group");
  });

  test("exports no-blank-line-in-import-group by name as the same object", () => {
    // Given - the named export and the plugin's rule

    // When - they're compared

    // Then - they're one object
    expect(NO_BLANK_LINE_IN_IMPORT_GROUP).toBe(
      KIT_PLUGIN.rules["no-blank-line-in-import-group"]
    );
  });

  test.each([
    { description: "table-test-description", rule: TABLE_TEST_DESCRIPTION },
    { description: "test-phase-comments", rule: TEST_PHASE_COMMENTS },
  ] as const)(
    "exports $description by name, off in recommended",
    ({ description: name, rule }) => {
      // Given - the named export

      // When - it's compared with the plugin's rule and recommended is read
      const { rules } = KIT_PLUGIN.configs.recommended;

      // Then - it's the plugin's object, reads JavaScript only, and recommended
      // leaves it out, since it can't tell which files are tests
      expect(rule).toBe(KIT_PLUGIN.rules[name]);
      expect(rule.meta.languages).toEqual(["js/js"]);
      expect(rules).not.toHaveProperty(`jj-kit/${name}`);
    }
  );

  test("lints whatever files the repo extends recommended for", () => {
    // Given - a repo that extends recommended for `.vue` files only
    const config = defineConfig({
      extends: [KIT_PLUGIN.configs.recommended],
      files: ["**/*.vue"],
    });

    // When - a `.vue` file holding a dotted @param is linted
    const ruleIds = reportedRuleIds({ config, filename: "Label.vue" });

    // Then - recommended sets no `files` of its own to intersect with
    expect(ruleIds).toEqual(["jj-kit/no-dotted-jsdoc-param"]);
  });

  test("declares that no-dotted-jsdoc-param lints JavaScript only", () => {
    // Given - the rule's meta

    // When - its languages are read
    const { languages } = NO_DOTTED_JSDOC_PARAM.meta;

    // Then - ESLint refuses it, with a config error, on any other language
    expect(languages).toEqual(["js/js"]);
  });

  test("declares that header-comment-spacing lints JavaScript only", () => {
    // Given - the rule's meta

    // When - its languages are read
    const { languages } = HEADER_COMMENT_SPACING.meta;

    // Then - ESLint refuses it, with a config error, on any other language
    expect(languages).toEqual(["js/js"]);
  });

  test("declares that long-comment-block lints JavaScript only", () => {
    // Given - the rule's meta

    // When - its languages are read
    const { languages } = LONG_COMMENT_BLOCK.meta;

    // Then - ESLint refuses it, with a config error, on any other language
    expect(languages).toEqual(["js/js"]);
  });

  test("declares that max-comment-length lints JavaScript, JSONC and YAML", () => {
    // Given - the rule's meta

    // When - its languages are read
    const { languages } = MAX_COMMENT_LENGTH.meta;

    // Then - ESLint refuses it, with a config error, on any other language
    expect(languages).toEqual(["js/js", "jsonc/x", "yml/yaml"]);
  });

  test("declares that max-regex-length lints JavaScript only", () => {
    // Given - the rule's meta

    // When - its languages are read
    const { languages } = MAX_REGEX_LENGTH.meta;

    // Then - ESLint refuses it, with a config error, on any other language
    expect(languages).toEqual(["js/js"]);
  });

  test("types recommended as read-only, since it's a getter", () => {
    // Given - the plugin's configs
    const { configs } = KIT_PLUGIN;

    // When - recommended is assigned

    // Then - the typecheck rejects it, and the runtime throws
    expect(() => {
      // @ts-expect-error -- `recommended` is a getter with no setter.
      configs.recommended = {};
    }).toThrow(TypeError);
  });

  test("renames recommended's rules under another key", () => {
    // Given - a repo that registers the plugin as `docs` and extends its
    // recommended config by string
    const config = defineConfig({
      extends: ["docs/recommended"],
      plugins: { docs: KIT_PLUGIN },
    });

    // When - a dotted @param is linted
    const ruleIds = reportedRuleIds({ config });

    // Then - `meta.namespace` lets defineConfig rename the rule to the key
    expect(ruleIds).toEqual(["docs/no-dotted-jsdoc-param"]);
  });

  test("still registers jj-kit when extended under another key", () => {
    // Given - a repo with another plugin already under `jj-kit`, which
    // registers this one as `docs` and extends its recommended config
    const config = defineConfig(
      { plugins: { "jj-kit": { rules: {} } } },
      { extends: ["docs/recommended"], plugins: { docs: KIT_PLUGIN } }
    );

    // When - a file is linted

    // Then - recommended's own `jj-kit` registration clashes with the repo's
    expect(() => reportedRuleIds({ config })).toThrow(
      'Cannot redefine plugin "jj-kit"'
    );
  });
});
