import kitPlugin from "@jjloneman/jj-kit-eslint-plugin";
import vitestPlugin from "@vitest/eslint-plugin";
import { Linter } from "eslint";
import * as prettier from "prettier";
import { describe, expect, test } from "vitest";

import { fixProject, lintProject, source } from "./lint.ts";

/** Typed linting starts a TypeScript program per run, so allow it time. */
const TIMEOUT = 60_000;

/** The test body every call shape below shares, with no phase in it. */
const BODY = "() => { run(); }";

/** The rules that ask for a blank line above a comment. */
const SPACING_RULES: ReadonlySet<null | string> = new Set([
  "jj-kit/lines-around-comment",
  "jj-kit/test-phase-comments",
]);

/**
 * Writes a one-test file around a body's lines, as Prettier leaves it.
 *
 * @param lines - the body's lines.
 * @returns the file's text.
 */
function testFile(...lines: string[]): string {
  return source(
    'import { expect, test } from "vitest";',
    "",
    'test("adds", () => {',
    ...lines.map((line) => (line === "" ? "" : `  ${line}`)),
    "});"
  );
}

describe("a test's phase comments", { timeout: TIMEOUT }, () => {
  test.each([
    {
      description: "phases stacked with no code between",
      lines: [
        "// Given - one",
        "// When - adding one",
        "// Then - it's two",
        "expect(1 + 1).toBe(2);",
      ],
      reported: [5, 6],
    },
    {
      description: "lesser and joined phases stacked",
      lines: [
        "// Setup - a sum",
        "// Given/When - one and one",
        "// And - no more",
        "// Then - it's two",
        "expect(1 + 1).toBe(2);",
      ],
      reported: [5, 6, 7],
    },
    {
      description: "a phase right under code",
      lines: [
        "// Given - one",
        "const one = 1;",
        "// Then - it's one",
        "expect(one).toBe(1);",
      ],
      reported: [6],
    },
    {
      description: "a phase under a comment after code",
      lines: [
        "// Given - one",
        "const one = 1; // the first",
        "// Then - it's one",
        "expect(one).toBe(1);",
      ],
      reported: [6],
    },
    {
      description: "a phase under a comment inside the code above",
      lines: [
        "// Given - one",
        "const one = Number(/* text */ 1);",
        "// Then - it's one",
        "expect(one).toBe(1);",
      ],
      reported: [6],
    },
    {
      description: "a phase that opens its block, under a commented line,",
      lines: [
        "// Given - one",
        "const one = 1;",
        "",
        "if (one /* always */) {",
        "  // Then - it's one",
        "  expect(one).toBe(1);",
        "}",
      ],
      reported: [],
    },
    {
      description: "phases that need nothing",
      lines: [
        "// Given - one",
        "const one = 1;",
        "",
        "// Then - it's one",
        "expect(one).toBe(1);",
      ],
      reported: [],
    },
  ])(
    "report $description once each, and settle in one fix",
    async ({ lines, reported }) => {
      // Given - a test file with those phases
      const files = { "src/a.test.ts": testFile(...lines) };

      // When - it's linted, then fixed and formatted
      const reports = await lintProject({ files, options: { vitest: true } });
      const fixed = await fixProject({ files, options: { vitest: true } });

      const output = fixed.outputs["src/a.test.ts"] ?? "";
      const formatted = await prettier.format(output, { parser: "typescript" });

      // Then - one rule reports each missing blank line
      expect(
        reports
          .filter(({ ruleId }) => SPACING_RULES.has(ruleId))
          .map(({ line }) => line)
      ).toStrictEqual(reported);

      // And - nothing is left to report, no phase was folded into a block, and
      // Prettier keeps the fix
      expect(
        fixed.reports.filter(({ ruleId }) => ruleId?.startsWith("jj-kit/"))
      ).toStrictEqual([]);

      expect(output).not.toContain("/*\n");
      expect(formatted).toBe(output);
    }
  );

  test("stay apart when they're malformed, so each is reported", async () => {
    // Given - three stacked phases with no description
    const files = {
      "src/a.test.ts": testFile(
        "// Given",
        "// When",
        "// Then",
        "expect(1).toBe(1);"
      ),
    };

    // When - the file is fixed
    const { outputs, reports } = await fixProject({
      files,
      options: { vitest: true },
    });

    // Then - each is still a comment of its own, spaced, and still reported
    expect(outputs["src/a.test.ts"]).toBe(
      testFile("// Given", "", "// When", "", "// Then", "expect(1).toBe(1);")
    );

    expect(
      reports
        .filter(({ ruleId }) => ruleId === "jj-kit/test-phase-comments")
        .map(({ line }) => line)
    ).toStrictEqual([4, 6, 8]);
  });

  test("are asked for in a .js file the repo's globs name", async () => {
    // Given - a JavaScript test with no phase, and one with a phase under code
    const files = {
      "src/bare.test.js": testFile("expect(1).toBe(1);"),
      "src/spaced.test.js": testFile(
        "const one = 1;",
        "// Then - it's one",
        "expect(one).toBe(1);"
      ),
    };

    // When - they're linted with a glob that names `.js` tests
    const reports = await lintProject({
      files,
      options: { vitest: ["**/*.test.js"] },
    });

    // Then - the bare test is reported, and the missing blank line isn't,
    // since `lines-around-comment` reads only the kit's TypeScript files
    expect(
      reports.filter(({ ruleId }) => ruleId?.startsWith("jj-kit/"))
    ).toStrictEqual([
      {
        file: "src/bare.test.js",
        line: 3,
        ruleId: "jj-kit/test-phase-comments",
      },
    ]);
  });
});

