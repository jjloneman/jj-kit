import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import {
  EXTRA_SPACING,
  NO_BLANK_LINE_IN_IMPORT_GROUP,
  sortImports,
} from "./no-blank-line-in-import-group.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as TypeScript, so `import type` and `import x = require()`
 *   read as they do in a repo's own files.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each, as TypeScript. */
const RULE_TESTER = new RuleTester({
  languageOptions: { parser: tseslint.parser },
});

/** The options the rule checks under, as `jj-kit-eslint-config` sets them. */
const IGNORE = { newlinesInside: "ignore" };

/** One report of the rule, the shape every invalid case expects. */
const BLANK_LINE = { messageId: "blankLine" };

/**
 * Joins lines into a file's source, with a final newline.
 *
 * @param lines - the file's lines.
 * @returns the source.
 */
function source(...lines: string[]): string {
  return [...lines, ""].join("\n");
}

/**
 * Gives a case the kit's options when it sets none of its own.
 *
 * @param testCase - the case.
 * @returns the case, with options.
 */
function withIgnore<Case extends RuleTester.ValidTestCase>(
  testCase: Case
): Case {
  return { ...testCase, options: testCase.options ?? [IGNORE] };
}

describe("no-blank-line-in-import-group", () => {
  test("relies on sort-imports' extra spacing report", () => {
    // Given - perfectionist's sort-imports, which the rule runs inside it

    // When - its messages are read
    const { messages } = sortImports().meta;

    // Then - the one report the rule keeps still exists, so it isn't a no-op
    expect(messages).toHaveProperty([EXTRA_SPACING]);
  });

  test("takes sort-imports' own options schema", () => {
    // Given - the rule and perfectionist's sort-imports

    // When - their schemas are compared

    // Then - they're one object, so both rules take the same options
    expect(NO_BLANK_LINE_IN_IMPORT_GROUP.meta.schema).toBe(
      sortImports().meta.schema
    );
  });
});

