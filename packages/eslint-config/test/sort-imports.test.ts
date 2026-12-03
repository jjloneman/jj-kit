import { describe, expect, test } from "vitest";

import { sortImportsRules } from "../src/index.ts";
import {
  type SortImportsOption,
  sortImportsOptions,
} from "../src/typescript.ts";
import { fixProject, type Report, reportsOf, source } from "./lint.ts";

/** Groups that set `node:` built-ins apart from other packages. */
const BUILTIN_APART: SortImportsOption = {
  groups: ["value-builtin", "value-external", "unknown"],
};

/** The rules that judge where an import group ends. */
const IMPORT_RULES: (null | string)[] = [
  "@stylistic/lines-around-comment",
  "jj-kit/no-blank-line-in-import-group",
  "perfectionist/sort-imports",
  null,
];

/** Typed linting starts a TypeScript program per test, so allow it time. */
const TIMEOUT = 60_000;

/**
 * Keeps the reports of the rules that judge import groups.
 *
 * @param reports - every report of a run.
 * @returns those rules' reports, as `<rule> <file>:<line>`.
 */
function importReports(reports: Report[]): string[] {
  return reports
    .filter(({ ruleId }) => IMPORT_RULES.includes(ruleId))
    .map(
      ({ file, line, ruleId }) => `${String(ruleId)} ${file}:${String(line)}`
    );
}

describe("sortImportsOptions", () => {
  test("keeps the kit's defaults beside a repo's groups", () => {
    // Given - a repo's own groups alone
    // When - they're merged over the kit's defaults
    const options = sortImportsOptions(BUILTIN_APART);

    // Then - the kit's newlinesInside, order and type stay
    expect(options).toStrictEqual({
      groups: ["value-builtin", "value-external", "unknown"],
      newlinesInside: "ignore",
      order: "asc",
      type: "alphabetical",
    });
  });

  test("lets a repo's own key win over the kit's", () => {
    // Given - a repo that sorts by line length
    // When - it's merged over the kit's defaults
    const options = sortImportsOptions({ type: "line-length" });

    // Then - the repo's type wins
    expect(options).toHaveProperty("type", "line-length");
  });

  test("keeps the kit's value for a key set to undefined", () => {
    /*
     * Given - keys set to undefined, which perfectionist throws on.
     *
     * - `exactOptionalPropertyTypes` refuses them, so the cast stands in for a
     *   config written in JavaScript.
     */
    const overrides = {
      groups: undefined,
      sortSideEffects: undefined,
      type: undefined,
    } as unknown as SortImportsOption;

    // When - they're merged over the kit's defaults
    const options = sortImportsOptions(overrides);

    // Then - only the kit's defaults are left
    expect(options).toStrictEqual({
      newlinesInside: "ignore",
      order: "asc",
      type: "alphabetical",
    });
  });
});

describe("sortImportsRules", () => {
  test("sets both import rules to one merged object", () => {
    // Given - a later config object's own groups
    // When - both rules' entries are built from them
    const rules = sortImportsRules(BUILTIN_APART);

    // Then - each rule takes the groups beside the kit's defaults
    const options = {
      groups: ["value-builtin", "value-external", "unknown"],
      newlinesInside: "ignore",
      order: "asc",
      type: "alphabetical",
    };

    expect(rules).toStrictEqual({
      "jj-kit/no-blank-line-in-import-group": ["error", options],
      "perfectionist/sort-imports": ["error", options],
    });
  });

  test("keeps the kit's defaults with no options", () => {
    // Given - no options
    // When - both rules' entries are built
    const rules = sortImportsRules();

    // Then - each rule takes the kit's defaults alone
    const options = {
      newlinesInside: "ignore",
      order: "asc",
      type: "alphabetical",
    };

    expect(rules).toStrictEqual({
      "jj-kit/no-blank-line-in-import-group": ["error", options],
      "perfectionist/sort-imports": ["error", options],
    });
  });
});

