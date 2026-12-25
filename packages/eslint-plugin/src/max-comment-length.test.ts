import { Linter, RuleTester } from "eslint";
import { describe, expect, test } from "vitest";

import { LONG_COMMENT_BLOCK } from "./long-comment-block.ts";
import { MAX_COMMENT_LENGTH } from "./max-comment-length.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - Espree, the default parser, is enough: the rule reads comments and lines,
 *   never the AST, so the fixtures are plain JavaScript.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Short words a line wraps between, so a filled line can always wrap. */
const WORDS = "word ".repeat(40);

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

/**
 * Builds a line of short words that ends exactly at a column, never on a
 * space.
 *
 * @returns the line.
 */
function lineTo({
  column,
  prefix,
}: {
  /** The column the line ends at. */
  column: number;

  /** The text before the words, such as `// ` or ` * `. */
  prefix: string;
}): string {
  const line = `${prefix}${WORDS}`.slice(0, column);

  return line.endsWith(" ") ? `${line.slice(0, -1)}w` : line;
}

RULE_TESTER.run("max-comment-length", MAX_COMMENT_LENGTH, {
  invalid: [
    {
      code: lineTo({ column: 81, prefix: "// " }),
      errors: [
        {
          column: 81,
          data: { column: "81", max: "80" },
          endColumn: 82,
          endLine: 1,
          line: 1,
          messageId: "tooLong",
        },
      ],
      name: "a line comment that ends at 81, underlined past 80",
      output: `${lineTo({ column: 77, prefix: "// " })}\n// wor`,
    },
    {
      code: [
        "/**",
        lineTo({ column: 80, prefix: " * " }),
        lineTo({ column: 81, prefix: " * " }),
        " */",
      ].join("\n"),
      errors: [{ line: 3, messageId: "tooLong" }],
      name: "a doc comment's line that ends at 81",
    },
    {
      code: `const value = 1; ${lineTo({ column: 64, prefix: "// " })}`,
      errors: [{ column: 81, line: 1, messageId: "tooLong" }],
      name: "a trailing comment that ends at 81",
    },
    {
      code: `const value = "${"a".repeat(80)}"; // why`,
      errors: [{ column: 99, endColumn: 105, line: 1, messageId: "tooLong" }],
      name: "a trailing comment that starts past 80, underlined whole",
    },
    {
      code: [`run(); ${lineTo({ column: 74, prefix: "/* " })}`, " */"].join(
        "\n"
      ),
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a block's first line after code",
    },
    {
      code: `// ${"word ".repeat(20)}https://example.com/${"a".repeat(80)}`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "prose that runs past 80 before a URL too long for its own line",
    },
    {
      code: `/** ${"a".repeat(77)} */`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a one-line doc comment whose word fits after a wrapped ` * `",
      output: `/**\n * ${"a".repeat(77)}\n */`,
    },
    {
      code: ["/*", lineTo({ column: 81, prefix: "" }), "*/"].join("\n"),
      errors: [{ line: 2, messageId: "tooLong" }],
      name: "a block's line with no leading star",
    },
    {
      code:
        lineTo({ column: 50, prefix: "// " }) +
        ` https://example.com/${"a".repeat(20)}`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a URL that fits on a line of its own",
      output: [
        lineTo({ column: 50, prefix: "// " }),
        `// https://example.com/${"a".repeat(20)}`,
      ].join("\n"),
    },
    {
      code:
        lineTo({ column: 60, prefix: "// " }) +
        " `a code span that fits alone`",
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a code span that fits on a line of its own",
      output: [
        lineTo({ column: 60, prefix: "// " }),
        "// `a code span that fits alone`",
      ].join("\n"),
    },
    {
      code:
        lineTo({
          column: 80,
          prefix: "// see {@link https://example.com/a | ",
        }) + "}",
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a link tag whose URL fits on a line of its own",
    },
    {
      code: lineTo({ column: 81, prefix: "// `lone backtick " }),
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a lone backtick, read as plain text",
    },
    {
      code: [
        lineTo({ column: 81, prefix: "// @ts-expect-error " }),
        "const value = 1;",
      ].join("\n"),
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a TypeScript suppression, whose reason can wrap",
    },
    {
      code: [
        lineTo({ column: 40, prefix: "/* " }),
        lineTo({ column: 82, prefix: "\u2028" }),
        "*/",
      ].join(""),
      errors: [{ line: 2, messageId: "tooLong" }],
      name: "a block line after U+2028, which ESLint counts as a break",
    },
    {
      code: `${" ".repeat(80)}//`,
      errors: [{ column: 81, line: 1, messageId: "tooLong" }],
      name: "an empty comment indented past 80",
    },
    {
      code: lineTo({ column: 61, prefix: "// " }),
      errors: [{ data: { column: "61", max: "60" }, messageId: "tooLong" }],
      name: "a comment past a max of 60",
      options: [{ max: 60 }],
      output: `${lineTo({ column: 57, prefix: "// " })}\n// wor`,
    },
  ],
  valid: [
    {
      code: lineTo({ column: 80, prefix: "// " }),
      name: "a line comment that ends at 80",
    },
    {
      code: ["/**", lineTo({ column: 80, prefix: " * " }), " */"].join("\n"),
      name: "a doc comment's line that ends at 80",
    },
    {
      code: `// https://example.com/${"a".repeat(80)}`,
      name: "a URL too long to fit on a line of its own",
    },
    {
      code: `/** ${"a".repeat(78)} */`,
      name: "a one-line doc comment whose word can't fit after ` * ` either",
    },
    {
      code: `// see https://example.com/${"a".repeat(80)} for more`,
      name: "a line holding a URL too long to fit on a line of its own",
    },
    {
      code: `/**\n * - \`${"a b ".repeat(20)}\`, and so on.\n */`,
      name: "a code span too long to fit on a line of its own",
    },
    {
      code: `const value = 1; // ${"a".repeat(78)}`,
      name: "a trailing comment whose word can't fit above its line either",
    },
    {
      code: [
        lineTo({
          column: 100,
          prefix: "// eslint-disable-next-line no-var -- ",
        }),
        "var value = 1;",
      ].join("\n"),
      name: "an eslint-disable-next-line directive",
    },
    {
      code:
        lineTo({ column: 100, prefix: "/* global alpha, bravo -- " }) + " */",
      name: "a global directive",
    },
    {
      code: lineTo({ column: 100, prefix: "// prettier-ignore -- " }),
      name: "another tool's line directive",
    },
    {
      code: lineTo({ column: 100, prefix: "// eslint-disable " }),
      name: "a line `eslint-disable`, a directive to long-comment-block too",
    },
    {
      code: `/// <reference path="${"a".repeat(30)}" /> ${WORDS}`,
      name: "a triple-slash line",
    },
    {
      code: `#!/usr/bin/env node ${WORDS}`,
      name: "a shebang",
    },
    {
      code: `const value = "${"a".repeat(80)}";`,
      name: "code past 80 with no comment",
    },
    {
      code: `/* why */ const value = "${"a".repeat(80)}";`,
      name: "code past 80 after a short comment",
    },
    {
      code: [
        "const view = (",
        "  <div>",
        `    {${lineTo({ column: 72, prefix: "/* " })} */}`,
        "  </div>",
        ");",
      ].join("\n"),
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      name: "a JSX comment that ends at 80, measured without its brace",
    },
    {
      code: `${lineTo({ column: 80, prefix: "// " })}\r\nconst value = 1;\r\n`,
      name: "a comment that ends at 80 before a CRLF",
    },
    {
      code: `\uFEFF${lineTo({ column: 80, prefix: "// " })}`,
      name: "a comment that ends at 80 after a BOM",
    },
    {
      code: `\t${lineTo({ column: 79, prefix: "// " })}`,
      name: "a comment after a tab, which counts as one column",
    },
    {
      code: `// 🙂 ${lineTo({ column: 75, prefix: "" })}`,
      name: "an emoji, which counts as one column",
    },
    { code: "//\n/**/\n/** */", name: "empty comments" },
    {
      code: lineTo({ column: 100, prefix: "// " }),
      name: "a comment within a max of 100",
      options: [{ max: 100 }],
    },
  ],
});

describe("max-comment-length beside long-comment-block", () => {
  test("leaves nothing to report after long-comment-block's fix", () => {
    // Given - three stacked lines that each end at 80
    const code = [
      lineTo({ column: 80, prefix: "// " }),
      lineTo({ column: 80, prefix: "// " }),
      lineTo({ column: 80, prefix: "// " }),
    ];

    const linter = new Linter();

    const config = {
      plugins: {
        kit: {
          rules: {
            "long-comment-block": LONG_COMMENT_BLOCK,
            "max-comment-length": MAX_COMMENT_LENGTH,
          },
        },
      },
      rules: {
        "kit/long-comment-block": "error",
        "kit/max-comment-length": "error",
      },
    } satisfies Linter.Config;

    // When - long-comment-block folds them into a starred block
    const { messages, output } = linter.verifyAndFix(code.join("\n"), config);

    // Then - the block keeps each line's width, so nothing is left to report
    expect(output.startsWith("/*\n")).toBe(true);
    expect(messages).toStrictEqual([]);
  });
});
