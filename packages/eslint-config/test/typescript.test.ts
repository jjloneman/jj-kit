import perfectionistPlugin from "eslint-plugin-perfectionist";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { createConfig } from "../src/index.ts";
import { MODULE_GROUPS } from "../src/typescript.ts";
import { fixProject, lintProject, reportsOf, source } from "./lint.ts";

/**
 * The rules that judge a blank line inside an import group, and `null` for a
 * fatal error, which would skip a file's rules unseen.
 */
const IMPORT_COMMENT_RULES: (null | string)[] = [
  "jj-kit/lines-around-comment",
  "jj-kit/no-blank-line-in-import-group",
  "perfectionist/sort-imports",
  null,
];

/** The rules that want blank lines around comments and padded statements. */
const PADDING: ReadonlySet<string> = new Set([
  "@stylistic/padding-line-between-statements",
  "jj-kit/lines-around-comment",
]);

/** Typed linting starts a TypeScript program per test, so allow it time. */
const TIMEOUT = 60_000;

describe("createConfig's TypeScript", { timeout: TIMEOUT }, () => {
  test("restates perfectionist's own sort-imports options", () => {
    // Given - the options the kit's sort-imports entry restates

    // When - they're compared with the preset's own entry

    // Then - they match, so imports sort like every other perfectionist rule
    expect(
      perfectionistPlugin.configs["recommended-alphabetical"]
    ).toHaveProperty(
      ["rules", "perfectionist/sort-imports"],
      ["error", { order: "asc", type: "alphabetical" }]
    );
  });

  test("restates perfectionist's own sort-modules groups", () => {
    // Given - the groups the main-last config restates

    // When - they're compared with the rule's own defaults

    // Then - they match, so main-last scripts sort like every other file
    expect(perfectionistPlugin).toHaveProperty(
      ["rules", "sort-modules", "defaultOptions", 0, "groups"],
      MODULE_GROUPS
    );
  });

  test("lints a clean file with no messages", async () => {
    // Given - a file that follows every rule
    const files = {
      "src/clean.ts": source(
        "/**",
        " * Doubles a number.",
        " *",
        " * @param value - the number to double.",
        " * @returns twice the number.",
        " */",
        "export function double(value: number): number {",
        "  return value * 2;",
        "}"
      ),
    };

    // When - it's linted with the defaults
    const reports = await lintProject({ files });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });

  test("names booleans as questions, but not destructured ones", async () => {
    // Given - a boolean local without a prefix, and destructured booleans
    const files = {
      "src/naming.ts": source(
        "declare const PROPS: { isShown: boolean; visible: boolean };",
        "",
        "const { visible } = PROPS;",
        "",
        "export function render({ enabled }: { enabled: boolean }): boolean {",
        "  const { isShown } = PROPS;",
        "  const ok = enabled && isShown && visible;",
        "",
        "  return ok;",
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "@typescript-eslint/naming-convention",
    });

    // Then - only the plain local is reported
    expect(reports).toStrictEqual(["src/naming.ts:7"]);
  });

  test.each([
    {
      description: "a separate type import beside a value import",
      importLines: [
        'import type { Shape } from "./shape.ts";',
        "",
        'import { SQUARE } from "./shape.ts";',
      ],
      ruleId: "no-duplicate-imports",
    },
    {
      description: "an import of inline types alone",
      importLines: ['import { type Shape } from "./shape.ts";'],
      ruleId: "@typescript-eslint/no-import-type-side-effects",
    },
  ])("reports $description", async ({ importLines, ruleId }) => {
    // Given - a module of a type and a value, and a file importing it
    const files = {
      "src/shape.ts": source(
        "/** A shape's name. */",
        "export type Shape = string;",
        "",
        "/** The square's name. */",
        'export const SQUARE: Shape = "square";'
      ),
      "src/use.ts": source(
        ...importLines,
        "",
        "/** The shape drawn first. */",
        'export const FIRST: Shape = "circle";'
      ),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId });

    // Then - the import is reported
    expect(reports).toStrictEqual([`src/use.ts:${String(importLines.length)}`]);
  });

  test("imports a type and a value of one module once", async () => {
    // Given - a type and a value imported together, the type inline
    const files = {
      "src/shape.ts": source(
        "/** A shape's name. */",
        "export type Shape = string;",
        "",
        "/** The square's name. */",
        'export const SQUARE: Shape = "square";'
      ),
      "src/use.ts": source(
        'import { type Shape, SQUARE } from "./shape.ts";',
        "",
        "/** The shapes drawn, in order. */",
        "export const SHAPES: Shape[] = [SQUARE];"
      ),
    };

    // When - it's linted
    const reports = await lintProject({ files });

    // Then - nothing is reported
    expect(reports).toStrictEqual([]);
  });

  test("takes a repo's own boolean prefixes", async () => {
    // Given - a boolean named with `did`, which the repo's list leaves out
    const files = {
      "src/prefix.ts": source(
        "export function check(didRun: boolean): boolean {",
        "  return didRun;",
        "}"
      ),
    };

    // When - it's linted with only `has` and `is`
    const reports = await reportsOf({
      files,
      options: { booleanPrefixes: ["has", "is"] },
      ruleId: "@typescript-eslint/naming-convention",
    });

    // Then - the parameter is reported
    expect(reports).toStrictEqual(["src/prefix.ts:1"]);
  });

  test("keeps an unused name that opens with an underscore", async () => {
    // Given - an unused tuple element, parameter and variable, each `_`-named
    const files = {
      "src/unused.ts": source(
        "export function second(_first: number, pair: number[]): number {",
        "  const [_skipped, kept = 0] = pair;",
        "  const _unused = 1;",
        "",
        "  return kept;",
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "@typescript-eslint/no-unused-vars",
    });

    // Then - none is reported
    expect(reports).toStrictEqual([]);
  });

  test("wants blank lines around comments and padded statements", async () => {
    // Given - a comment and a wrapped call, each right after a statement
    const files = {
      "src/padding.ts": source(
        "export function total(values: number[]): number {",
        "  const first = values[0] ?? 0;",
        "  // Then the rest.",
        "  const rest = values.slice(1);",
        "  rest.forEach((value) => {",
        "    console.info(value);",
        "  });",
        "  return first + rest.length;",
        "}"
      ),
    };

    // When - it's linted
    const reports = await lintProject({ files });

    // Then - the comment and the wrapped call are both reported
    expect(
      reports.filter(({ ruleId }) => ruleId !== null && PADDING.has(ruleId))
    ).toStrictEqual([
      {
        file: "src/padding.ts",
        line: 3,
        ruleId: "jj-kit/lines-around-comment",
      },
      {
        file: "src/padding.ts",
        line: 5,
        ruleId: "@stylistic/padding-line-between-statements",
      },
      {
        file: "src/padding.ts",
        line: 8,
        ruleId: "@stylistic/padding-line-between-statements",
      },
    ]);
  });

  test("lets a comment open a value, as Prettier leaves it", async () => {
    // Given - doc comments above a union's members, the first right after =
    const files = {
      "src/union.ts": source(
        "/** Where an installed `SKILL.md` stands. */",
        "export type SkillState =",
        "  /** It matches the installed version's text. */",
        '  | "current"',
        "",
        "  /** Something is there that `okf init` didn't write. */",
        '  | "foreign";'
      ),
    };

    // When - it's linted and fixed
    const { outputs, reports } = await fixProject({ files });

    // Then - nothing is reported, and the file stays as Prettier wrote it
    expect(reports).toStrictEqual([]);
    expect(outputs["src/union.ts"]).toBe(files["src/union.ts"]);
  });

  test("wants a long comment as a block, but a test's phases apart", async () => {
    // Given - three stacked lines, their block form, and stacked phases
    const files = {
      "src/block.ts": source(
        "/*",
        " * One.",
        " * Two.",
        " * Three.",
        " */",
        "export const VALUE = 1;"
      ),
      "src/phases.ts": source(
        "// Given - one",
        "// When - two",
        "// Then - three",
        "export const VALUE = 1;"
      ),
      "src/stacked.ts": source(
        "// One.",
        "// Two.",
        "// Three.",
        "export const VALUE = 1;"
      ),
    };

    // When - they're linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/long-comment-block",
    });

    // Then - only the stacked lines are reported
    expect(reports).toStrictEqual(["src/stacked.ts:1"]);
  });

  test("wants a blank line between a header and the first import", async () => {
    // Given - headers right above an import, and one with a blank line
    const files = {
      "src/apart.ts": source(
        "/* The module's header. */",
        "",
        'import { VALUE } from "./value.ts";',
        "export const COPY = VALUE;"
      ),
      "src/attached.ts": source(
        "/* The module's header. */",
        'import { VALUE } from "./value.ts";',
        "export const COPY = VALUE;"
      ),
      "src/value.ts": source("export const VALUE = 1;"),
    };

    // When - they're linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/header-comment-spacing",
    });

    // Then - only the attached header is reported
    expect(reports).toStrictEqual(["src/attached.ts:1"]);
  });

  test("wants a blank line above a first re-export or declaration", async () => {
    // Given - headers right above a re-export and a function
    const files = {
      "src/declared.ts": source(
        "/* The module's header. */",
        "export function run(): void {}"
      ),
      "src/reexported.ts": source(
        "/* The module's header. */",
        'export * from "./value.ts";'
      ),
      "src/value.ts": source("export const VALUE = 1;"),
    };

    // When - they're linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/header-comment-spacing",
    });

    // Then - both headers are reported
    expect(reports).toStrictEqual(["src/declared.ts:1", "src/reexported.ts:1"]);
  });

  test("wants a regex to end within 80 columns", async () => {
    // Given - regexes that would end at column 80 and 81 on lines of their own
    const files = {
      "src/long.ts": source(`export const PATTERN = /${"a".repeat(76)}/u;`),
      "src/short.ts": source(`export const PATTERN = /${"a".repeat(75)}/u;`),
    };

    // When - they're linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/max-regex-length",
    });

    // Then - only the long one is reported
    expect(reports).toStrictEqual(["src/long.ts:1"]);
  });

  test("wants a comment to end within 80 columns", async () => {
    // Given - comments that end at column 80 and 81, one after code
    const words = "word ".repeat(15);

    const files = {
      "src/long.ts": source(`// ${words}abc`, "export {};"),
      "src/short.ts": source(`// ${words}ab`, "export {};"),
      "src/trailing.ts": source(`export {}; // ${words.slice(10)}ab`),
    };

    // When - they're linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/max-comment-length",
    });

    // Then - only the two that end at 81 are reported
    expect(reports).toStrictEqual(["src/long.ts:1", "src/trailing.ts:1"]);
  });

  test("wraps a simple long comment with nothing left to report", async () => {
    // Given - a long doc comment with an example, one above a sorted import,
    // and a long line comment
    const words = `${"word ".repeat(15)}ab`;

    const files = {
      "src/long.ts": source(
        `/** ${words} more. */`,
        'import { double } from "./value.ts";',
        "",
        `/** ${words} more. @example \`FOUR\` */`,
        "export const FOUR = double(2);",
        "",
        `// ${words} more.`,
        "export const SIX = double(3);"
      ),
      "src/value.ts": source(
        "/** Doubles a number. */",
        "export function double(value: number): number {",
        "  return value * 2;",
        "}"
      ),
    };

    // When - the project is fixed with every rule the kit turns on
    const { outputs, reports } = await fixProject({ files });

    // Then - each comment is wrapped, and no rule objects to the result
    expect(reports).toStrictEqual([]);

    expect(outputs["src/long.ts"]).toBe(
      source(
        "/**",
        ` * ${words}`,
        " * more.",
        " */",
        "",
        'import { double } from "./value.ts";',
        "",
        "/**",
        ` * ${words}`,
        " * more.",
        " *",
        " * @example `FOUR`",
        " */",
        "export const FOUR = double(2);",
        "",
        `// ${words}`,
        "// more.",
        "export const SIX = double(3);"
      )
    );
  });

  test("lets a comment sit inside an import group", async () => {
    // Given - comments inside import groups, each with a blank line above it
    const files = {
      "src/block.ts": source(
        'import { a } from "alpha";',
        "",
        "/* Why bravo. */",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
      "src/hashbang.ts": source(
        "#!/usr/bin/env node",
        'import { a } from "alpha";',
        "",
        "// Why bravo.",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
      "src/jsdoc.ts": source(
        'import { a } from "alpha";',
        "",
        "/** Why bravo. */",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
      "src/line.ts": source(
        'import { a } from "alpha";',
        "",
        "// Why bravo,",
        "// over two lines.",
        'import { b } from "bravo";',
        'import { c } from "charlie";',
        "",
        'import { x } from "./x.ts";',
        "",
        "export { a, b, c, x };"
      ),
      "src/side-effect.ts": source(
        'import { a } from "alpha";',
        "",
        "// Why the polyfill.",
        'import "bravo-polyfill";',
        'import { c } from "charlie";',
        "",
        "export { a, c };"
      ),
      "src/types.ts": source(
        'import type { A } from "alpha";',
        "",
        "// Why bravo.",
        'import type { B } from "bravo";',
        "",
        "export type { A, B };"
      ),
    };

    // When - it's linted
    const reports = await lintProject({ files });

    // Then - neither import sorting nor comment spacing reports anything
    expect(
      reports.filter(({ ruleId }) => IMPORT_COMMENT_RULES.includes(ruleId))
    ).toStrictEqual([]);
  });

  test("still sorts and spaces import groups around a comment", async () => {
    // Given - groups mis-sorted across a comment, run together, or split twice
    const files = {
      "src/between.ts": source(
        'import { a } from "alpha";',
        "",
        "// Why the local import.",
        "",
        'import { x } from "./x.ts";',
        "",
        "export { a, x };"
      ),
      "src/gap.ts": source(
        'import { a } from "alpha";',
        'import { x } from "./x.ts";',
        "",
        "export { a, x };"
      ),
      "src/group-order.ts": source(
        'import { x } from "./x.ts";',
        "",
        "// Why alpha.",
        'import { a } from "alpha";',
        "",
        "export { a, x };"
      ),
      "src/order.ts": source(
        'import { c } from "charlie";',
        "",
        "// Why alpha.",
        'import { a } from "alpha";',
        "",
        "export { a, c };"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "perfectionist/sort-imports",
    });

    // Then - each file is reported where its order or spacing breaks
    expect(reports).toStrictEqual([
      "src/between.ts:5",
      "src/gap.ts:2",
      "src/group-order.ts:4",
      "src/order.ts:4",
    ]);
  });

  test("reports a blank line inside an import group", async () => {
    // Given - blank lines inside import groups with no comment under them
    const files = {
      "src/above.ts": source(
        'import { a } from "alpha";',
        "",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
      "src/under.ts": source(
        'import { a } from "alpha";',
        "",
        "// Why bravo.",
        "",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/no-blank-line-in-import-group",
    });

    // Then - each blank line is reported where it sits
    expect(reports).toStrictEqual(["src/above.ts:2", "src/under.ts:4"]);
  });

  test("turns the kit's plugin and perfectionist on", async () => {
    // Given - a dotted @param and an object with unsorted keys
    const files = {
      "src/kit.ts": source(
        "/**",
        " * Builds a label.",
        " *",
        " * @param options.text - the label's text.",
        " * @returns the label.",
        " */",
        "export function label(options: { text: string }): object {",
        "  return { text: options.text, kind: 1 };",
        "}"
      ),
    };

    // When - it's linted
    const reports = await lintProject({ files });

    // Then - both are reported, beside TSDoc's own syntax error
    expect(reports.map(({ ruleId }) => ruleId)).toStrictEqual([
      "jj-kit/no-dotted-jsdoc-param",
      "tsdoc/syntax",
      "perfectionist/sort-objects",
    ]);
  });

  test.each([
    { description: "skips .tsx files by default", expected: [], tsx: false },
    {
      description: "lints .tsx files with tsx on",
      expected: ["src/view.tsx:1"],
      tsx: true,
    },
  ])("$description", async ({ expected, tsx }) => {
    // Given - a `.tsx` file with a brace-less `if`
    const files = {
      "src/view.tsx": source(
        "if (Math.random() > 1) console.info(<b />);",
        "",
        "export {};"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      options: { tsx },
      ruleId: "curly",
    });

    // Then - it's reported only when tsx is on
    expect(reports).toStrictEqual(expected);
  });

  test.each([
    {
      description: "sorts main among functions by default",
      expected: ["src/script.ts:7"],
      sortModulesMainLast: undefined,
    },
    {
      description: "sorts main last in a named script",
      expected: [],
      sortModulesMainLast: ["src/script.ts"],
    },
  ])("$description", async ({ expected, sortModulesMainLast }) => {
    // Given - a script whose `main` comes after `run`, then the call
    const files = {
      "src/script.ts": source(
        "/** Runs the step. */",
        "function run(): void {",
        '  console.info("ran");',
        "}",
        "",
        "/** Runs the script. */",
        "function main(): void {",
        "  run();",
        "}",
        "",
        "main();"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      options: { sortModulesMainLast },
      ruleId: "perfectionist/sort-modules",
    });

    // Then - `main` is out of order only without the option
    expect(reports).toStrictEqual(expected);
  });

  test("narrows a main-last glob to TypeScript and JavaScript", async () => {
    // Given - `main` above its helper in scripts of each language, and others
    const script = source(
      "function main() {",
      "  run();",
      "}",
      "",
      "function run() {",
      '  console.info("ran");',
      "}",
      "",
      "main();"
    );

    const files = {
      "src/a.ts": script.replaceAll("() {", "(): void {"),
      "src/b.mjs": script,
      "src/c.cjs": script,
      "src/d.js": script,
      "src/e.jsx": source("export const VIEW = <b />;"),
      "src/f.json": source('{ "b": 1, "a": 2 }'),
      "src/g.yaml": source("b: 1", "a: 2"),
    };

    // When - it's linted with `src/*` as a main-last glob
    const reports = await lintProject({
      files,
      options: { sortModulesMainLast: ["src/*"] },
    });

    // Then - `main` is out of order in each script, and ESLint stops on no file
    expect(
      reports.filter(({ ruleId }) =>
        [null, "perfectionist/sort-modules"].includes(ruleId)
      )
    ).toStrictEqual(
      ["src/a.ts", "src/b.mjs", "src/c.cjs", "src/d.js"].map((file) => ({
        file,
        line: 5,
        ruleId: "perfectionist/sort-modules",
      }))
    );
  });

  test.each([
    {
      description: "pairs a main-last glob with .tsx too with tsx",
      expected: ["ts", "mts", "tsx", "cjs", "js", "mjs"],
      tsx: true,
    },
    {
      description: "pairs a main-last glob with TS and JS extensions only",
      expected: ["ts", "mts", "cjs", "js", "mjs"],
      tsx: false,
    },
  ])("$description", ({ expected, tsx }) => {
    // Given - one main-last glob, with or without tsx

    // When - the config is built
    const objects = createConfig({
      sortModulesMainLast: ["scripts/*"],
      tsconfigRootDir: path.join(tmpdir(), "kit-eslint-main-last"),
      tsx,
    }).filter(({ name }) => name === "jj-kit-eslint-config/main-last");

    // Then - it's paired with each extension's glob, none for JSON or YAML
    expect(objects.map(({ files }) => files)).toStrictEqual([
      expected.map((extension) => ["scripts/*", `**/*.${extension}`]),
    ]);
  });

  test("keeps a JavaScript script's pragma above its functions", async () => {
    // Given - an ES module script whose `// @ts-check` sits on its helper
    const files = {
      "src/run.mjs": source(
        "// @ts-check",
        "function run() {}",
        "",
        "function main() {",
        "  run();",
        "}",
        "",
        "main();"
      ),
    };

    // When - it's linted with `src/*.mjs` as a main-last glob
    const reports = await lintProject({
      files,
      options: { sortModulesMainLast: ["src/*.mjs"] },
    });

    // Then - the pragma is reported, as in a TypeScript file
    expect(
      reports.filter(({ ruleId }) => ruleId === "jj-kit/header-comment-spacing")
    ).toStrictEqual([
      { file: "src/run.mjs", line: 1, ruleId: "jj-kit/header-comment-spacing" },
    ]);
  });

  test("fixes main last in a JavaScript script", async () => {
    // Given - a CommonJS script whose `main` comes before its helper
    const files = {
      "src/run.cjs": source(
        "function main() {",
        "  run();",
        "}",
        "",
        "function run() {}",
        "",
        "main();"
      ),
    };

    // When - it's fixed with `src/*.cjs` as a main-last glob
    const { outputs } = await fixProject({
      files,
      options: { sortModulesMainLast: ["src/*.cjs"] },
    });

    // Then - `main` moves below the helper, above the call
    expect(outputs).toHaveProperty(
      ["src/run.cjs"],
      source(
        "function run() {}",
        "",
        "function main() {",
        "  run();",
        "}",
        "",
        "main();"
      )
    );
  });

  test("asks a named function for one object, not a comparator", async () => {
    // Given - two parameters, one object, and comparators inline and by name
    const files = {
      "src/params.ts": source(
        "export function resize(width: number, height: number): number {",
        "  return width * height;",
        "}",
        "",
        "export function scale({ by, size }: { by: number; size: number }): number {",
        "  return by * size;",
        "}",
        "",
        "function descending(a: number, b: number): number {",
        "  return b - a;",
        "}",
        "",
        "export const ROWS = [2, 1].sort(descending).sort((a, b) => a - b);"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({
      files,
      ruleId: "jj-kit/prefer-object-param",
    });

    // Then - only the two parameters are reported
    expect(reports).toStrictEqual(["src/params.ts:1"]);
  });

  test("asks for function declarations, unless the variable is typed", async () => {
    // Given - an arrow bound to a constant, a typed one, a typed `let`, a
    // callback and a declaration
    const files = {
      "src/style.ts": source(
        "export const DOUBLE = (value: number): number => value * 2;",
        "",
        "export const HALVE: (value: number) => number = (value) => value / 2;",
        "",
        "export let stop: () => void = () => undefined;",
        "",
        "export function start(): number[] {",
        "  stop = () => undefined;",
        "",
        "  return [1].map((value) => HALVE(value));",
        "}"
      ),
    };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "func-style" });

    // Then - only the untyped arrow is reported
    expect(reports).toStrictEqual(["src/style.ts:1"]);
  });

  test("reports an arrow's parameters only where func-style does", async () => {
    // Given - each way a two-parameter arrow is bound to a variable, one a line
    const files = {
      "src/pairs.ts": source(
        "type Pair = (a: number, b: number) => number;",
        "export const A = (a: number, b: number): number => a + b;",
        "export const B = ((a: number, b: number): number => a + b);",
        "export let c = (a: number, b: number): number => a + b;",
        "export const D = function (a: number, b: number): number { return a + b; };",
        "export const E: Pair = (a, b) => a + b;",
        "export const F = ((a, b) => a + b) satisfies Pair;",
        "export const G = ((a, b) => a + b) as Pair;",
        "export const H = <Pair>((a, b) => a + b);",
        "export const I = ((a: number, b: number): number => a + b)!;"
      ),
    };

    // When - it's linted
    const reports = await lintProject({ files });

    // Then - both rules report the same lines, so neither asks for a type the
    // other refuses
    expect(
      reports
        .filter(({ ruleId }) => ruleId === "jj-kit/prefer-object-param")
        .map(({ line }) => line)
    ).toStrictEqual([2, 3, 4, 5]);

    expect(
      reports
        .filter(({ ruleId }) => ruleId === "func-style")
        .map(({ line }) => line)
    ).toStrictEqual([2, 3, 4, 5]);
  });

  test("stops on a file no tsconfig.json includes", async () => {
    // Given - a `.ts` file outside the tsconfig's `src/`
    const files = { "loose.ts": source("export const ONE = 1;") };

    // When - it's linted with no `allowDefaultProject`
    const reports = await lintProject({ files });

    // Then - it's a fatal project error, with no rule ID
    expect(reports).toStrictEqual([
      { file: "loose.ts", line: undefined, ruleId: null },
    ]);
  });
});
