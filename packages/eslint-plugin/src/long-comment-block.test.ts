import { Linter, RuleTester } from "eslint";
import { describe, expect, test } from "vitest";

import { LONG_COMMENT_BLOCK } from "./long-comment-block.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - Espree, the default parser, is enough: the rule reads comments, never the
 *   AST, so the fixtures are plain JavaScript.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** The kit config's partition, which keeps a test's phases apart. */
const GIVEN_WHEN_THEN = String.raw`^\s*(?:Given|When|Then) - `;

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

RULE_TESTER.run("long-comment-block", LONG_COMMENT_BLOCK, {
  invalid: [
    {
      code: ["// One.", "// Two.", "// Three.", "run();"].join("\n"),
      errors: [
        {
          column: 1,
          data: { count: "3" },
          endColumn: 10,
          endLine: 3,
          line: 1,
          messageId: "stacked",
        },
      ],
      name: "three stacked lines, underlined from the first to the last",
      output: ["/*", " * One.", " * Two.", " * Three.", " */", "run();"].join(
        "\n"
      ),
    },
    {
      code: [
        "function run() {",
        "  // One.",
        "  //",
        "  // - Two.",
        "  return 1;",
        "}",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "an indented run with a blank line, which keeps its column",
      output: [
        "function run() {",
        "  /*",
        "   * One.",
        "   *",
        "   * - Two.",
        "   */",
        "  return 1;",
        "}",
      ].join("\n"),
    },
    {
      code: ["\t//One.", "\t// Two.", "\t//   Three.", "\trun();"].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "tabs, and lines with no space or an extra indent of their own",
      output: [
        "\t/*",
        "\t * One.",
        "\t * Two.",
        "\t *   Three.",
        "\t */",
        "\trun();",
      ].join("\n"),
    },
    {
      code: ["// One.", "// Two.", "// Three."].join("\r\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a CRLF file, whose block keeps CRLF",
      output: ["/*", " * One.", " * Two.", " * Three.", " */"].join("\r\n"),
    },
    {
      code: ["// One.", "// Two.", "run();"].join("\n"),
      errors: [{ data: { count: "2" }, messageId: "stacked" }],
      name: "two lines under minLines 2",
      options: [{ minLines: 2 }],
      output: ["/*", " * One.", " * Two.", " */", "run();"].join("\n"),
    },
    {
      code: [
        "// Given - a repo whose root is its only package,",
        "// packing every changeset, workflow and lockfile",
        "// but only its build of the rest.",
        "// When - it's packed",
        "run();",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a partitioned phase that wraps to three lines",
      options: [{ partitionPattern: GIVEN_WHEN_THEN }],
      output: [
        "/*",
        " * Given - a repo whose root is its only package,",
        " * packing every changeset, workflow and lockfile",
        " * but only its build of the rest.",
        " */",
        "// When - it's packed",
        "run();",
      ].join("\n"),
    },
    {
      code: ["// Given - one", "// When - two", "// Then - three"].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "stacked phases with no partition",
      output: [
        "/*",
        " * Given - one",
        " * When - two",
        " * Then - three",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "// @ts-expect-error -- the next line is wrong on purpose.",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run right under a directive, reported without a fix",
      output: null,
    },
    {
      code: [
        "run(0);",
        "// @ts-expect-error -- the next line is wrong on purpose.",
        "",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 4, messageId: "stacked" }],
      name: "a run a blank line under a TypeScript directive, without a fix",
      output: null,
    },
    {
      code: [
        "// @ts-ignore -- the next line is wrong on purpose.",
        "// Given - one",
        "// When - two,",
        "// over",
        "// three lines",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a later phase that a TypeScript directive still reaches",
      options: [{ partitionPattern: GIVEN_WHEN_THEN }],
      output: null,
    },
    {
      code: [
        "// @ts-expect-error -- the next line is wrong on purpose.",
        "run(0);",
        "// One.",
        "// Two.",
        "// Three.",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a run after the code a TypeScript directive was for",
      output: [
        "// @ts-expect-error -- the next line is wrong on purpose.",
        "run(0);",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
      ].join("\n"),
    },
    {
      code: ["// #region helpers", "// One.", "// Two.", "// Three."].join(
        "\n"
      ),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a region marker, which a block doesn't disturb",
      output: [
        "// #region helpers",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// When the file changes, the cache clears,",
        "// so no read is stale.",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a prose line opening with When, which the partition leaves alone",
      options: [{ partitionPattern: GIVEN_WHEN_THEN }],
      output: [
        "/*",
        " * One.",
        " * When the file changes, the cache clears,",
        " * so no read is stale.",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a TypeScript directive in a block comment",
      output: null,
    },
    {
      code: [
        "/// @ts-expect-error -- the next line is wrong on purpose.",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a triple-slash TypeScript directive",
      output: null,
    },
    {
      code: [
        "run(0); // @ts-expect-error -- the next line is wrong on purpose.",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a TypeScript directive after code",
      output: null,
    },
    {
      code: [
        "/*",
        " Why.",
        " @ts-expect-error -- the next line is wrong on purpose. */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 4, messageId: "stacked" }],
      name: "a run under a suppression on a block's last line, not bare",
      output: null,
    },
    {
      code: [
        "/**",
        " * Why.",
        " * @ts-expect-error -- the next line is wrong on purpose. */",
        "/*!",
        " Why.",
        " @ts-ignore */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 7, messageId: "stacked" }],
      name: "a run under suppressions on a doc and a license block's last line",
      output: null,
    },
    {
      code: [
        "/*",
        " Why.",
        " @ts-ignore */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\r\n"),
      errors: [{ line: 4, messageId: "stacked" }],
      name: "a run under a suppression on a CRLF block's last line",
      output: null,
    },
    {
      code: [
        "/*\u2028 Why.\u2028 @ts-ignore */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 4, messageId: "stacked" }],
      name: "a run under a suppression after a U+2028 line break",
      output: null,
    },
    {
      code: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */ run(0);",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a block suppression with code after it on its line",
      output: null,
    },
    {
      code: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */ run(`a",
        "b`);",
        "// One.",
        "// Two.",
        "// Three.",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a run after code that runs on below a block suppression's line",
      output: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */ run(`a",
        "b`);",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "/* @ts-ignore, which this block names",
        " * but TypeScript doesn't read. */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a run under a block that only opens with a suppression",
      output: [
        "/* @ts-ignore, which this block names",
        " * but TypeScript doesn't read. */",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "run(1);",
      ].join("\n"),
    },
    {
      code: [
        "/*",
        " * Why.",
        " * @ts-ignore",
        " */",
        "// One.",
        "// Two.",
        "// Three.",
        "run(1);",
      ].join("\n"),
      errors: [{ line: 5, messageId: "stacked" }],
      name: "a run under a starred block's suppression off its last line",
      output: [
        "/*",
        " * Why.",
        " * @ts-ignore",
        " */",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "run(1);",
      ].join("\n"),
    },
    {
      code: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */",
        "run(0);",
        "// One.",
        "// Two.",
        "// Three.",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a run after the code a block suppression was for",
      output: [
        "/* @ts-expect-error -- the next line is wrong on purpose. */",
        "run(0);",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// eslint-plugin-yml reads it,",
        "// so it stays.",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "prose that names an eslint- package, which no directive is",
      output: [
        "/*",
        " * One.",
        " * eslint-plugin-yml reads it,",
        " * so it stays.",
        " */",
      ].join("\n"),
    },
    {
      code: ["/* eslint-plugin-foo needs this,", "  for the parser. */"].join(
        "\n"
      ),
      errors: [{ messageId: "bare" }],
      name: "a bare block whose prose opens with an eslint- package",
      output: null,
    },
    {
      code: ["// One.", "// Two, ending */ here.", "// Three."].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a run holding the block's closing delimiter, without a fix",
      output: null,
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// Three.",
        "// eslint-disable-next-line no-undef",
        "run();",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a run above a directive, which stays a line of its own",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "// eslint-disable-next-line no-undef",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// Three.",
        "// @ts-expect-errors here",
        "// Four.",
        "// Five.",
        "// Six.",
        "run();",
      ].join("\n"),
      errors: [
        { line: 1, messageId: "stacked" },
        { line: 5, messageId: "stacked" },
      ],
      name: "a TypeScript suppression whose name runs on, splitting a run",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "// @ts-expect-errors here",
        "// Four.",
        "// Five.",
        "// Six.",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// Three.",
        "//\t@ts-ignore-next",
        "run();",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a run above a suppression whose name runs on, after a tab",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "//\t@ts-ignore-next",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// @ts-ignored",
        "// One.",
        "// Two.",
        "// Three.",
        "run();",
      ].join("\n"),
      errors: [{ line: 2, messageId: "stacked" }],
      name: "a run under a suppression whose name runs on, without a fix",
      output: null,
    },
    {
      code: ["// One.", "//* @ts-ignore", "// Two.", "run();"].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a starred suppression, which TypeScript doesn't read",
      output: [
        "/*",
        " * One.",
        " * * @ts-ignore",
        " * Two.",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "//* @ts-ignore",
        "",
        "// One.",
        "// Two.",
        "// Three.",
        "run();",
      ].join("\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a run under a starred suppression, which TypeScript doesn't read",
      output: [
        "//* @ts-ignore",
        "",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: ["// One.", "// @ts-nocheck-foo", "// @ts-check.", "run();"].join(
        "\n"
      ),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "pragma names that run on, which TypeScript doesn't read",
      output: [
        "/*",
        " * One.",
        " * @ts-nocheck-foo",
        " * @ts-check.",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: ["// One.", "// @TS-IGNORE", "// @t\u017F-nocheck", "run();"].join(
        "\n"
      ),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a capital suppression and a long s, which TypeScript skips",
      output: [
        "/*",
        " * One.",
        " * @TS-IGNORE",
        " * @t\u017F-nocheck",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// * @ts-ignore",
        "",
        "//// @ts-ignore",
        "",
        "// One.",
        "// Two.",
        "// Three.",
        "run();",
      ].join("\n"),
      errors: [{ line: 5, messageId: "stacked" }],
      name: "a run under suppressions TypeScript doesn't read in a // line",
      output: [
        "// * @ts-ignore",
        "",
        "//// @ts-ignore",
        "",
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// Three.",
        "/* A block. */",
        "// Four.",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "a run that a block comment ends",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "/* A block. */",
        "// Four.",
      ].join("\n"),
    },
    {
      code: [
        "// global state resets",
        "// between runs, so each",
        "// starts clean.",
      ].join("\n"),
      errors: [{ line: 1, messageId: "stacked" }],
      name: "prose that opens with a word stylistic reads as a directive",
      output: [
        "/*",
        " * global state resets",
        " * between runs, so each",
        " * starts clean.",
        " */",
      ].join("\n"),
    },
    {
      code: ["/* One.", " * Two.", " */"].join("\n"),
      errors: [{ column: 1, endLine: 3, line: 1, messageId: "bare" }],
      name: "a block with text on its first line",
      output: null,
    },
    {
      code: ["/*", " * One.", " * Two. */"].join("\n"),
      errors: [{ messageId: "bare" }],
      name: "a block with text on its last line",
      output: null,
    },
    {
      code: ["/*", "  One.", "  Two.", "*/"].join("\n"),
      errors: [{ messageId: "bare" }],
      name: "a block whose lines don't open with a star",
      output: null,
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// Three.",
        '// @ts-types="npm:@types/foo"',
        'import foo from "foo";',
      ].join("\n"),
      errors: [{ data: { count: "3" }, endLine: 3, messageId: "stacked" }],
      name: "a run above a Deno type pragma, which folds and leaves it a line",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        '// @ts-types="npm:@types/foo"',
        'import foo from "foo";',
      ].join("\n"),
    },
    {
      code: [
        "// @ts-types is Deno's pragma,",
        '// as in @ts-types="npm:@types/foo",',
        "// read only at the start.",
      ].join("\n"),
      errors: [{ data: { count: "3" }, messageId: "stacked" }],
      name: "prose naming a Deno type pragma without its = or past the start",
      output: [
        "/*",
        " * @ts-types is Deno's pragma,",
        ' * as in @ts-types="npm:@types/foo",',
        " * read only at the start.",
        " */",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        '// @ts-self-types="./mod.d.ts"',
        "// Three.",
        "// Four.",
        "export const answer = 1;",
      ].join("\n"),
      errors: [
        { line: 1, messageId: "stacked" },
        { line: 4, messageId: "stacked" },
      ],
      name: "a Deno self-types pragma mid-run, which splits it in two",
      options: [{ minLines: 2 }],
      output: [
        "/*",
        " * One.",
        " * Two.",
        " */",
        '// @ts-self-types="./mod.d.ts"',
        "/*",
        " * Three.",
        " * Four.",
        " */",
        "export const answer = 1;",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        "//",
        "// @jsxImportSource preact",
        "run();",
      ].join("\n"),
      errors: [{ data: { count: "3" }, endLine: 3, messageId: "stacked" }],
      name: "a run above a JSX pragma, which folds and leaves it a line",
      output: [
        "/*",
        " * One.",
        " * Two.",
        " *",
        " */",
        "// @jsxImportSource preact",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// One.",
        "// Two.",
        "// so see @jsx h for the factory",
        "// Three.",
        "// Four.",
        "run();",
      ].join("\n"),
      errors: [
        { line: 1, messageId: "stacked" },
        { line: 4, messageId: "stacked" },
      ],
      name: "a JSX pragma mid-line and mid-run, which splits it in two",
      options: [{ minLines: 2 }],
      output: [
        "/*",
        " * One.",
        " * Two.",
        " */",
        "// so see @jsx h for the factory",
        "/*",
        " * Three.",
        " * Four.",
        " */",
        "run();",
      ].join("\n"),
    },
    {
      code: [
        "// @jsxfoo is no pragma,",
        "// nor is @jsx-runtime,",
        "// nor `@jsx`.",
      ].join("\n"),
      errors: [{ data: { count: "3" }, messageId: "stacked" }],
      name: "prose naming @jsx with more name after it, which folds",
      output: [
        "/*",
        " * @jsxfoo is no pragma,",
        " * nor is @jsx-runtime,",
        " * nor `@jsx`.",
        " */",
      ].join("\n"),
    },
  ],
  valid: [
    {
      code: ["// One.", "// Two.", "run();"].join("\n"),
      name: "two stacked lines",
    },
    {
      code: [
        "// Given - one",
        "// When - two",
        "// Then - three",
        "run();",
      ].join("\n"),
      name: "stacked phases, each its own comment under the partition",
      options: [{ partitionPattern: GIVEN_WHEN_THEN }],
    },
    {
      code: ["// One.", "// Two.", "", "// Three.", "// Four."].join("\n"),
      name: "two short comments a blank line apart",
    },
    {
      code: ["// One.", "  // Two.", "// Three."].join("\n"),
      name: "lines at different columns",
    },
    {
      code: ["run(); // One.", "// Two.", "// Three.", "run(); // Four."].join(
        "\n"
      ),
      name: "trailing comments above and below a short run",
    },
    {
      code: ["// One.", "run(); // Two.", "// Three."].join("\n"),
      name: "a trailing comment inside what would be a run",
    },
    {
      code: [
        "// One.",
        "// eslint-disable-next-line no-undef",
        "// Two.",
        "run();",
      ].join("\n"),
      name: "a directive that splits a run",
    },
    {
      code: ["// note", "// @ts-ignore-next", "// more", "run();"].join("\n"),
      name: "a suppression whose name runs on, which splits a run",
    },
    {
      code: ["// One.", "// @ts-ignore-next", "// Two.", "run();"].join("\n"),
      name: "a suppression whose name runs on, under minLines 2",
      options: [{ minLines: 2 }],
    },
    {
      code: [
        "// One.",
        "// @ts-nocheck",
        "// Two.",
        "//@TS-CHECK: why",
        "// Four.",
        "// @ts-nochec\u212A",
        "// Three.",
        "run();",
      ].join("\n"),
      name: "TypeScript's pragmas in any case, which split a run",
      options: [{ minLines: 2 }],
    },
    {
      code: [
        '/// <reference types="node" />',
        "// One.",
        "// Two.",
        "run();",
      ].join("\n"),
      name: "a triple-slash line that stays out of a run",
    },
    {
      code: ["// #region helpers", "// One.", "// Two.", "// #endregion"].join(
        "\n"
      ),
      name: "region markers that stay out of a run",
    },
    {
      code: [
        "// Why any is needed,",
        "// since the API is untyped.",
        "// biome-ignore lint/suspicious/noExplicitAny: legacy",
        "// oxlint-disable-next-line no-explicit-any",
        "// deno-lint-ignore no-explicit-any",
        "// tslint:disable-next-line no-any",
        "run();",
      ].join("\n"),
      name: "other linters' suppressions, which stay out of a run",
    },
    {
      code: [
        '// @ts-types="npm:@types/foo"',
        "// One.",
        '//@TS-Self-Types = "./mod.d.ts"',
        "// Two.",
        "// @deno-types=./foo.d.ts",
        "// Three.",
        '// @t\u017F-types="npm:@types/bar"',
        "// Four.",
        '//\u0085@ts-types\u0085="npm:@types/baz"',
        'import foo from "foo";',
      ].join("\n"),
      name: "Deno's type pragmas in any case and spacing, which split a run",
      options: [{ minLines: 2 }],
    },
    {
      code: [
        "run();",
        "// One.",
        "// Two.",
        "//# sourceMappingURL=index.js.map",
      ].join("\n"),
      name: "a source map annotation, which stays out of a run",
    },
    {
      code: ["#! /usr/bin/env node", "// One.", "// Two.", "run();"].join("\n"),
      name: "a shebang, which no run counts",
    },
    {
      code: ["/*", " * One.", " *", " * - Two.", " */"].join("\n"),
      name: "a starred block with a blank starred line",
    },
    {
      code: ["/**", " * Runs.", " */", "function run() {}"].join("\n"),
      name: "a doc block",
    },
    {
      code: ["/*!", "  A license,", "  kept as written.", "*/"].join("\n"),
      name: "a license block",
    },
    {
      code: ["/* eslint-disable no-undef,", "  no-unused-vars */"].join("\n"),
      name: "a multi-line directive block",
    },
    {
      code: [
        "/* oxlint-disable no-console,",
        "  no-debugger */",
        "/* biome-ignore lint/suspicious/noExplicitAny:",
        "  legacy */",
        "/* deno-lint-ignore no-explicit-any",
        "  legacy */",
        "/* tslint:disable no-any",
        "  legacy */",
        "/* #region helpers",
        "  kept together */",
        "/* #endregion",
        "  helpers */",
      ].join("\n"),
      name: "other linters' and region markers' multi-line directive blocks",
    },
    {
      code: [
        '/* @ts-types="npm:@types/foo"',
        "  for foo */",
        "/*",
        '@ts-self-types="./mod.d.ts"',
        "  for mod */",
        "/* @DENO-TYPES = ./foo.d.ts",
        "  legacy */",
      ].join("\n"),
      name: "multi-line blocks that open with a Deno type pragma",
    },
    {
      code: [
        "// @jsx h",
        "// One.",
        "// @JSXFRAG Fragment",
        "// Two.",
        "//\u0085@jsxRuntime\u0085classic",
        "// Three.",
        "// @jsxImportſource preact",
        "// Four.",
        "// @jsxImportSourceTypes @types/react",
        "// Five.",
        "// @jsx",
        "run();",
      ].join("\n"),
      name: "JSX pragmas in any case and spacing, which split a run",
      options: [{ minLines: 2 }],
    },
    {
      code: [
        "/* @jsx",
        "   h */",
        "/* Uses Preact.",
        "   @jsxImportSource preact*/",
        "run();",
      ].join("\n"),
      name: "multi-line blocks that hold a JSX pragma",
    },
    {
      code: ["run(/* One,", "  two. */ 1);"].join("\n"),
      name: "a multi-line block after code on its line",
    },
    {
      code: "/* One. */\nrun();",
      name: "a one-line block",
    },
  ],
});

describe("long-comment-block's partitionPattern", () => {
  test("names the option when the pattern doesn't compile", () => {
    // Given - a config whose partition pattern has an unclosed group
    const config = {
      plugins: { kit: { rules: { "long-comment-block": LONG_COMMENT_BLOCK } } },
      rules: {
        "kit/long-comment-block": ["error", { partitionPattern: "(Given" }],
      },
    } satisfies Linter.Config;

    // When - a file is linted
    // Then - the error names the option rather than only the pattern
    expect(() => new Linter().verify("run();", config)).toThrow(
      /partitionPattern "\(Given" isn't a valid pattern/u
    );
  });
});