describe(
  "sortImportsRules in a later config object",
  { timeout: TIMEOUT },
  () => {
    test("changes the groups for its files alone", async () => {
      // Given - a blank line between groups only the scripts' groups split
      const text = source(
        'import fs from "node:fs";',
        "",
        'import { a } from "alpha";',
        "",
        "export { a, fs };"
      );
      const files = { "scripts/apart.ts": text, "src/apart.ts": text };

      // When - it's fixed with the scripts' own groups in a later object
      const { outputs, reports } = await fixProject({
        configs: [
          { files: ["scripts/*.ts"], rules: sortImportsRules(BUILTIN_APART) },
        ],
        files,
        options: { allowDefaultProject: ["scripts/*.ts"] },
      });

      // Then - the script keeps its blank line, and src/ takes the kit's groups
      const joined = source(
        'import { a } from "alpha";',
        'import fs from "node:fs";',
        "",
        "export { a, fs };"
      );

      expect(outputs).toHaveProperty("scripts/apart.ts", text);
      expect(outputs).toHaveProperty("src/apart.ts", joined);
      expect(importReports(reports)).toStrictEqual([]);
    });
  }
);

describe("createConfig's sortImports", { timeout: TIMEOUT }, () => {
  test("splits import groups for both import rules", async () => {
    // Given - a blank line between groups only the repo's own groups split
    const files = {
      "src/apart.ts": source(
        'import fs from "node:fs";',
        "",
        'import { a } from "alpha";',
        "",
        "export { a, fs };"
      ),
    };

    // When - it's linted with the kit's groups, then with the repo's
    const kit = await reportsOf({
      files,
      ruleId: "jj-kit/no-blank-line-in-import-group",
    });
    const repo = await fixProject({
      files,
      options: { sortImports: BUILTIN_APART },
    });

    // Then - the kit's groups report the blank line, and the repo's keep it
    expect(kit).toStrictEqual(["src/apart.ts:2"]);
    expect(importReports(repo.reports)).toStrictEqual([]);
    expect(repo.outputs).toHaveProperty("src/apart.ts", files["src/apart.ts"]);
  });

  test("still reports a blank line inside a repo's group", async () => {
    // Given - a blank line inside one of the repo's groups, and a comment
    const files = {
      "src/comment.ts": source(
        'import { a } from "alpha";',
        "",
        "// Why bravo.",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
      "src/inside.ts": source(
        'import { a } from "alpha";',
        "",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
    };

    // When - it's linted with the repo's groups
    const reports = await reportsOf({
      files,
      options: { sortImports: BUILTIN_APART },
      ruleId: "jj-kit/no-blank-line-in-import-group",
    });

    // Then - only the blank line with no comment under it is reported
    expect(reports).toStrictEqual(["src/inside.ts:2"]);
  });

  test("reaches perfectionist's own sort-imports", async () => {
    // Given - a blank line inside a group
    const files = {
      "src/inside.ts": source(
        'import { a } from "alpha";',
        "",
        'import { b } from "bravo";',
        "",
        "export { a, b };"
      ),
    };

    // When - it's linted with perfectionist's own newlinesInside of 0
    const reports = await reportsOf({
      files,
      options: { sortImports: { ...BUILTIN_APART, newlinesInside: 0 } },
      ruleId: "perfectionist/sort-imports",
    });

    // Then - sort-imports reports it itself
    expect(reports).toStrictEqual(["src/inside.ts:3"]);
  });

  test("settles --fix on the repo's groups", async () => {
    // Given - imports out of order, with a blank line in the wrong place
    const files = {
      "src/mixed.ts": source(
        'import { b } from "bravo";',
        "",
        'import { a } from "alpha";',
        'import fs from "node:fs";',
        "",
        "export { a, b, fs };"
      ),
    };
    const fixed = source(
      'import fs from "node:fs";',
      "",
      'import { a } from "alpha";',
      'import { b } from "bravo";',
      "",
      "export { a, b, fs };"
    );

    // When - it's fixed with the repo's groups
    const { outputs, reports } = await fixProject({
      files,
      options: { sortImports: BUILTIN_APART },
    });

    // Then - it's sorted and spaced, with no import report left to loop on
    expect(outputs).toHaveProperty("src/mixed.ts", fixed);
    expect(importReports(reports)).toStrictEqual([]);
  });
});
