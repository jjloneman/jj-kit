import { Linter, RuleTester } from "eslint";
import path from "node:path";
import * as prettier from "prettier";
import { describe, expect, test } from "vitest";

import KIT_PLUGIN from "./index.ts";
import { MAX_COMMENT_LENGTH } from "./max-comment-length.ts";

/*
 * Runs `max-comment-length`'s fix over each comment it wraps and each it must
 * leave alone.
 *
 * - RuleTester calls `describe` and `it` itself, so hand it Vitest's; it fails
 *   a case with no `output` when the rule changes the code.
 *
 * - The wrapped cases then run through the kit's other comment rules and
 *   Prettier, so the fix can't trade one report for another.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** One comment the fix wraps. */
type WrappedCase = {
  /** The code, whose one comment runs past the limit. */
  code: string;

  /** Names the case, for the test's title. */
  description: string;

  /** The code once fixed. */
  output: string;
};

/** Text exactly as wide as a line has room for after ` * ` or `// `. */
const FULL = `${"word ".repeat(15)}ab`;

/** A statement for a comment to sit above. */
const CODE = "run();";

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

/** The comments the fix wraps. */
const WRAPPED: readonly WrappedCase[] = [
  {
    code: `/** ${FULL} more. */\n${CODE}\n`,
    description: "a one-line doc comment",
    output: `/**\n * ${FULL}\n * more.\n */\n${CODE}\n`,
  },
  {
    code: `// ${FULL} more.\n${CODE}\n`,
    description: "a lone line comment",
    output: `// ${FULL}\n// more.\n${CODE}\n`,
  },
  {
    code: `/** ${FULL} more. @example \`run({ a: 1 })\` */\n${CODE}\n`,
    description: "a doc comment with one trailing example",
    output: [
      "/**",
      ` * ${FULL}`,
      " * more.",
      " *",
      " * @example `run({ a: 1 })`",
      " */",
      CODE,
      "",
    ].join("\n"),
  },
  {
    code: `/** Reads \` @example \` and \`@a/b\`. @example ${"a".repeat(50)} */\n`,
    description: "a doc comment whose code spans hold an `@`",
    output: [
      "/**",
      " * Reads ` @example ` and `@a/b`.",
      " *",
      ` * @example ${"a".repeat(50)}`,
      " */",
      "",
    ].join("\n"),
  },
  {
    code: `class A {\n  /** ${FULL} */\n  a = 1;\n}\n`,
    description: "an indented doc comment",
    output: [
      "class A {",
      "  /**",
      `   * ${FULL.slice(0, -3)}`,
      "   * ab",
      "   */",
      "  a = 1;",
      "}",
      "",
    ].join("\n"),
  },
  {
    code: `/** ${FULL} more; */\n${CODE}\n`,
    description: "a doc comment that ends in a semicolon",
    output: `/**\n * ${FULL}\n * more;\n */\n${CODE}\n`,
  },
  {
    code: `// ${FULL} see user@example.com.\n${CODE}\n`,
    description: "a line comment that holds an `@`",
    output: `// ${FULL}\n// see user@example.com.\n${CODE}\n`,
  },
  {
    code: `// ${FULL.slice(0, -2)}\`a b c\` more.\n${CODE}\n`,
    description: "a code span at the limit, which moves whole",
    output: `// ${FULL.slice(0, -3)}\n// \`a b c\` more.\n${CODE}\n`,
  },
  {
    code: `/** Two  spaces stay, ${FULL} */\n${CODE}\n`,
    description: "two spaces inside a line, which stay",
    output: [
      "/**",
      ` * Two  spaces stay, ${"word ".repeat(11)}word`,
      " * word word word ab",
      " */",
      CODE,
      "",
    ].join("\n"),
  },
  {
    code: `/** ${FULL} see https://example.com/${"a".repeat(80)} too. */\n`,
    description: "a URL too long for any line, which gets one of its own",
    output: [
      "/**",
      ` * ${FULL}`,
      " * see",
      ` * https://example.com/${"a".repeat(80)}`,
      " * too.",
      " */",
      "",
    ].join("\n"),
  },
  {
    code: `/** ${FULL} **Bold** text. */\n${CODE}\n`,
    description: "a line that opens in bold, which is prose",
    output: `/**\n * ${FULL}\n * **Bold** text.\n */\n${CODE}\n`,
  },
  {
    code: `// Short.\n/** ${FULL} more. */\n${CODE}\n`,
    description: "a doc comment under a line comment",
    output: `// Short.\n/**\n * ${FULL}\n * more.\n */\n${CODE}\n`,
  },
  {
    code: `/** ${FULL} more. */\n// Short.\n${CODE}\n`,
    description: "a doc comment above a line comment",
    output: `/**\n * ${FULL}\n * more.\n */\n// Short.\n${CODE}\n`,
  },
  {
    code: `/* Short. */\n// ${FULL} more.\n${CODE}\n`,
    description: "a line comment under a block comment",
    output: `/* Short. */\n// ${FULL}\n// more.\n${CODE}\n`,
  },
  {
    code: `// Short.\n\n// ${FULL} more.\n\n// Short.\n${CODE}\n`,
    description: "a line comment with a blank line above and below",
    output: `// Short.\n\n// ${FULL}\n// more.\n\n// Short.\n${CODE}\n`,
  },
];

