import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import { PHASE_PATTERN, TEST_PHASE_COMMENTS } from "./test-phase-comments.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - Espree, the default parser, reads every case but the casts, which name
 *   TypeScript's parser.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each. */
const RULE_TESTER = new RuleTester();

/** A test body with no phase, for the cases about which calls are tests. */
const BARE_BODY = "() => { run(); }";

/** One test that marks no phase, which the rule reports at line 1. */
const MISSING = [{ line: 1, messageId: "missing" }];

/**
 * Writes a one-test file around a body's lines, indented as Prettier would.
 *
 * @param lines - the body's lines.
 * @returns the file's text.
 */
function testWith(...lines: string[]): string {
  return [
    'test("runs", () => {',
    ...lines.map((line) => (line === "" ? "" : `  ${line}`)),
    "});",
  ].join("\n");
}

RULE_TESTER.run("test-phase-comments", TEST_PHASE_COMMENTS, {
  invalid: [
    {
      code: testWith("run();"),
      errors: [
        {
          column: 1,
          endColumn: 5,
          endLine: 1,
          line: 1,
          messageId: "missing",
        },
      ],
      name: "a test with no comment, underlined at its `test`",
    },
    {
      code: 'test("runs", () => run());',
      errors: MISSING,
      name: "a test whose body is one expression",
    },
    {
      code: testWith("// Runs it.", "run();"),
      errors: MISSING,
      name: "a test whose only comment is no phase",
    },
    {
      code: testWith("// When the cache is cold, it runs.", "run();"),
      errors: MISSING,
      name: "a test whose only comment is prose that opens with When",
    },
    {
      code: testWith("// Setup-only, so nothing runs.", "run();"),
      errors: MISSING,
      name: "a test whose only comment opens with a hyphenated word",
    },
    {
      code: testWith("// given - a page", "run();"),
      errors: MISSING,
      name: "a phase in lowercase, which isn't one",
    },
    {
      code: testWith(
        "// Setup - a page",
        "open();",
        "",
        "// And - a reader",
        "read();",
        "",
        "// Cleanup - the page",
        "close();"
      ),
      errors: MISSING,
      name: "a test with only And, Setup and Cleanup",
    },
    {
      code: ["// Given - a page", 'test("runs", () => { run(); });'].join("\n"),
      errors: [{ line: 2, messageId: "missing" }],
      name: "a phase above the test, not in it",
    },
    ...[
      `it("runs", ${BARE_BODY});`,
      `test("runs", { timeout: 1 }, ${BARE_BODY});`,
      `test("runs", ${BARE_BODY}, 1000);`,
      `test(run, async function () { run(); });`,
      `test.only("runs", ${BARE_BODY});`,
      `test.skip("runs", ${BARE_BODY});`,
      `test.fails("runs", ${BARE_BODY});`,
      `test.todo("runs", ${BARE_BODY});`,
      `test.sequential("runs", ${BARE_BODY});`,
      `test.concurrent.only("runs", ${BARE_BODY});`,
      `test.each([1])("runs", ${BARE_BODY});`,
      `test.for([1])("runs", ${BARE_BODY});`,
      `test.concurrent.for([1])("runs", ${BARE_BODY});`,
      `test.skipIf(isCi)("runs", ${BARE_BODY});`,
      `test.runIf(isCi).each([1])("runs", ${BARE_BODY});`,
      `test.extend({ a: 1 })("runs", ${BARE_BODY});`,
      `const dbTest = test.extend({ a: 1 }).override({ a: 2 }); dbTest("runs", ${BARE_BODY});`,
      `const dbTest = test.scoped({ a: 1 }); dbTest("runs", ${BARE_BODY});`,
      `test.each\`a\n\${1}\`("runs", ${BARE_BODY});`,
      `const dbTest = test.extend({ a: 1 }); dbTest("runs", ${BARE_BODY});`,
      `const a = test.extend("a", 1).extend("b", 2); const b = a.extend({}); b.only("runs", ${BARE_BODY});`,
      `import { test as base } from "vitest"; base("runs", ${BARE_BODY});`,
      `import { test } from "./fixtures.js"; test("runs", ${BARE_BODY});`,
      `import { test } from "node:test"; test("runs", ${BARE_BODY});`,
      `describe("a", (it) => { it("runs", ${BARE_BODY}); });`,
    ].map((code) => ({ code, errors: MISSING, name: `the test in ${code}` })),
    ...[
      `const db = test.extend({}) as Db; db("runs", ${BARE_BODY});`,
      `const db = test.extend({}) satisfies Db; db("runs", ${BARE_BODY});`,
      `const db = <Db>test.extend({}); db("runs", ${BARE_BODY});`,
      `const db = test.extend({})!; db.only("runs", ${BARE_BODY});`,
      `(test as Db)("runs", ${BARE_BODY});`,
    ].map((code) => ({
      code,
      errors: MISSING,
      languageOptions: { parser: tseslint.parser },
      name: `the test in ${code}`,
    })),
    ...[
      "// Given",
      "// Given -",
      "// Given - ",
      "// Given: a page",
      "// Given — a page",
      "// Given – a page",
      "// Given -a page",
      "// Given  - a page",
      "// Given / When - a page",
      "// Given/When",
      "/* Given */",
    ].map((comment) => ({
      code: testWith(comment, "run();"),
      errors: [{ column: 3, line: 2, messageId: "malformed" }],
      name: `the malformed phase ${JSON.stringify(comment)}`,
    })),
    {
      code: testWith("// Setup", "open();", "", "// Then - it runs", "run();"),
      errors: [{ line: 2, messageId: "malformed" }],
      name: "a malformed Setup beside a phase written in full",
    },
    {
      code: testWith("// Setup", "run();"),
      errors: [
        { line: 1, messageId: "missing" },
        { line: 2, messageId: "malformed" },
      ],
      name: "a malformed Setup in a test with no other phase",
    },
    {
      code: testWith(
        "// Given - a page",
        "// When - reading it",
        "// Then - it's read",
        "run();"
      ),
      errors: [
        {
          column: 3,
          endColumn: 23,
          line: 3,
          messageId: "stacked",
        },
        { line: 4, messageId: "stacked" },
      ],
      name: "stacked phases, each spaced from the one above",
      output: testWith(
        "// Given - a page",
        "",
        "// When - reading it",
        "",
        "// Then - it's read",
        "run();"
      ),
    },
    {
      code: testWith(
        "// Given - a page that",
        "// holds two lines",
        "// When/Then - it's read",
        "run();"
      ),
      errors: [{ line: 4, messageId: "stacked" }],
      name: "a phase under another's second line",
      output: testWith(
        "// Given - a page that",
        "// holds two lines",
        "",
        "// When/Then - it's read",
        "run();"
      ),
    },
    {
      code: testWith(
        "/*",
        " * Given - a page.",
        " */",
        "// Then - it's read",
        "run();"
      ),
      errors: [{ line: 5, messageId: "stacked" }],
      name: "a phase under a block",
      output: testWith(
        "/*",
        " * Given - a page.",
        " */",
        "",
        "// Then - it's read",
        "run();"
      ),
    },
    {
      code: testWith("open(); // the page", "// Then - it's read", "run();"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a phase under a comment after code",
      output: testWith(
        "open(); // the page",
        "",
        "// Then - it's read",
        "run();"
      ),
    },
    {
      code: testWith(
        "open(/* the page */ 1);",
        "// Then - it's read",
        "run();"
      ),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a phase under a comment inside code",
      output: testWith(
        "open(/* the page */ 1);",
        "",
        "// Then - it's read",
        "run();"
      ),
    },
    {
      code: testWith("// Why.", "// Then - it's read", "run();"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "a phase under the comment that opens its block",
      output: testWith("// Why.", "", "// Then - it's read", "run();"),
    },
    {
      code: testWith("/*", " * Given", " * a page", " */", "run();"),
      errors: [{ line: 2, messageId: "malformed" }],
      name: "a bare phase on a block's first line",
    },
    {
      code: testWith("/*", " Setup", " Given a page", " */", "run();"),
      errors: [
        { line: 1, messageId: "missing" },
        { line: 2, messageId: "malformed" },
      ],
      name: "a bare Setup on a block's first line, over prose",
    },
    {
      code: testWith("// Given - a page", "// When", "run();"),
      errors: [
        { line: 3, messageId: "malformed" },
        { line: 3, messageId: "stacked" },
      ],
      name: "a phase both malformed and stacked",
      output: testWith("// Given - a page", "", "// When", "run();"),
    },
    {
      code: testWith(
        "// Given - a page",
        "// When - reading it",
        "run();"
      ).replaceAll("\n", "\r\n"),
      errors: [{ line: 3, messageId: "stacked" }],
      name: "stacked phases in a file with CRLF line breaks",
      output: testWith(
        "// Given - a page",
        "",
        "// When - reading it",
        "run();"
      ).replaceAll("\n", "\r\n"),
    },
    {
      code: testWith(
        "// Given - a runner",
        'test("inner", () => {',
        "  // When",
        "  run();",
        "});"
      ),
      errors: [{ line: 4, messageId: "malformed" }],
      name: "a malformed phase in a test inside another, reported once",
    },
  ],
  valid: [
    {
      code: testWith(
        "// Given - a page",
        "const page = open();",
        "",
        "// When - reading it",
        "read(page);",
        "",
        "// Then - it's read",
        "check(page);"
      ),
      name: "a test with each main phase",
    },
    {
      code: testWith("// Then - it's read", "run();"),
      name: "a test with one phase",
    },
    {
      code: testWith("// Given/When/Then - a page is read", "run();"),
      name: "a test with its phases joined",
    },
    {
      code: testWith("// Setup/Given - a page", "run();"),
      name: "a main phase joined to a lesser one",
    },
    {
      code: testWith("/*", " * Given - a page.", " */", "run();"),
      name: "a phase in a starred block",
    },
    {
      code: testWith("run(() => {", "  // Then - it's read", "});"),
      name: "a phase in a callback inside the test",
    },
    {
      code: testWith(
        "// Then - it's shown",
        "check();",
        "",
        "// When - closing it",
        "run();"
      ),
      name: "phases out of order, which the rule leaves to the author",
    },
    {
      code: testWith("open();", "// Then - it's read", "run();"),
      name: "a phase right under code, which `lines-around-comment` reports",
    },
    {
      code: [
        'test("runs", async (/* no context */) => {',
        "  // Then - it runs",
        "  run();",
        "});",
      ].join("\n"),
      name: "a phase first in its block, under a line that holds a comment",
    },
    {
      code: testWith("// Then - it runs", "run();", "", "// Then -1 is read"),
      name: "prose that opens with Then and a negative number",
    },
    {
      code: testWith("/* one */ /* Given - a page */", "run();"),
      name: "a phase beside another comment on its line",
    },
    {
      code: testWith("// Given - a page", "run(); // Then - it's read"),
      name: "a phase after code, under a line that holds a comment",
    },
    {
      code: testWith(
        "// Given - a page",
        "run();",
        "",
        "// When it's read, stop."
      ),
      name: "prose that opens with When, beside a phase",
    },
    ...[
      'test("runs");',
      'test.todo("runs");',
      'test("runs", run);',
      `test("runs", wrap(${BARE_BODY}));`,
      `describe("runs", ${BARE_BODY});`,
      `run("runs", ${BARE_BODY});`,
      `test.each([1], ${BARE_BODY});`,
      `test.extend("page", ${BARE_BODY});`,
      `test.override("page", ${BARE_BODY});`,
      `test.beforeEach(${BARE_BODY});`,
      `test.describe("runs", ${BARE_BODY});`,
      `test["only"]("runs", ${BARE_BODY});`,
      `test[only]("runs", ${BARE_BODY});`,
      `run.only("runs", ${BARE_BODY});`,
      `run.each([1])("runs", ${BARE_BODY});`,
      `run()("runs", ${BARE_BODY});`,
      `run\`a\`("runs", ${BARE_BODY});`,
      `(() => {})("runs", ${BARE_BODY});`,
      `let dbTest; dbTest("runs", ${BARE_BODY});`,
      `const { dbTest } = test; dbTest("runs", ${BARE_BODY});`,
      `function dbTest() {} dbTest("runs", ${BARE_BODY});`,
      `const a = b.extend({}); const b = a.extend({}); a("runs", ${BARE_BODY});`,
      `import { dbTest } from "./fixtures.js"; dbTest("runs", ${BARE_BODY});`,
      `import { "test" as dbTest } from "./a.js"; dbTest("runs", ${BARE_BODY});`,
      `import dbTest from "./fixtures.js"; dbTest("runs", ${BARE_BODY});`,
    ].map((code) => ({ code, name: `no test of its own in ${code}` })),
  ],
});

describe("PHASE_PATTERN", () => {
  test.each([
    { description: "a phase in full", isPhase: true, text: " Given - a page" },
    { description: "a joined phase", isPhase: true, text: " When/Then - it" },
    { description: "a bare phase", isPhase: true, text: " Cleanup" },
    { description: "a phase with a colon", isPhase: true, text: " And: more" },
    { description: "a spaced join", isPhase: true, text: " Given / When - a" },
    { description: "prose", isPhase: false, text: " When the page is read" },
    { description: "a negative number", isPhase: false, text: " Then -1 is" },
    { description: "a longer word", isPhase: false, text: " Android - a page" },
    {
      description: "a later phase",
      isPhase: false,
      text: " So Given - a page",
    },
  ])("reads $description as phase: $isPhase", ({ isPhase, text }) => {
    // Given - the exported pattern, compiled as `partitionPattern` is
    const pattern = new RegExp(PHASE_PATTERN, "u");

    // When/Then - it matches only a line that opens as a phase
    expect(pattern.test(text)).toBe(isPhase);
  });
});
