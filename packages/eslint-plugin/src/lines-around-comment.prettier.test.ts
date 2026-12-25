import stylisticPlugin from "@stylistic/eslint-plugin";
import { Linter } from "eslint";
import path from "node:path";
import * as prettier from "prettier";
import tseslint from "typescript-eslint";
import { describe, expect, test } from "vitest";

import { LINES_AROUND_COMMENT } from "./lines-around-comment.ts";

/*
 * Runs `jj-kit/lines-around-comment` and Prettier over one corpus of comment
 * positions, so the rule never asks for a blank line Prettier deletes.
 *
 * - Each position is written with a blank line above its comment, then
 *   formatted with the kit's own Prettier config.
 *
 * - On Prettier's output the rule must report nothing, and stylistic's own
 *   rule must report exactly the positions where Prettier deleted the blank
 *   line, so each one shows the rule earns its exemption.
 */

/** One place a comment can sit. */
type Position = {
  /** The code, with a blank line above its comment, such as `// A.`. */
  code: string;

  /** Names the position, for the test's title. */
  description: string;

  /** Whether Prettier deletes the blank line above the comment. */
  isDeleted: boolean;

  /** Whether the code is TSX, linted and formatted as a `.tsx` file. */
  isTsx?: boolean;
};

/** A string long enough that Prettier breaks the line before it. */
const LONG = `"${"a".repeat(60)}"`;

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

/** Lints the formatted positions. */
const LINTER = new Linter({ configType: "flat" });

/**
 * Builds a config that turns on one copy of the rule, for TypeScript and TSX.
 *
 * @param plugins - the plugin to run it from, as `rule`: the kit's rule, or
 *   stylistic's own.
 * @returns the config.
 */
function lintConfig(
  plugins: NonNullable<Linter.Config["plugins"]>
): Linter.Config[] {
  return [
    {
      files: ["**/*.ts", "**/*.tsx"],
      languageOptions: { parser: tseslint.parser },
      plugins,
      rules: { "rule/lines-around-comment": ["error", KIT_OPTIONS] },
    },
  ];
}

/** The kit's rule, alone. */
const KIT_CONFIG: Linter.Config[] = lintConfig({
  rule: { rules: { "lines-around-comment": LINES_AROUND_COMMENT } },
});

/** Stylistic's own rule, alone. */
const STYLISTIC_CONFIG: Linter.Config[] = lintConfig({
  rule: stylisticPlugin,
});

/**
 * The positions, each written with a blank line above its comment.
 *
 * - The issue's union opens the list, a doc comment above its first member.
 */
const POSITIONS: Position[] = [
  {
    code: `export type T =\n\n  /** A. */\n  | "current"\n\n  /** B. */\n  | "foreign";\n`,
    description: "a union's first member, after a type alias's =",
    isDeleted: true,
  },
  {
    code: `export type T =\n  | "current"\n\n  // A.\n  | "foreign";\n`,
    description: "a union's second member",
    isDeleted: false,
  },
  {
    code: `export type T =\n\n  // A.\n  & { a: 1 }\n  & { b: 2 };\n`,
    description: "an intersection's first member",
    isDeleted: true,
  },
  {
    code: `export type T = {\n  a:\n\n    /** A. */\n    | "x"\n    | "y";\n};\n`,
    description: "a property's union type, after :",
    isDeleted: true,
  },
  {
    code: `export const X =\n\n  // A.\n  ${LONG} + ${LONG};\n`,
    description: "a variable's value, after =",
    isDeleted: true,
  },
  {
    code: `let x = "";\nx +=\n\n  // A.\n  ${LONG} + ${LONG};\nexport { x };\n`,
    description: "an assigned value, after +=",
    isDeleted: true,
  },
  {
    code: `foo(\n\n  // A.\n  1,\n  2\n);\n`,
    description: "a call's first argument, after (",
    isDeleted: true,
  },
  {
    code: `foo(\n  1,\n\n  // A.\n  2\n);\n`,
    description: "a call's second argument, after ,",
    isDeleted: false,
  },
  {
    code: `export const a = [\n  1,\n\n  // A.\n  2,\n];\n`,
    description: "an array's second element, after ,",
    isDeleted: false,
  },
  {
    code: `import {\n\n  // A.\n  readFileSync,\n  writeFileSync,\n} from "node:fs";\nexport { readFileSync, writeFileSync };\n`,
    description: "an import's first specifier, after {",
    isDeleted: true,
  },
  {
    code: `export type T = [\n\n  // A.\n  string,\n  number,\n];\n`,
    description: "a tuple type's first element, after [",
    isDeleted: true,
  },
  {
    code: `export type T<\n\n  // A.\n  A extends string = ${LONG},\n  B extends string = ${LONG},\n> = [A, B];\n`,
    description: "a type parameter, after <",
    isDeleted: true,
  },
  {
    code: `export type T<\n  A extends string = ${LONG},\n\n  // A.\n  B extends string = ${LONG},\n> = [A, B];\n`,
    description: "a second type parameter, after ,",
    isDeleted: true,
  },
  {
    code: `export type T = Map<\n  ${LONG},\n\n  // A.\n  ${LONG}\n>;\n`,
    description: "a second type argument, after ,",
    isDeleted: true,
  },
  {
    code: `export const f = (): number =>\n\n  // A.\n  1;\n`,
    description: "an arrow's body, after =>",
    isDeleted: true,
  },
  {
    code: `export const v =\n  Math.random() > 0.5 &&\n\n  // A.\n  ${LONG} + ${LONG};\n`,
    description: "an operand, after &&",
    isDeleted: true,
  },
  {
    code: `export const v = ${LONG} as\n\n  // A.\n  string;\n`,
    description: "a type, after as",
    isDeleted: true,
  },
  {
    code: "export const s = `${\n\n  // A.\n  1\n}`;\n",
    description: "a template's expression, after ${",
    isDeleted: true,
  },
  {
    code: `export const e = (\n  <div\n\n    // A.\n    id=${LONG}\n    title=${LONG}\n  />\n);\n`,
    description: "a JSX element's first attribute",
    isDeleted: true,
    isTsx: true,
  },
  {
    code: `export const e = (\n  <div\n    disabled\n\n    // A.\n    id=${LONG}\n    title=${LONG}\n  />\n);\n`,
    description: "a JSX attribute after a bare one",
    isDeleted: false,
    isTsx: true,
  },
  {
    code: `export const v = [1, 2]\n  .map((x) => x)\n\n  // A.\n  .filter(Boolean);\n`,
    description: "a member chain's link, after )",
    isDeleted: false,
  },
  {
    code: `export const a = 1;\n\n// A.\nexport const b = 2;\n`,
    description: "a statement",
    isDeleted: false,
  },
];

describe("lines-around-comment against Prettier", () => {
  test.each(POSITIONS)("$description", async (position) => {
    // Given - the position, formatted by the kit's own config
    const filePath = path.join(
      import.meta.dirname,
      position.isTsx === true ? "corpus.tsx" : "corpus.ts"
    );

    const options = await prettier.resolveConfig(filePath);

    const formatted = await prettier.format(position.code, {
      ...options,
      filepath: filePath,
    });

    // When - the kit's rule and stylistic's lint Prettier's output
    const kitMessages = LINTER.verify(formatted, KIT_CONFIG, filePath);

    const stylisticMessages = LINTER.verify(
      formatted,
      STYLISTIC_CONFIG,
      filePath
    );

    // Then - the kit's agrees with Prettier; stylistic's, only where it deleted
    expect(kitMessages).toStrictEqual([]);
    expect(stylisticMessages.length > 0).toBe(position.isDeleted);
  });
});
