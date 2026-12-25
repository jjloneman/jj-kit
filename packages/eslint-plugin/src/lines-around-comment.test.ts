import { RuleTester } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import {
  BEFORE,
  LINES_AROUND_COMMENT,
  linesAroundComment,
} from "./lines-around-comment.ts";

/*
 * RuleTester calls `describe` and `it` itself, so hand it Vitest's.
 *
 * - The cases parse as TSX, so a type, a type parameter and a JSX element all
 *   read as they do in a repo's own files.
 */
RuleTester.describe = describe;
RuleTester.it = test;
RuleTester.itOnly = test.only;

/** Runs the rule's cases, one Vitest test each, as TSX. */
const RULE_TESTER = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

/** The options `jj-kit-eslint-config` turns the rule on with. */
const KIT_OPTIONS = {
  allowArrayStart: true,
  allowBlockStart: true,
  allowClassStart: true,
  allowEnumStart: true,
  allowInterfaceStart: true,
  allowModuleStart: true,
  allowObjectStart: true,
  allowTypeStart: true,
  beforeBlockComment: true,
  beforeLineComment: true,
};

/** One missing blank line above a comment. */
const MISSING_BEFORE = { messageId: BEFORE };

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
function withKitOptions<Case extends RuleTester.ValidTestCase>(
  testCase: Case
): Case {
  return { ...testCase, options: testCase.options ?? [KIT_OPTIONS] };
}

describe("lines-around-comment", () => {
  test("declares stylistic's own messages", () => {
    // Given - stylistic's lines-around-comment, which the rule runs inside it

    // When - its messages are compared with the rule's

    // Then - they match, so every report it passes through has its message
    expect(LINES_AROUND_COMMENT.meta.messages).toStrictEqual(
      linesAroundComment().meta.messages
    );
  });

  test("takes stylistic's own options schema", () => {
    // Given - the rule and stylistic's lines-around-comment

    // When - their schemas are compared

    // Then - they're one object, so the rule takes the same options
    expect(LINES_AROUND_COMMENT.meta.schema).toBe(
      linesAroundComment().meta.schema
    );
  });
});

