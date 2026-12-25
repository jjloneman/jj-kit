import { ESLint, type Linter } from "eslint";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";

import {
  createConfig,
  type KitEslintOptions,
  sortImportsRules,
} from "../src/index.ts";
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
  "jj-kit/lines-around-comment",
  "jj-kit/no-blank-line-in-import-group",
  "perfectionist/sort-imports",
  null,
];

/**
 * How long a test that lints or builds a config may take, in milliseconds.
 *
 * - Typed linting starts a TypeScript program per test, and under heavy load
 *   even building a config can run past Vitest's 5-second default, as
 *   `plugins.test.ts`'s first test did; its `TIMEOUT` says why 60 seconds.
 */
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

/**
 * Builds the config and keeps its `sortImportsOverrides` objects.
 *
 * @param options - what to pass `createConfig` besides `tsconfigRootDir`.
 * @returns those objects, in order.
 */
function overrideObjects(
  options: Omit<KitEslintOptions, "tsconfigRootDir">
): Linter.Config[] {
  return createConfig({
    ...options,
    tsconfigRootDir: path.join(tmpdir(), "kit-eslint-overrides"),
  }).filter(({ name }) =>
    name?.startsWith("jj-kit-eslint-config/sort-imports-overrides/")
  );
}

describe("sortImportsOptions", () => {
  test("keeps the kit's defaults beside a repo's groups", () => {
    // Given - a repo's own groups alone

    // When - they're merged over the kit's defaults
    const options = sortImportsOptions([BUILTIN_APART]);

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
    const options = sortImportsOptions([{ type: "line-length" }]);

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
    const options = sortImportsOptions([overrides]);

    // Then - only the kit's defaults are left
    expect(options).toStrictEqual({
      newlinesInside: "ignore",
      order: "asc",
      type: "alphabetical",
    });
  });

  test("lets a later layer win, key by key", () => {
    // Given - a repo's order and groups, then an override's own groups
    const layers: SortImportsOption[] = [
      { groups: ["unknown"], order: "desc" },
      BUILTIN_APART,
    ];

    // When - they're merged over the kit's defaults
    const options = sortImportsOptions(layers);

    // Then - the override's groups win, and the repo's order stays
    expect(options).toStrictEqual({
      groups: ["value-builtin", "value-external", "unknown"],
      newlinesInside: "ignore",
      order: "desc",
      type: "alphabetical",
    });
  });

  test("keeps the layer beneath for a key set to undefined", () => {
    // Given - an override that sets the repo's order to undefined
    const override = { order: undefined } as unknown as SortImportsOption;

    // When - it's merged over the repo's options
    const options = sortImportsOptions([{ order: "desc" }, override]);

    // Then - the repo's order stays, not the kit's
    expect(options).toHaveProperty("order", "desc");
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

describe("createConfig's sortImportsOverrides", { timeout: TIMEOUT }, () => {
  test("merges each entry over the repo's options", () => {
    // Given - a repo that sorts descending, and an override with its groups

    // When - the config is built
    const objects = overrideObjects({
      sortImports: { order: "desc" },
      sortImportsOverrides: [{ files: ["scripts/*"], options: BUILTIN_APART }],
    });

    // Then - one object, narrowed to TypeScript, sets both rules alike
    const options = {
      groups: ["value-builtin", "value-external", "unknown"],
      newlinesInside: "ignore",
      order: "desc",
      type: "alphabetical",
    };

    expect(objects).toStrictEqual([
      {
        files: [
          ["scripts/*", "**/*.ts"],
          ["scripts/*", "**/*.mts"],
        ],
        name: "jj-kit-eslint-config/sort-imports-overrides/0",
        rules: {
          "jj-kit/no-blank-line-in-import-group": ["error", options],
          "perfectionist/sort-imports": ["error", options],
        },
      },
    ]);
  });

  test.each([
    {
      description: "adds the .tsx pair with tsx",
      expected: [
        ["scripts/*", "**/*.ts"],
        ["scripts/*", "**/*.mts"],
        ["scripts/*", "**/*.tsx"],
      ],
      tsx: true,
    },
    {
      description: "leaves .tsx out by default",
      expected: [
        ["scripts/*", "**/*.ts"],
        ["scripts/*", "**/*.mts"],
      ],
      tsx: false,
    },
  ])("$description", ({ expected, tsx }) => {
    // Given - one override, with or without tsx

    // When - the config is built
    const objects = overrideObjects({
      sortImportsOverrides: [{ files: ["scripts/*"], options: {} }],
      tsx,
    });

    // Then - its globs are paired with each TypeScript extension's
    expect(objects.map(({ files }) => files)).toStrictEqual([expected]);
  });

  test("gives a file two entries reach the later one's options", async () => {
    // Given - two entries over one script, the later with its own order
    const root = path.join(tmpdir(), "kit-eslint-overrides");

    const eslint = new ESLint({
      cwd: root,
      overrideConfig: createConfig({
        sortImportsOverrides: [
          { files: ["scripts/*"], options: BUILTIN_APART },
          { files: ["scripts/a.ts"], options: { order: "desc" } },
        ],
        tsconfigRootDir: root,
      }),
      overrideConfigFile: true,
    });

    // When - the script's config is worked out
    const config = (await eslint.calculateConfigForFile(
      path.join(root, "scripts/a.ts")
    )) as Pick<Linter.Config, "rules"> | undefined;

    if (config === undefined) {
      throw new Error("ESLint found no config for scripts/a.ts");
    }

    // Then - it takes the later entry's options whole, without the groups
    const options = {
      newlinesInside: "ignore",
      order: "desc",
      type: "alphabetical",
    };

    expect(config.rules).toMatchObject({
      "jj-kit/no-blank-line-in-import-group": [2, options],
      "perfectionist/sort-imports": [2, options],
    });

    expect(config.rules?.["perfectionist/sort-imports"]).not.toHaveProperty([
      1,
      "groups",
    ]);
  });

  test("names each entry by its index, in order", () => {
    // Given - an entry with no globs between two others

    // When - the config is built
    const objects = overrideObjects({
      sortImportsOverrides: [
        { files: ["scripts/*"], options: { order: "desc" } },
        { files: [], options: {} },
        { files: ["scripts/a.ts"], options: { order: "asc" } },
      ],
    });

    // Then - the empty entry adds nothing, and the later one comes last
    expect(objects.map(({ name }) => name)).toStrictEqual([
      "jj-kit-eslint-config/sort-imports-overrides/0",
      "jj-kit-eslint-config/sort-imports-overrides/2",
    ]);
  });

  test("adds nothing by default", () => {
    // Given - no overrides

    // When - the config is built
    const objects = overrideObjects({});

    // Then - no override object
    expect(objects).toStrictEqual([]);
  });
});

describe(
  "createConfig's sortImportsOverrides when linting",
  { timeout: TIMEOUT },
  () => {
    test("applies the repo's keys under the override's", async () => {
      // Given - one text in a .ts, a .mjs and a .json file under scripts/
      const text = source(
        'import { a } from "alpha";',
        'import { b } from "beta";',
        'import fs from "node:fs";',
        "",
        "export { a, b, fs };"
      );

      const files = {
        "scripts/a.ts": text,
        "scripts/b.mjs": text,
        "scripts/c.json": '{ "a": 1 }\n',
        "src/a.ts": text,
      };

      // When - it's fixed with a descending repo and the scripts' own groups
      const { outputs, reports } = await fixProject({
        files,
        options: {
          allowDefaultProject: ["scripts/*.ts"],
          sortImports: { order: "desc" },
          sortImportsOverrides: [
            { files: ["scripts/*"], options: BUILTIN_APART },
          ],
        },
      });

      /*
       * Then - the script takes the repo's order in the override's groups.
       *
       * - src/ takes the repo's order in the kit's groups, and the .mjs and
       *   .json files are left as they were.
       */
      const apart = source(
        'import fs from "node:fs";',
        "",
        'import { b } from "beta";',
        'import { a } from "alpha";',
        "",
        "export { a, b, fs };"
      );

      const joined = source(
        'import fs from "node:fs";',
        'import { b } from "beta";',
        'import { a } from "alpha";',
        "",
        "export { a, b, fs };"
      );

      expect(outputs).toHaveProperty(["scripts/a.ts"], apart);
      expect(outputs).toHaveProperty(["scripts/b.mjs"], text);
      expect(outputs).toHaveProperty(["scripts/c.json"], '{ "a": 1 }\n');
      expect(outputs).toHaveProperty(["src/a.ts"], joined);
      expect(reports).toStrictEqual([]);
    });
  }
);
