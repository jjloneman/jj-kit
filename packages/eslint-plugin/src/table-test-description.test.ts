import { Linter, RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, test, TestRunner } from "vitest";

import { TABLE_TEST_DESCRIPTION } from "./table-test-description.ts";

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

/** TypeScript's parser, for the cases with a cast. */
const TYPESCRIPT = { parser: tseslint.parser };

/** One table whose title the rule reports. */
const TITLE = [{ messageId: "title" }];

/** One row, or a template, with no `description`. */
const ROW = [{ messageId: "row" }];

/** A row with a description, as most cases need one. */
const DESCRIBED = '[{ description: "a page" }]';

/** Titles for the rule and Vitest's own formatter to agree on. */
const TITLES = [
  "reads $description",
  "$description",
  "$description: reads it",
  "$description's page",
  "$description-page",
  "($description)",
  "a$description",
  "%s and $description",
  "$name, $description",
  "100%$description",
  "100%% $description",
  "%#$description",
  "$description%#",
  "$description%s",
  "$description.",
  "$descriptions",
  "$description2",
  "$description_",
  "$descriptioné",
  "$$description",
  "$name.$description",
  "$Description",
  "$ description",
  "description",
  "",
].map((title) => ({ description: JSON.stringify(title), title }));

RULE_TESTER.run("table-test-description", TABLE_TEST_DESCRIPTION, {
  invalid: [
    {
      code: 'test.each([{ status: 1 }])("reads $status", run);',
      errors: [{ column: 28, endColumn: 43, line: 1, messageId: "title" }],
      name: "a title built from another field, underlined",
    },
    {
      code: `test.each([\n  { description: "a" },\n  { status: 1 },\n])("reads $description", run);`,
      errors: [{ column: 3, endColumn: 16, line: 3, messageId: "row" }],
      name: "a row with no description, underlined",
    },
    ...[
      'test.each(["a", "b"])("reads %s", run);',
      'test.each([["a", 1]])("reads %s", run);',
      'test.each(ROWS)("reads $args.0", run);',
      'test.each(ROWS)("reads $description.", run);',
      "test.each(ROWS)(`reads $status`, run);",
      'test.each(ROWS)("reads " + "$status", run);',
      'test.for(ROWS)("reads $status", run);',
      'it.each(ROWS)("reads $status", run);',
      'test.only.each(ROWS)("reads $status", run);',
      'test.runIf(true).each(ROWS)("reads $status", run);',
      'const db = test.extend({}); db.each(ROWS)("reads $status", run);',
      'describe.each(ROWS)("reads $status", run);',
      'describe.for(ROWS)("reads $status", run);',
      'describe.shuffle.each(ROWS)("reads $status", run);',
      'describe.skipIf(true).each(ROWS)("reads $status", run);',
      'suite.each(ROWS)("reads $status", run);',
      'import { describe as unit } from "vitest"; unit.each(ROWS)("a", run);',
      'test.describe.each(ROWS)("reads $status", run);',
      'test.suite.only.for(ROWS)("reads $status", run);',
      'const db = test.extend({}); db.describe.each(ROWS)("a", run);',
      'const db = test.scoped({}); db.each(ROWS)("a", run);',
      "test.each(ROWS)(`$description\\u0073`, run);",
      'test.each`a\n${1}`("reads $a", run);',
    ].map((code) => ({ code, errors: TITLE, name: `the title in ${code}` })),
    ...[
      'test.each(["a"])("$description", run);',
      'test.each([`a`])("$description", run);',
      'test.each([-1])("$description", run);',
      'test.each([[]])("$description", run);',
      'test.each([[, 1]])("$description", run);',
      'test.each([["a", 1]])("$description", run);',
      'test.each([[{ a: 1 }]])("$description", run);',
      'test.each([[[{ description: "a" }]]])("$description", run);',
      'test.each([{}])("$description", run);',
      'test.each([{ "status": 1 }])("$description", run);',
      'test.each([{ 1: 1 }])("$description", run);',
      'test.each`a | b\n${1} | ${2}`("$description", run);',
      'test.each`a | descriptions\n${1} | ${2}`("$description", run);',
      'test.each`a | b\n${1} | ${2}\n description`("$description", run);',
      'test.each`a |\tdescription\n${1} | ${2}`("$description", run);',
      'test.each`description\t| a\n${1} | ${2}`("$description", run);',
      'test.each`description | \\u\n${"b"} | ${1}`("$description", run);',
    ].map((code) => ({ code, errors: ROW, name: `the row in ${code}` })),
    {
      code: 'test.each([{ a: 1 } as Row] as const)("$description", run);',
      errors: ROW,
      languageOptions: TYPESCRIPT,
      name: "a row under a cast",
    },
    {
      code: 'test.each<Row>([{ a: 1 }] satisfies Row[])("$description", run);',
      errors: ROW,
      languageOptions: TYPESCRIPT,
      name: "a row in a list under satisfies",
    },
  ],
  valid: [
    ...[
      `test.each(${DESCRIBED})("reads $description", run);`,
      `test.each(${DESCRIBED})("$description's text", run);`,
      `test.each(${DESCRIBED})(\`reads $description\`, run);`,
      `test.each(${DESCRIBED})(\`$descript\\u0069on\`, run);`,
      `test.each(${DESCRIBED})("reads " + "$description", run);`,
      `test.each(${DESCRIBED})(\`\${unit} reads $description\`, run);`,
      `describe.each(${DESCRIBED})("$description", run);`,
      'test.each([{ "description": "a" }])("$description", run);',
      'test.each([{ description }])("$description", run);',
      'test.each([{ get description() { return "a"; } }])("$description", run);',
      'test.each([[{ description: "a" }, 1]])("$description", run);',
      'test.each`a | description\n${1} | ${"b"}`("$description", run);',
      'test.each`\n  description | a\n  ${"b"} | ${1}\n`("$description", run);',
      'test.each`description\n${"b"}`("$description", run);',
      'test.each`description\t\n${"b"}\n${"c"}`("$description", run);',
    ].map((code) => ({ code, name: `a described table in ${code}` })),
    ...[
      'test.each(ROWS)("$description", run);',
      'test.each(ROWS.map(toRow))("$description", run);',
      'test.each([row, toRow(1), ...ROWS])("$description", run);',
      'test.each([[...row]])("$description", run);',
      'test.each([, { description: "a" }])("$description", run);',
      'test.each([{ ...row }])("$description", run);',
      'test.each([{ [key]: 1 }])("$description", run);',
    ].map((code) => ({ code, name: `rows it can't read in ${code}` })),
    ...[
      "test.each(ROWS)(title, run);",
      "test.each(ROWS)(`reads ${title}`, run);",
      'test.each(ROWS)(title + " is read", run);',
      'test.each(ROWS)("reads " + title, run);',
      "test.each(ROWS)(1 - 2, run);",
      "describe.each(ROWS)(Reader, run);",
    ].map((code) => ({ code, name: `a title it can't read in ${code}` })),
    ...[
      'test("reads %s", run);',
      'test.skipIf(true)("reads", run);',
      "test.each(ROWS);",
      "test.each(ROWS)();",
      'test.each()("reads", run);',
      'test.shuffle.each(ROWS)("reads", run);',
      'run.each(ROWS)("reads", run);',
      'test.map(ROWS)("reads", run);',
      'each(ROWS)("reads", run);',
      'const each = test.each(ROWS); each("reads", run);',
    ].map((code) => ({ code, name: `no table of its own in ${code}` })),
  ],
});

describe("the titles it takes", () => {
  test.each(TITLES)(
    "match those Vitest fills in: $description",
    ({ title }) => {
      // Given - Vitest's own formatter, keeping the names it writes
      const names: string[] = [];

      const collect = TestRunner.createTaskCollector((name: string) => {
        names.push(name);
      });

      // When - Vitest names a row by the title, and the rule reads it
      collect.each([{ description: "<filled>" }])(title, () => undefined);

      const reports = new Linter().verify(
        `test.each(ROWS)(${JSON.stringify(title)}, run);`,
        {
          plugins: {
            kit: {
              rules: { "table-test-description": TABLE_TEST_DESCRIPTION },
            },
          },
          rules: { "kit/table-test-description": "error" },
        }
      );

      // Then - the rule passes the title only when Vitest filled it in
      expect(names).toHaveLength(1);
      expect(reports).toHaveLength(names[0]?.includes("<filled>") ? 0 : 1);
    }
  );
});