RULE_TESTER.run("lines-around-comment", LINES_AROUND_COMMENT, {
  invalid: [
    {
      code: source("const a = 1;", "// A.", "const b = 2;"),
      errors: [{ ...MISSING_BEFORE, line: 2 }],
      name: "a comment right under a statement",
      output: source("const a = 1;", "", "// A.", "const b = 2;"),
    },
    {
      code: source("foo(", "  1,", "  // A.", "  2", ");"),
      errors: [MISSING_BEFORE],
      name: "a comment after a call's comma",
      output: source("foo(", "  1,", "", "  // A.", "  2", ");"),
    },
    {
      code: source("const a = [", "  1,", "  /** A. */", "  2,", "];"),
      errors: [MISSING_BEFORE],
      name: "a block comment after an array's comma",
      output: source("const a = [", "  1,", "", "  /** A. */", "  2,", "];"),
    },
    {
      code: source("const v = [1]", "  .map((x) => x)", "  // A.", "  .at(0);"),
      errors: [MISSING_BEFORE],
      name: "a comment after a member chain's )",
      output: source(
        "const v = [1]",
        "  .map((x) => x)",
        "",
        "  // A.",
        "  .at(0);"
      ),
    },
    {
      code: source("const v = Math.", "  // A.", "  random();"),
      errors: [MISSING_BEFORE],
      name: "a comment after a .",
      output: source("const v = Math.", "", "  // A.", "  random();"),
    },
    {
      code: source("type T =", '  | "a"', "  // A.", '  | "b";'),
      errors: [MISSING_BEFORE],
      name: "a comment above a union's second member",
      output: source("type T =", '  | "a"', "", "  // A.", '  | "b";'),
    },
    {
      code: source("<div", "  disabled", "  // A.", '  id="a"', "/>;"),
      errors: [MISSING_BEFORE],
      name: "a comment after a bare JSX attribute",
      output: source("<div", "  disabled", "", "  // A.", '  id="a"', "/>;"),
    },
    {
      code: source("const v = maybe!", "  // A.", "  .map((x) => x);"),
      errors: [MISSING_BEFORE],
      name: "a comment after a non-null !",
      output: source("const v = maybe!", "", "  // A.", "  .map((x) => x);"),
    },
    {
      code: source("let i = 0", "i++", "// A.", "foo(i)"),
      errors: [MISSING_BEFORE],
      name: "a comment after a postfix ++, with no semicolons",
      output: source("let i = 0", "i++", "", "// A.", "foo(i)"),
    },
    {
      code: source("type A = Array<string>", "// A.", "type B = number"),
      errors: [MISSING_BEFORE],
      name: "a comment after a > closing type arguments, with no semicolons",
      output: source("type A = Array<string>", "", "// A.", "type B = number"),
    },
    {
      code: source("let as = 1", "as", "// A.", "foo(as)"),
      errors: [MISSING_BEFORE],
      name: "a comment after a variable named as, with no semicolons",
      output: source("let as = 1", "as", "", "// A.", "foo(as)"),
    },
    {
      code: source(
        "switch (k) {",
        "  case 1:",
        "  // A.",
        "  case 2:",
        "    foo();",
        "}"
      ),
      errors: [MISSING_BEFORE],
      name: "a comment above a case, under an empty case",
      output: source(
        "switch (k) {",
        "  case 1:",
        "",
        "  // A.",
        "  case 2:",
        "    foo();",
        "}"
      ),
    },
    {
      code: source("const a = 1;", "// A.", "const b = 2;"),
      errors: [
        { ...MISSING_BEFORE, line: 2 },
        { line: 2, messageId: "after" },
      ],
      name: "a missing line after a comment, which it passes through",
      options: [{ ...KIT_OPTIONS, afterLineComment: true }],
      output: source("const a = 1;", "", "// A.", "", "const b = 2;"),
    },
  ].map(withKitOptions),
  valid: [
    {
      code: source(
        "type SkillState =",
        "  /** It matches the installed version's text. */",
        '  | "current"',
        "",
        "  /** Something is there that `okf init` didn't write. */",
        '  | "foreign";'
      ),
      name: "a doc comment above a union's first member, after =",
    },
    {
      code: source("const x =", "  // A.", '  "a";'),
      name: "a comment after a variable's =",
    },
    {
      code: source("let x = 0;", "x +=", "  // A.", "  1;"),
      name: "a comment after +=",
    },
    {
      code: source("foo(", "  // A.", "  1", ");"),
      name: "a comment before a call's first argument",
    },
    {
      code: source("import {", "  // A.", "  a,", '} from "a";'),
      name: "a comment before an import's first specifier",
    },
    {
      code: source("type T = [", "  // A.", "  string,", "];"),
      name: "a comment before a tuple type's first element",
    },
    {
      code: source("type T<", "  // A.", "  A,", "> = A;"),
      name: "a comment before a type parameter",
    },
    {
      code: source("type T<", "  A,", "  // A.", "  B,", "> = [A, B];"),
      name: "a comment after a type parameter's comma",
    },
    {
      code: source("type T = Map<", "  string,", "  // A.", "  number", ">;"),
      name: "a comment after a type argument's comma",
    },
    {
      code: source("let a = 0;", "a = 1,", "  // A.", "  a = 2;"),
      name: "a comment after a sequence's comma",
    },
    {
      code: source("type T = {", "  a:", "    // A.", "    string;", "};"),
      name: "a comment after a property type's :",
    },
    {
      code: source("const f = (): number =>", "  // A.", "  1;"),
      name: "a comment after =>",
    },
    {
      code: source("const v = a &&", "  // A.", "  b;"),
      name: "a comment after &&",
    },
    {
      code: source('const v = "a" as', "  // A.", "  string;"),
      name: "a comment after as",
    },
    {
      code: source('const v = "a" satisfies', "  // A.", "  string;"),
      name: "a comment after satisfies",
    },
    {
      code: source("const v = a in", "  // A.", "  b;"),
      name: "a comment after in",
    },
    {
      code: source("const s = `${", "  // A.", "  1", "}`;"),
      name: "a comment after a template's ${",
    },
    {
      code: source("<div", "  // A.", '  id="a"', "/>;"),
      name: "a comment before a JSX element's first attribute",
    },
    {
      code: source("<div", "  // A.", "/>;"),
      name: "a comment in a JSX element with no attributes",
    },
    {
      code: source("<div></div", "  // A.", ">;"),
      name: "a comment in a JSX closing element, which has no attributes",
    },
    {
      code: source("const a = 1;", "", "// A.", "const b = 2;"),
      name: "a comment with a blank line above it",
    },
  ].map(withKitOptions),
});
