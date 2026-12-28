import { describe, expect, test } from "vitest";

import { createConfig } from "../src/index.ts";
import { lintProject, reportsOf, source } from "./lint.ts";

/** A JSON file with its keys out of order. */
const UNSORTED = source('{ "b": 1, "a": 1 }');

/** Typed linting starts a TypeScript program per test, so allow it time. */
const TIMEOUT = 60_000;

/** A file `curly` reports, unless it's ignored. */
const BRACELESS = source("if (Math.random() > 1) console.info(1);", "");

describe("createConfig's ignores", { timeout: TIMEOUT }, () => {
  test("returns a flat config array", () => {
    // Given - the defaults

    // When - the config is built
    const config = createConfig({ tsconfigRootDir: import.meta.dirname });

    // Then - every entry is a config object, none with `extends` left in
    expect(config.every((entry) => !("extends" in entry))).toBe(true);
  });

  test("leaves out .gitignore's paths and the repo's own", async () => {
    // Given - a gitignored file, an `ignores` file and `pnpm-lock.yaml`
    const files = {
      ".gitignore": source("src/ignored.ts"),
      "pnpm-lock.yaml": source("b: 1", "a: 1"),
      "src/generated.ts": BRACELESS,
      "src/ignored.ts": BRACELESS,
      "src/linted.ts": BRACELESS,
    };

    // When - it's linted with `src/generated.ts` in `ignores`
    const reports = await reportsOf({
      files,
      options: { ignores: ["src/generated.ts"] },
      ruleId: "curly",
    });

    // Then - only the linted file is reported
    expect(reports).toStrictEqual(["src/linted.ts:1"]);
  });

  test("resolves .gitignore's patterns from its own folder", async () => {
    // Given - `tsconfigRootDir` below ESLint's folder, whose `.gitignore`
    // anchors `/ignored.json` to itself
    const files = {
      "ignored.json": UNSORTED,
      "sub/.gitignore": source("/ignored.json"),
      "sub/ignored.json": UNSORTED,
      "sub/kept.json": UNSORTED,
    };

    // When - it's linted with `sub` as the root
    const reports = await lintProject({ files, rootDir: "sub" });

    // Then - only `sub/ignored.json` is left out, as git would leave it
    expect(
      reports
        .filter(({ ruleId }) => ruleId === "jsonc/sort-keys")
        .map(({ file }) => file)
    ).toStrictEqual(["ignored.json", "sub/kept.json"]);
  });

  test("lints a repo with no .gitignore", async () => {
    // Given - no `.gitignore`
    const files = { "src/linted.ts": BRACELESS };

    // When - it's linted
    const reports = await reportsOf({ files, ruleId: "curly" });

    // Then - it lints rather than throwing on the missing file
    expect(reports).toStrictEqual(["src/linted.ts:1"]);
  });
});

describe("createConfig's Vitest", { timeout: TIMEOUT }, () => {
  /** A test file that mocks by string path and uses `it`. */
  const TEST_FILE = source(
    'import { describe, expect, it, vi } from "vitest";',
    "",
    'vi.mock("./x.ts", () => ({ one: 1 }));',
    "",
    'describe("x", () => {',
    '  it("works", () => {',
    '    expect(1, "one").toBe(1);',
    "  });",
    "});"
  );

  test.each([
    {
      description: "leaves test files alone by default",
      expected: [],
      file: "src/a.test.ts",
      vitest: undefined,
    },
    {
      description: "lints *.test.ts with vitest on",
      expected: [
        "vitest/consistent-test-it",
        "vitest/prefer-import-in-mock",
        "jj-kit/test-phase-comments",
        "vitest/consistent-test-it",
      ],
      file: "src/a.test.ts",
      vitest: true,
    },
    {
      description: "lints the globs a repo names",
      expected: [
        "vitest/consistent-test-it",
        "vitest/prefer-import-in-mock",
        "jj-kit/test-phase-comments",
        "vitest/consistent-test-it",
      ],
      file: "src/a.spec.ts",
      vitest: ["src/**/*.spec.ts"],
    },
    {
      description: "leaves test files alone with an empty glob list",
      expected: [],
      file: "src/a.test.ts",
      vitest: [],
    },
    {
      description: "skips a test file the repo's globs leave out",
      expected: [],
      file: "src/a.test.ts",
      vitest: ["src/**/*.spec.ts"],
    },
  ])("$description", async ({ expected, file, vitest }) => {
    // Given - a test file with a string `vi.mock`, `it` and a message
    const files = { [file]: TEST_FILE };

    // When - it's linted
    const reports = await lintProject({ files, options: { vitest } });

    // Then - only the test rules the case expects report, and
    // `expect(value, message)` passes
    expect(
      reports
        .map(({ ruleId }) => ruleId)
        .filter(
          (ruleId) =>
            ruleId?.startsWith("vitest/") === true ||
            ruleId === "jj-kit/table-test-description" ||
            ruleId === "jj-kit/test-phase-comments"
        )
    ).toStrictEqual(expected);
  });

  test("asks for hooks in a describe and $description in a table", async () => {
    // Given - a hook outside any `describe`, and a table named by its values
    const files = {
      "src/a.test.ts": source(
        'import { beforeEach, describe, expect, test } from "vitest";',
        "",
        "beforeEach(() => {});",
        "",
        'describe("x", () => {',
        '  test.each([1, 2])("reads %s", (value) => {',
        "    // Then - it's positive",
        "    expect(value).toBeGreaterThan(0);",
        "  });",
        "});"
      ),
    };

    // When - it's linted with vitest on
    const reports = await lintProject({ files, options: { vitest: true } });

    // Then - each is reported once
    expect(
      reports
        .filter(({ ruleId }) => /describe|description/u.test(ruleId ?? ""))
        .map(({ line, ruleId }) => ({ line, ruleId }))
    ).toStrictEqual([
      { line: 3, ruleId: "vitest/require-top-level-describe" },
      { line: 6, ruleId: "jj-kit/table-test-description" },
    ]);
  });

  test("asks for replaceAll in a test file, as CodeQL does", async () => {
    // Given - a test file with a newline replaced once, then everywhere
    const files = {
      "src/a.test.ts": source(
        'import { describe, expect, test } from "vitest";',
        "",
        'describe("x", () => {',
        '  test("reads it", () => {',
        "    // Then - the endings change",
        String.raw`    expect("a\nb".replace("\n", "\r\n")).toBe("a\r\nb");`,
        String.raw`    expect("a\nb".replaceAll("\n", "\r\n")).toBe("a\r\nb");`,
        "  });",
        "});"
      ),
    };

    // When - it's linted with vitest on
    const reports = await reportsOf({
      files,
      options: { vitest: true },
      ruleId: "jj-kit/no-first-only-replace",
    });

    // Then - only the call that changes the first one is reported
    expect(reports).toStrictEqual(["src/a.test.ts:6"]);
  });

  test("lints *.test.tsx with vitest and tsx on", async () => {
    // Given - a `.tsx` test file that uses `it`
    const files = {
      "src/a.test.tsx": source(
        'import { it } from "vitest";',
        "",
        'it("renders", () => <b />);'
      ),
    };

    // When - it's linted with both on
    const reports = await reportsOf({
      files,
      options: { tsx: true, vitest: true },
      ruleId: "vitest/consistent-test-it",
    });

    // Then - the import and the call are both reported
    expect(reports).toStrictEqual(["src/a.test.tsx:1", "src/a.test.tsx:3"]);
  });
});