/** The comments the fix wraps whose line breaks Prettier would change. */
const WRAPPED_BREAKS: readonly WrappedCase[] = [
  {
    code: `${CODE}\r\n\r\n/** ${FULL} more. */\r\n${CODE}\r\n`,
    description: "a file with CRLF line breaks",
    output: [CODE, "", "/**", ` * ${FULL}`, " * more.", " */", CODE, ""].join(
      "\r\n"
    ),
  },
  {
    code: `${CODE}\r\n\r\n// ${FULL} more.`,
    description: "a comment that ends a CRLF file with no last line break",
    output: `${CODE}\r\n\r\n// ${FULL}\r\n// more.`,
  },
  {
    code: `${CODE}\r\n\r\n// ${FULL} more.\n${CODE}\n`,
    description: "a file with mixed line breaks, by the comment's own",
    output: `${CODE}\r\n\r\n// ${FULL}\n// more.\n${CODE}\n`,
  },
  {
    code: `// ${FULL} more.`,
    description: "a file with no line break",
    output: `// ${FULL}\n// more.`,
  },
  {
    code: `class A {\n\t/** ${FULL} */\n\ta = 1;\n}\n`,
    description: "a tab indent, which counts as one column",
    output: [
      "class A {",
      "\t/**",
      `\t * ${FULL.slice(0, -3)}`,
      "\t * ab",
      "\t */",
      "\ta = 1;",
      "}",
      "",
    ].join("\n"),
  },
];

/** The comments the rule reports and the fix leaves alone, each by name. */
const UNTOUCHED: Readonly<Record<string, string>> = {
  "a bullet in a doc comment": `/** - ${FULL} more. */`,
  "a bullet in a line comment": `// - ${FULL} more.`,
  "a comment after code": `run(); // ${FULL}`,
  "a comment before code": `/** ${FULL} more. */ run();`,
  "a cspell `LocalWords` line": `// LocalWords: ${FULL}`,
  "a cspell directive after prose": `// Names. cSpell:words ${FULL}`,
  "a cspell directive in a doc comment": `/** spell-checker:ignore ${FULL} */`,
  "a cspell directive in a line comment": `// cspell:ignore ${FULL}`,
  "a doc comment that closes with two stars": `/** ${FULL} more. **/`,
  "a doc comment that opens with a tool's directive": `/** prettier-ignore ${FULL} */`,
  "a doc comment under a line directive": `// eslint-disable-next-line no-var\n/** ${FULL} more. */\n${CODE}`,
  "a doc comment with no space before its closing": `/** ${FULL} more.*/`,
  "a heading": `/** # ${FULL} */`,
  "a license comment": `/*! ${FULL} more. */`,
  "a line comment above another": `// ${FULL} more.\n// Short.`,
  "a line comment that needs three lines": `// ${FULL} ${FULL} more.`,
  "a line comment under a block directive": `/* eslint-disable-next-line no-var */\n// ${FULL} more.\n${CODE}`,
  "a line comment under another": `// Short.\n// ${FULL} more.`,
  "a line comment under a trailing one": `run(); // Short.\n// ${FULL} more.`,
  "a line comment with no space after its slashes": `//${FULL} more.`,
  "a line comment with only spaces past the limit": `// ${FULL}   `,
  "a link tag": `/** ${FULL} {@link run}. */`,
  "an example after a bullet": `/** - ${FULL} @example run() */`,
  "an example set in by two spaces with no prose above it": `/**  @example ${"a".repeat(68)} */`,
  "an example too wide for its own line": `/** Short. @example ${FULL} */`,
  "an example with no prose above it": `/** @example ${FULL} */`,
  "an HTML tag": `/** <b>${FULL}</b> more. */`,
  "a no-break space": `/** ${FULL} no\u00A0break. */`,
  "a numbered item": `/** 1. ${FULL} */`,
  "an unpaired backtick in a doc comment": `/** ${FULL} a \` tick. */`,
  "an unpaired backtick in a line comment": `// ${FULL} a \` tick.`,
  "a plain block comment": `/* ${FULL} more. */`,
  "a quote": `/** > ${FULL} */`,
  "a tab in the text": `// ${FULL} a\ttab.`,
  "a table row": `/** | ${FULL} | */`,
  "a tag other than an example": `/** ${FULL} @returns a number. */`,
  "a tilde fence": `/** ~~~ ${FULL} */`,
  "a type test": `// $ExpectType ${FULL}`,
  "doubled backticks": `/** ${FULL} \`\`a b\`\`. */`,
  "text set in by two spaces in a doc comment": `/**  ${FULL} more. */`,
  "text set in by two spaces in a line comment": `//  ${FULL} more.`,
  "two examples": `/** ${FULL} @example run() @example walk() */`,
  "words that would break after a backslash": `/** ${"word ".repeat(15)}\\ ${FULL} */`,
  "words that would break before a bullet": `/** ${FULL} - more. */`,
  "words that would break before a tag": `// ${FULL} @ts-ignore it.`,
  "words that would break before a tool's directive": `// ${FULL} eslint-disable-next-line no-var`,
};

