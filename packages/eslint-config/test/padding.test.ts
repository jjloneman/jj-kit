import path from "node:path";
import * as prettier from "prettier";
import { describe, expect, test } from "vitest";

import { PADDED_STATEMENTS } from "../src/typescript.ts";
import { fixProject, lintProject, source } from "./lint.ts";

/*
 * Lints one snippet per statement the kit wants blank lines around, with its
 * blank lines and without, so each kind is shown to fail and to pass.
 *
 * - Each snippet is written as Prettier leaves it, with only the blank lines
 *   the rules ask for, so `eslint --fix` and then Prettier must turn its
 *   packed form back into it.
 */

/** One statement the kit wants blank lines around. */
type Row = {
  /** The file's lines, spaced as the rules want them. */
  code: string[];

  /** Names the row, and its files. */
  description: string;

  /** The file's extension; `ts` by default. */
  extension?: "ts" | "tsx";

  /** The kind the row covers: a keyword, or a selector's text. */
  kind: string;
};

/** The rule that wants blank lines around statements. */
const RULE = "@stylistic/padding-line-between-statements";

/** The rules whose blank lines the fix adds, and `null` for a fatal error. */
const SPACING: (null | string)[] = [
  RULE,
  "jj-kit/header-comment-spacing",
  "jj-kit/lines-around-comment",
  null,
];

/** A string long enough that three of them wrap a list or a call. */
const LONG = `"${"a".repeat(30)}"`;

/** The lines that open each snippet's function. */
const OPEN = [
  "export function show(values: number[]): void {",
  "  const first = values[0] ?? 0;",
];

/**
 * The lines that close each snippet's function, with no `return`, whose own
 * blank line would get a packed file reported whatever its row's kind.
 */
const CLOSE = ["  console.info(first);", "}"];

/** Typed linting starts a TypeScript program per run, so allow it time. */
const TIMEOUT = 60_000;

