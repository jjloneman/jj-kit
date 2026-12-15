import { RuleTester } from "eslint";
import jsoncPlugin from "eslint-plugin-jsonc";
import ymlPlugin from "eslint-plugin-yml";
import { describe, test } from "vitest";

import { MAX_COMMENT_LENGTH } from "./max-comment-length.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse through eslint-plugin-yml's and eslint-plugin-jsonc's
 *   languages, as a repo's YAML and JSONC files do under its flat configs.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's JSONC cases, one Vitest test each. */
const JSONC_TESTER = new RuleTester({
  language: "jsonc/x",
  plugins: { jsonc: jsoncPlugin },
});

/** A full 40-character commit SHA, as a pin ends with. */
const SHA = "0123456789abcdef0123456789abcdef01234567";

/** A full `sha256` digest's 64 hex characters, as an image pin ends with. */
const DIGEST = `${SHA}${SHA.slice(0, 24)}`;

/** Short words a line wraps between, so a filled line can always wrap. */
const WORDS = "word ".repeat(40);

/** Runs the rule's YAML cases, one Vitest test each. */
const YAML_TESTER = new RuleTester({
  language: "yml/yaml",
  plugins: { yml: ymlPlugin },
});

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

  /** The text before the words, such as `# ` or `key: value # `. */
  prefix: string;
}): string {
  const line = `${prefix}${WORDS}`.slice(0, column);

  return line.endsWith(" ") ? `${line.slice(0, -1)}w` : line;
}

YAML_TESTER.run("max-comment-length", MAX_COMMENT_LENGTH, {
  invalid: [
    {
      code: `${lineTo({ column: 81, prefix: "#* " })}\na: 1\n`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a comment that opens like a doc comment's text, left unfixed",
    },
    {
      code: lineTo({ column: 81, prefix: "# " }),
      errors: [
        {
          column: 81,
          data: { column: "81", max: "80" },
          endColumn: 82,
          line: 1,
          messageId: "tooLong",
        },
      ],
      name: "a whole-line comment that ends at 81, underlined past 80",
    },
    {
      code: lineTo({ column: 84, prefix: "key: value # " }),
      errors: [{ column: 81, line: 1, messageId: "tooLong" }],
      name: "a trailing comment past 80, which can move above its line",
    },
    {
      code: `uses: a/b@${SHA.slice(1)} ${lineTo({ column: 40, prefix: "# " })}`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a trailing comment after a SHA one character short of a pin's",
    },
    {
      code: `key: x${SHA} ${lineTo({ column: 40, prefix: "# " })}`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a trailing comment after a SHA glued to the word before it",
    },
    {
      code: lineTo({ column: 90, prefix: "# yamllint says " }),
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "prose that names yamllint, which isn't its directive",
    },
    {
      code: `key: v\r\n${lineTo({ column: 81, prefix: "# " })}\r\n`,
      errors: [{ column: 81, line: 2, messageId: "tooLong" }],
      name: "a comment past 80 on a CRLF file's second line",
    },
  ],
  valid: [
    { code: lineTo({ column: 80, prefix: "# " }), name: "a comment at 80" },
    {
      code: `# ${"x".repeat(79)}`,
      name: "a word no wrap can fit after `# `",
    },
    {
      code: `## ${"x".repeat(78)}`,
      name: "a word no wrap can fit after `## `, measured past both `#`s",
    },
    {
      code: lineTo({ column: 90, prefix: "# yaml-language-server: $schema=" }),
      name: "a YAML language server's schema",
    },
    {
      code: lineTo({ column: 90, prefix: "# renovate: datasource=npm " }),
      name: "a Renovate regex manager's annotation",
    },
    {
      code: lineTo({ column: 90, prefix: "# prettier-ignore " }),
      name: "Prettier's suppression",
    },
    {
      code: lineTo({ column: 90, prefix: "  # yamllint disable-line " }),
      name: "yamllint's suppression",
    },
    {
      code: lineTo({ column: 90, prefix: "key: v # zizmor: ignore[x] " }),
      name: "zizmor's suppression, trailing",
    },
    {
      code: [
        lineTo({
          column: 90,
          prefix: "# eslint-disable rule-to-test/max-comment-length -- ",
        }),
        lineTo({ column: 85, prefix: "# " }),
      ].join("\n"),
      name: "an inline disable, itself past 80, and the line it disables",
    },
    {
      code: `run: |\n  ${lineTo({ column: 90, prefix: "# " })}\n`,
      name: "a `#` inside a block scalar, which isn't a comment",
    },
    {
      code: `      - uses: actions/upload-artifact@${SHA} # v7.0.2`,
      name: "a pin's `vX.Y.Z` tag",
    },
    {
      code: `  - uses: "changesets/action/version@${SHA}"  # v2.1.2`,
      name: "a quoted pin's tag",
    },
    {
      code: [
        `      - uses: jjloneman/jj-kit/actions/require-changeset@${SHA}`,
        "# require-changeset@1.2.3",
      ].join(" "),
      name: "a kit action's pin and its `<name>@<x.y.z>` tag",
    },
    {
      code: `    uses: docker://ghcr.io/a/b:1.2.3@sha256:${DIGEST} # 1.2.3`,
      name: "an image pin's digest and its comment",
    },
    {
      code: `    rev: ${SHA}  # frozen: v1.2.3`,
      name: "pre-commit's bare SHA and its `frozen:` tag",
    },
    {
      code: `    digest: 'sha256:${DIGEST}' # 1.2.3`,
      name: "a quoted bare digest and its comment",
    },
    {
      code: `\uFEFF${lineTo({ column: 80, prefix: "# " })}`,
      name: "a comment at 80 after a BOM, which ESLint strips",
    },
    {
      code: `--- # a\nkey: v\n...\n--- # b\nkey: w\n`,
      name: "a multi-document file's short comments",
    },
  ],
});

JSONC_TESTER.run("max-comment-length in JSONC", MAX_COMMENT_LENGTH, {
  invalid: [
    {
      code: `${lineTo({ column: 81, prefix: "// " })}\n{}`,
      errors: [{ column: 81, line: 1, messageId: "tooLong" }],
      name: "a line comment past 80",
    },
    {
      code: `{\n  "a": 1 ${lineTo({ column: 84, prefix: "// " })}\n}`,
      errors: [{ column: 81, line: 2, messageId: "tooLong" }],
      name: "a trailing comment past 80",
    },
    {
      code: `/*\n${lineTo({ column: 81, prefix: " * " })}\n */\n{}`,
      errors: [{ column: 81, line: 2, messageId: "tooLong" }],
      name: "a block's later line past 80",
    },
    {
      code: `${lineTo({ column: 81, prefix: "/** " })} */\n{}`,
      errors: [{ line: 1, messageId: "tooLong" }],
      name: "a one-line doc comment, which only JavaScript's fix wraps",
    },
  ],
  valid: [
    {
      code: `${lineTo({ column: 80, prefix: "// " })}\n{}`,
      name: "a comment at 80",
    },
    {
      code: `// ${"x".repeat(79)}\n{}`,
      name: "a word no wrap can fit",
    },
    {
      code: `${lineTo({ column: 90, prefix: "// prettier-ignore " })}\n{}`,
      name: "Prettier's suppression",
    },
  ],
});