/** The last characters that mark commented-out code. */
const CODE_ENDINGS = [";", ",", "{", "}", "(", "["];

RULE_TESTER.run("max-comment-length's fix", MAX_COMMENT_LENGTH, {
  invalid: [
    ...[...WRAPPED, ...WRAPPED_BREAKS].map(({ code, description, output }) => ({
      code,
      errors: [{ messageId: "tooLong" }],
      name: `wraps ${description}`,
      output,
    })),
    ...Object.entries(UNTOUCHED).map(([description, code]) => ({
      code,
      errors: [{ messageId: "tooLong" }],
      name: `leaves ${description}`,
    })),
    ...CODE_ENDINGS.map((ending) => ({
      code: `// ${FULL} more${ending}`,
      errors: [{ messageId: "tooLong" }],
      name: `leaves a line comment that ends in \`${ending}\``,
    })),
    {
      code: `{\n${" ".repeat(18)}/** aa bb cc */\n}`,
      errors: [{ messageId: "tooLong" }],
      name: "leaves a doc comment set in so far that no line has room",
      options: [{ max: 20 }],
    },
    {
      code: `{\n${" ".repeat(18)}// a b\n}`,
      errors: [{ messageId: "tooLong" }],
      name: "leaves a line comment set in so far that no line has room",
      options: [{ max: 20 }],
    },
    {
      code: `{\n${" ".repeat(16)}// a b\n}`,
      errors: [{ messageId: "tooLong" }],
      name: "wraps a comment whose lines have room for one character",
      options: [{ max: 20 }],
      output: `{\n${" ".repeat(16)}// a\n${" ".repeat(16)}// b\n}`,
    },
  ],
  valid: [],
});

describe("max-comment-length's fix beside the kit's rules", () => {
  /** Lints with every recommended rule the kit's plugin holds. */
  const linter = new Linter();

  /** Turns on the kit's `recommended` rules. */
  const config = KIT_PLUGIN.configs.recommended;

  test.each(WRAPPED)(
    "leaves $description clean, settled and as Prettier writes it",
    async ({ code, output }) => {
      // Given - Prettier's own config for the kit
      const options = await prettier.resolveConfig(
        path.join(import.meta.dirname, "example.ts")
      );

      // When - the code is fixed to the end, then formatted
      const fixed = linter.verifyAndFix(code, config);

      const formatted = await prettier.format(fixed.output, {
        ...options,
        filepath: "example.ts",
      });

      // Then - one pass settled it, nothing is reported, and the format holds
      expect(fixed).toMatchObject({ messages: [], output });
      expect(formatted).toBe(output);
    }
  );

  test("folds both lines into a block where two are too many", () => {
    // Given - long-comment-block set to report two stacked lines
    const configs = [
      config,
      { rules: { "jj-kit/long-comment-block": ["error", { minLines: 2 }] } },
    ] satisfies Linter.Config[];

    // When - a long line comment is fixed to the end
    const fixed = linter.verifyAndFix(`// ${FULL} more.\n`, configs);

    // Then - the two rules settle on a block
    expect(fixed).toMatchObject({
      messages: [],
      output: `/*\n * ${FULL}\n * more.\n */\n`,
    });
  });
});