/*
 * Runs `test-phase-comments` and a rule of `@vitest/eslint-plugin`'s that
 * reports every test outside a `describe` over one list of calls, so the two
 * agree on what a test is but where a row says why not.
 */
describe("the calls test-phase-comments reads as tests", () => {
  test.each([
    { description: `test("a", ${BODY});` },
    { description: `test("a", { timeout: 1 }, ${BODY});` },
    { description: `test("a", ${BODY}, 1000);` },
    { description: `test.only("a", ${BODY});` },
    { description: `test.concurrent.skip("a", ${BODY});` },
    { description: `test.each([1])("a", ${BODY});` },
    { description: `test.each\`a\n\${1}\`("a", ${BODY});` },
    { description: `test.for([1])("a", ${BODY});` },
    { description: `test.concurrent.for([1])("a", ${BODY});` },
    { description: `test.skipIf(true)("a", ${BODY});` },
    { description: `test.runIf(true).each([1])("a", ${BODY});` },
    { description: `const db = test.extend({}); db("a", ${BODY});` },
    { description: `const db = test.extend({}).extend({}); db("a", ${BODY});` },
    {
      description: `const a = test.extend({}); const b = a.extend({}); b("a", ${BODY});`,
    },
    { description: `renamed("a", ${BODY});` },
    { description: `run("a", ${BODY});` },
    { description: `test.extend("a", ${BODY});` },
    { description: `/a/.test("a", ${BODY});` },
    {
      description: 'test("a", run);',
      onlyIn: "vitest",
      why: "no function to read",
    },
    {
      description: 'test.todo("a");',
      onlyIn: "vitest",
      why: "no function to read",
    },
    {
      description: `test.beforeEach(${BODY});`,
      onlyIn: "vitest",
      why: "Vitest's rule reports hooks too",
    },
    {
      description: `const db = test.extend({}).override({}); db("a", ${BODY});`,
      onlyIn: "kit",
      why: "Vitest's rule doesn't follow override",
    },
    {
      description: `{ const test = run; test("a", ${BODY}); }`,
      onlyIn: "kit",
      why: "the kit goes by name",
    },
  ])(
    "match Vitest's own plugin on $description",
    ({ description: call, onlyIn }) => {
      // Given - the call, in a file that imports Vitest's `test`
      const code = `import { it as renamed, test } from "vitest";\n${call}`;

      // When - both rules read it
      const ruleIds = new Linter({ configType: "flat" })
        .verify(code, {
          plugins: { "jj-kit": kitPlugin, vitest: vitestPlugin },
          rules: {
            "jj-kit/test-phase-comments": "error",
            "vitest/require-top-level-describe": "error",
          },
        })
        .map(({ ruleId }) => ruleId);

      const isKit = ruleIds.includes("jj-kit/test-phase-comments");
      const isVitest = ruleIds.includes("vitest/require-top-level-describe");

      // Then - they agree, unless the row says which one alone reads it
      expect({ isKit, isVitest }).toStrictEqual({
        isKit: onlyIn === undefined ? isVitest : onlyIn === "kit",
        isVitest: onlyIn === undefined ? isKit : onlyIn === "vitest",
      });
    }
  );
});

/*
 * Runs `table-test-description` over tables of `describe` blocks, each around
 * a test, which `@vitest/eslint-plugin` reports only when it doesn't read the
 * call around it as a `describe`.
 */
describe("the describe tables table-test-description reads", () => {
  test.each([
    { description: "describe.each([1])" },
    { description: "describe.for([1])" },
    { description: "describe.only.each([1])" },
    { description: "describe.concurrent.for([1])" },
    { description: "describe.shuffle.each([1])" },
    { description: "describe.skipIf(true).each([1])" },
    { description: "describe.runIf(true).each([1])" },
    { description: "describe.each`a\n${1}`" },
    { description: "renamed.each([1])" },
    { description: "run.each([1])" },
    {
      description: "suite.each([1])",
      isKitOnly: true,
      why: "Vitest's rule doesn't know suite",
    },
    {
      description: "test.describe.each([1])",
      isKitOnly: true,
      why: "Vitest's rule doesn't know test.describe",
    },
  ])(
    "match Vitest's own plugin on $description",
    ({ description: table, isKitOnly = false }) => {
      // Given - a test inside the table, in a file that imports Vitest's names
      const code = [
        'import { describe as renamed, describe, suite, test } from "vitest";',
        `${table}("a", () => { test("b", run); });`,
      ].join("\n");

      // When - both rules read it
      const ruleIds = new Linter({ configType: "flat" })
        .verify(code, {
          plugins: { "jj-kit": kitPlugin, vitest: vitestPlugin },
          rules: {
            "jj-kit/table-test-description": "error",
            "vitest/require-top-level-describe": "error",
          },
        })
        .map(({ ruleId }) => ruleId);

      const isKit = ruleIds.includes("jj-kit/table-test-description");
      const isVitest = !ruleIds.includes("vitest/require-top-level-describe");

      // Then - they agree, unless the row says only the kit reads it
      expect(isKit).toBe(isVitest || isKitOnly);
      expect(isVitest && isKitOnly).toBe(false);
    }
  );
});