/** One row per padded statement, `return` included. */
const ROWS: Row[] = [
  {
    code: [
      ...OPEN,
      "",
      "  do {",
      "    values.pop();",
      "  } while (values.length > first);",
      "",
      ...CLOSE,
    ],
    description: "do",
    kind: "do",
  },
  {
    code: [
      ...OPEN,
      "",
      "  for (const value of values) {",
      "    console.info(value);",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "for",
    kind: "for",
  },
  {
    code: [
      ...OPEN,
      "",
      "  if (first > 1) {",
      "    console.info(first);",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "if",
    kind: "if",
  },
  {
    code: [
      ...OPEN,
      "",
      "  // Why.",
      "  if (first > 1) {",
      "    console.info(first);",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "if-under-a-comment",
    kind: "if",
  },
  {
    code: [
      ...OPEN,
      "",
      "  const names = [",
      `    ${LONG},`,
      `    ${LONG},`,
      `    ${LONG},`,
      "  ];",
      "",
      "  console.info(names);",
      ...CLOSE,
    ],
    description: "multiline-const",
    kind: "multiline-const",
  },
  {
    code: [
      ...OPEN,
      "",
      "  console.info(",
      `    ${LONG},`,
      `    ${LONG},`,
      `    ${LONG}`,
      "  );",
      "",
      ...CLOSE,
    ],
    description: "multiline-expression",
    kind: "multiline-expression",
  },
  {
    code: [
      ...OPEN,
      "",
      "  let names = [",
      `    ${LONG},`,
      `    ${LONG},`,
      `    ${LONG},`,
      "  ];",
      "",
      "  names = [];",
      "  console.info(names);",
      ...CLOSE,
    ],
    description: "multiline-let",
    kind: "multiline-let",
  },
  {
    code: [
      "export function show(",
      "  values: number[],",
      "  open: (names: string[]) => Disposable",
      "): void {",
      "  const first = values[0] ?? 0;",
      "",
      "  using handle = open([",
      `    ${LONG},`,
      `    ${LONG},`,
      `    ${LONG},`,
      "  ]);",
      "",
      "  console.info(handle);",
      ...CLOSE,
    ],
    description: "multiline-using",
    kind: "multiline-using",
  },
  {
    code: [
      "export function first(values: number[]): number {",
      "  const value = values[0] ?? 0;",
      "",
      "  return value;",
      "}",
    ],
    description: "return",
    kind: "return",
  },
  {
    code: [
      "export function View(): unknown {",
      '  const label = "a";',
      "",
      "  return (",
      "    <div>",
      "      <span>{label}</span>",
      "    </div>",
      "  );",
      "}",
    ],
    description: "return-in-tsx",
    extension: "tsx",
    kind: "return",
  },
  {
    code: [
      ...OPEN,
      "",
      "  switch (first) {",
      "    case 1:",
      "      console.info(first);",
      "      break;",
      "    default:",
      "      console.info(values);",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "switch",
    kind: "switch",
  },
  {
    code: [
      ...OPEN,
      "",
      "  try {",
      "    console.info(first);",
      "  } catch {",
      "    console.info(values);",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "try",
    kind: "try",
  },
  {
    code: [
      ...OPEN,
      "",
      "  while (values.length > first) {",
      "    values.pop();",
      "  }",
      "",
      ...CLOSE,
    ],
    description: "while",
    kind: "while",
  },
  {
    code: [
      "const first = 1;",
      "",
      "export default {",
      `  a: ${LONG},`,
      `  b: ${LONG},`,
      `  c: ${LONG},`,
      "};",
      "",
      "console.info(first);",
    ],
    description: "export-default",
    kind: "ExportDefaultDeclaration:has(> :expression)",
  },
  {
    code: [
      "export const FIRST = 1;",
      "",
      "export const NAMES = [",
      `  ${LONG},`,
      `  ${LONG},`,
      `  ${LONG},`,
      "];",
      "",
      "export const LAST = 2;",
    ],
    description: "export-const",
    kind: "ExportNamedDeclaration:has(> VariableDeclaration)",
  },
];

/** One-line declarations, an overloaded function and re-exports, all packed. */
const GROUPED: Record<string, string> = {
  "src/grouped/declarations.ts": source(
    "export const FIRST = 1;",
    "export const SECOND = 2;",
    "const third = FIRST + SECOND;",
    "const fourth = third + 1;",
    "console.info(fourth);"
  ),
  "src/grouped/overloads.ts": source(
    "export function same(value: number): number;",
    "export function same(value: string): string;",
    "export function same(value: number | string): number | string {",
    "  return value;",
    "}"
  ),
  "src/grouped/re-exports.ts": source(
    "export {",
    "  FIRST,",
    "  SECOND,",
    '} from "./declarations.ts";',
    'export { same } from "./overloads.ts";'
  ),
};

/** A wrapped constant packed between two others, exported or not. */
const PAIR: Record<string, string> = Object.fromEntries(
  ["", "export "].map((prefix) => [
    `src/pair/${prefix === "" ? "plain" : "exported"}.ts`,
    source(
      `${prefix}const FIRST = 1;`,
      `${prefix}const NAMES = [`,
      `  ${LONG},`,
      `  ${LONG},`,
      `  ${LONG},`,
      "];",
      `${prefix}const LAST = 2;`
    ),
  ])
);

/**
 * Builds a row's file path, under `spaced/` or `packed/`.
 *
 * @returns the path, relative to the scratch folder.
 */
function fileOf({
  folder,
  row,
}: {
  /** The folder under `src/`. */
  folder: "packed" | "spaced";

  /** The row the file holds. */
  row: Row;
}): string {
  return `src/${folder}/${row.description}.${row.extension ?? "ts"}`;
}

/**
 * Builds every row's file, with its blank lines or without them.
 *
 * @param folder - `spaced` to keep each blank line, `packed` to drop them.
 * @returns the files' contents, by path.
 */
function filesOf(folder: "packed" | "spaced"): Record<string, string> {
  return Object.fromEntries(
    ROWS.map((row) => [
      fileOf({ folder, row }),
      source(...row.code.filter((line) => folder === "spaced" || line !== "")),
    ])
  );
}

describe("createConfig's statement padding", { timeout: TIMEOUT }, () => {
  test("has a row for every statement the rule pads", () => {
    // Given - the kinds the rule entry is built from, and `return`
    const kinds = [
      ...PADDED_STATEMENTS.map((kind) =>
        typeof kind === "string" ? kind : kind.selector
      ),
      "return",
    ];

    // When - the rows' kinds are listed
    const covered = new Set(ROWS.map(({ kind }) => kind));

    // Then - they're the same kinds
    expect([...covered].sort()).toStrictEqual(kinds.sort());
  });

  test("reports each statement packed, and none spaced", async () => {
    // Given - each row with and without its blank lines, and grouped lines
    const files = {
      ...filesOf("packed"),
      ...filesOf("spaced"),
      ...GROUPED,
    };

    // When - they're linted
    const reports = await lintProject({ files, options: { tsx: true } });

    // Then - the rule reports every packed file, and no rule a spaced one
    expect(
      new Set(
        reports.filter(({ ruleId }) => ruleId === RULE).map(({ file }) => file)
      )
    ).toStrictEqual(new Set(Object.keys(filesOf("packed"))));

    expect(
      reports.filter(
        ({ file, ruleId }) =>
          !file.startsWith("src/packed/") && SPACING.includes(ruleId)
      )
    ).toStrictEqual([]);
  });

  test("pads a wrapped constant the same, exported or not", async () => {
    // Given - one wrapped constant between two others, with and without export
    const files = PAIR;

    // When - both files are linted
    const reports = await lintProject({ files });

    // Then - the rule reports the same lines in each
    expect(
      reports
        .filter(({ ruleId }) => ruleId === RULE)
        .map(({ file, line }) => `${file}:${String(line)}`)
    ).toStrictEqual([
      "src/pair/exported.ts:2",
      "src/pair/exported.ts:7",
      "src/pair/plain.ts:2",
      "src/pair/plain.ts:7",
    ]);
  });

  test("settles each packed statement with one fix and Prettier", async () => {
    // Given - each row without its blank lines
    const files = filesOf("packed");

    // When - they're fixed, then formatted with the kit's Prettier config
    const { outputs } = await fixProject({ files, options: { tsx: true } });

    const config = await prettier.resolveConfig(
      path.join(import.meta.dirname, "padding.test.ts")
    );

    const formatted = Object.fromEntries(
      await Promise.all(
        ROWS.map(async (row) => [
          fileOf({ folder: "spaced", row }),
          await prettier.format(
            outputs[fileOf({ folder: "packed", row })] ?? "",
            { ...config, filepath: fileOf({ folder: "packed", row }) }
          ),
        ])
      )
    ) as Record<string, string>;

    // Then - each is its spaced form, which the test above shows lints clean
    expect(formatted).toStrictEqual(filesOf("spaced"));
  });
});