RULE_TESTER.run(
  "no-blank-line-in-import-group",
  NO_BLANK_LINE_IN_IMPORT_GROUP,
  {
    invalid: [
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [{ ...BLANK_LINE, column: 1, endLine: 3, line: 2 }],
        name: "a blank line above an import of the same group",
        output: source('import a from "a";', 'import b from "b";'),
      },
      {
        code: source(
          'import type { A } from "a";',
          "",
          'import type { B } from "b";'
        ),
        errors: [BLANK_LINE],
        name: "a blank line between two type imports",
        output: source(
          'import type { A } from "a";',
          'import type { B } from "b";'
        ),
      },
      {
        code: source('import "a";', "", 'import "b";'),
        errors: [BLANK_LINE],
        name: "a blank line between two side-effect imports",
        output: source('import "a";', 'import "b";'),
      },
      {
        code: source('import fs from "node:fs";', "", 'import z from "z";'),
        errors: [BLANK_LINE],
        name: "a blank line between a built-in and an external, one group",
        output: source('import fs from "node:fs";', 'import z from "z";'),
      },
      {
        code: source(
          'import a from "a";',
          "",
          "// Why b.",
          "",
          'import b from "b";'
        ),
        errors: [{ ...BLANK_LINE, line: 4 }],
        name: "a blank line under a comment",
        output: source(
          'import a from "a";',
          "",
          "// Why b.",
          'import b from "b";'
        ),
      },
      {
        code: source('import a from "a"; // A note.', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "a blank line under a trailing comment",
        output: source('import a from "a"; // A note.', 'import b from "b";'),
      },
      {
        code: source('import a from "a";', "   ", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "a line of spaces",
        output: source('import a from "a";', 'import b from "b";'),
      },
      {
        code: 'import a from "a";\r\n\r\n\r\nimport b from "b";\r\n',
        errors: [{ ...BLANK_LINE, endLine: 4, line: 2 }],
        name: "two blank CRLF lines",
        output: 'import a from "a";\r\nimport b from "b";\r\n',
      },
      {
        code: source(
          'import a from "a";',
          "",
          'import b from "b";',
          "",
          'import c from "c";'
        ),
        errors: [
          { ...BLANK_LINE, line: 2 },
          { ...BLANK_LINE, line: 4 },
        ],
        name: "two blank lines in one group",
        output: source(
          'import a from "a";',
          'import b from "b";',
          'import c from "c";'
        ),
      },
      {
        code: source('import a from "a";', "", 'import b = require("b");'),
        errors: [BLANK_LINE],
        name: "a blank line above an import-equals of the same group",
        options: [
          { ...IGNORE, groups: [["value-external", "ts-equals-import"]] },
        ],
        output: source('import a from "a";', 'import b = require("b");'),
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "a separator that sets the spacing between groups",
        options: [
          {
            ...IGNORE,
            groups: [
              "type-import",
              { newlinesBetween: 0 },
              ["value-builtin", "value-external"],
            ],
          },
        ],
        output: source('import a from "a";', 'import b from "b";'),
      },
      {
        code: source('import c from "c";', "", 'import a from "a";'),
        errors: [BLANK_LINE],
        name: "a mis-sorted pair, whose order sort-imports fixes",
        output: source('import c from "c";', 'import a from "a";'),
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "perfectionist settings without partitionByNewLine",
        output: source('import a from "a";', 'import b from "b";'),
        settings: { perfectionist: { ignoreCase: true } },
      },
      {
        code: source(
          'import a from "a";',
          "",
          '/* Why b. */ import b from "b";'
        ),
        errors: [BLANK_LINE],
        name: "a blank line above a block comment on the import's own line",
        output: source('import a from "a";', '/* Why b. */ import b from "b";'),
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "a custom group with no spacing of its own",
        options: [
          {
            ...IGNORE,
            customGroups: [{ elementNamePattern: "^[ab]$", groupName: "ab" }],
            groups: ["ab", "unknown"],
          },
        ],
        output: source('import a from "a";', 'import b from "b";'),
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: 'newlinesInside: "ignore" in settings',
        options: [],
        output: source('import a from "a";', 'import b from "b";'),
        settings: { perfectionist: { newlinesInside: "ignore" } },
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: 'a group\'s own "ignore" under the default 0',
        options: [
          {
            groups: [
              {
                group: ["value-builtin", "value-external"],
                newlinesInside: "ignore",
              },
            ],
          },
        ],
        output: source('import a from "a";', 'import b from "b";'),
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        errors: [BLANK_LINE],
        name: "newlinesInside: newlinesBetween, under newlinesBetween: ignore",
        options: [
          { newlinesBetween: "ignore", newlinesInside: "newlinesBetween" },
        ],
        output: source('import a from "a";', 'import b from "b";'),
      },
    ].map(withIgnore),
    valid: [
      {
        code: source(
          'import a from "a";',
          "",
          "// Why b.",
          'import b from "b";'
        ),
        name: "a blank line above a line comment",
      },
      {
        code: source(
          'import a from "a";',
          "",
          "/* Why b. */",
          'import b from "b";'
        ),
        name: "a blank line above a block comment",
      },
      {
        code: source(
          'import a from "a";',
          "",
          "/**",
          " * Why b,",
          "",
          " * over two paragraphs.",
          " */",
          'import b from "b";'
        ),
        name: "an empty line inside a doc comment",
      },
      {
        code: source(
          'import a from "a";',
          "",
          "// eslint-disable-next-line no-console",
          'import b from "b";'
        ),
        name: "a blank line above an ESLint directive",
      },
      {
        code: source(
          'import a from "a";',
          "",
          "",
          "// Why b.",
          'import b from "b";'
        ),
        name: "two blank lines above a comment, left to Prettier",
      },
      {
        code: source('import type { T } from "t";', "", 'import a from "a";'),
        name: "a blank line between two groups",
      },
      {
        code: source(
          'import type { T } from "t";',
          "",
          "",
          'import a from "a";'
        ),
        name: "two blank lines between groups, left to sort-imports",
      },
      {
        code: source(
          'import a from "a";',
          "const x = 1;",
          "",
          'import b from "b";',
          "export { a, b, x };"
        ),
        name: "imports split by code",
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "partitionByNewLine in the options",
        options: [{ partitionByNewLine: true }],
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "partitionByNewLine in settings",
        settings: { perfectionist: { partitionByNewLine: true } },
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "a group's own newlinesInside, left to sort-imports",
        options: [
          {
            ...IGNORE,
            groups: [
              { group: ["value-builtin", "value-external"], newlinesInside: 1 },
            ],
          },
        ],
      },
      {
        code: source('import a from "a";', "", "", 'import b from "b";'),
        name: "two blank lines in a group that asks for one, left to sort-imports",
        options: [
          {
            ...IGNORE,
            groups: [
              { group: ["value-builtin", "value-external"], newlinesInside: 1 },
            ],
          },
        ],
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "a custom group's own newlinesInside, left to sort-imports",
        options: [
          {
            ...IGNORE,
            customGroups: [
              {
                elementNamePattern: "^[ab]$",
                groupName: "ab",
                newlinesInside: 0,
              },
            ],
            groups: ["ab", "unknown"],
          },
        ],
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "the default newlinesInside, left to sort-imports",
        options: [],
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "a global newlinesInside of 1, left to sort-imports",
        options: [{ newlinesInside: 1 }],
      },
      {
        code: source('import a from "a";', "", 'import b from "b";'),
        name: "newlinesInside: newlinesBetween, left to sort-imports",
        options: [{ newlinesInside: "newlinesBetween" }],
      },
      {
        code: source('import type { T } from "t";', "", 'import a from "a";'),
        name: "a separator between groups, left to sort-imports",
        options: [
          {
            ...IGNORE,
            groups: [
              "type-import",
              { newlinesBetween: 0 },
              ["value-builtin", "value-external"],
            ],
          },
        ],
      },
    ].map(withIgnore),
  }
);
