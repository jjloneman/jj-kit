import { ESLint } from "eslint";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { createConfig, sortImportsRules } from "../src/index.ts";
import { fixProject, source } from "./lint.ts";

/**
 * How long each test may take, in milliseconds.
 *
 * - The first test is the file's first to build a config, and in a run whose
 *   load average reached 103 on an 8-core machine, it ran past Vitest's
 *   5-second default.
 *
 * - The later tests lint with a TypeScript program, the slowest taking 15
 *   seconds in that run, so this allows four times this file's slowest.
 *
 * - It's the 60 seconds the kit's other slow tests allow, such as
 *   `jj-kit-tsconfig`'s tsc runs, timed out by the same load.
 */
const TIMEOUT = 60_000;

/** Two imports out of order, which `sort-imports` swaps. */
const UNSORTED: string = source(
  'import { b } from "beta";',
  'import { a } from "alpha";',
  "",
  "export { a, b };"
);

/** {@link UNSORTED}, sorted. */
const SORTED: string = source(
  'import { a } from "alpha";',
  'import { b } from "beta";',
  "",
  "export { a, b };"
);

/**
 * Lists the plugins ESLint registers for one file under `createConfig`.
 *
 * @param file - the file, relative to a scratch root that needn't exist.
 * @returns the plugins' namespaces, sorted.
 */
async function pluginsFor(file: string): Promise<string[]> {
  const root = path.join(tmpdir(), "kit-eslint-plugins");

  const eslint = new ESLint({
    cwd: root,
    overrideConfig: createConfig({ tsconfigRootDir: root }),
    overrideConfigFile: true,
  });

  const config = (await eslint.calculateConfigForFile(
    path.join(root, file)
  )) as { plugins: Record<string, unknown> };

  return Object.keys(config.plugins).sort();
}

describe("createConfig's plugins", { timeout: TIMEOUT }, () => {
  test("registers every TypeScript plugin for a .mjs file", async () => {
    // Given - the plugins a `.ts` file gets, which its presets register
    const typescript = await pluginsFor("src/a.ts");

    // When - those a `.mjs` file gets are listed
    const javascript = await pluginsFor("src/a.mjs");

    // Then - they're the same, so a preset's new plugin can't stay TS-only
    expect(javascript).toStrictEqual(typescript);
  });
});

describe(
  "the kit's plugins in a later config object",
  { timeout: TIMEOUT },
  () => {
    test("turns import rules on for a .mjs file its glob reaches", async () => {
      // Given - a later object for `scripts/*`, over a `.ts` and a `.mjs` file
      const files = { "scripts/a.ts": UNSORTED, "scripts/b.mjs": UNSORTED };

      // When - it's fixed
      const { outputs, reports } = await fixProject({
        configs: [{ files: ["scripts/*"], rules: sortImportsRules() }],
        files,
        options: { allowDefaultProject: ["scripts/*.ts"] },
      });

      // Then - both files' imports are sorted, with nothing left to report
      expect(outputs).toHaveProperty(["scripts/a.ts"], SORTED);
      expect(outputs).toHaveProperty(["scripts/b.mjs"], SORTED);
      expect(reports).toStrictEqual([]);
    });

    test("turns every plugin's rules on for a .mjs file", async () => {
      // Given - a `.mjs` file that breaks one rule of each plugin
      const files = {
        "scripts/run.mjs": source(
          "/**",
          " * Runs it.",
          " *",
          " * @param options.name - {who.",
          " */",
          "export function run({ name }) {",
          "  const unused = { b: 1, a: 2 };",
          "  return name",
          "}"
        ),
      };

      // When - a later object turns on a rule from each plugin for it
      const { outputs, reports } = await fixProject({
        configs: [
          {
            files: ["scripts/*"],
            rules: {
              "@stylistic/semi": "error",
              "@typescript-eslint/no-unused-vars": "error",
              "jj-kit/no-dotted-jsdoc-param": "error",
              "perfectionist/sort-objects": "error",
              "tsdoc/syntax": "error",
            },
          },
        ],
        files,
      });

      // Then - each plugin's rule reports, or was fixed, in the `.mjs` file
      expect(outputs["scripts/run.mjs"]).toContain("{ a: 2, b: 1 };");
      expect(outputs["scripts/run.mjs"]).toContain("return name;");

      expect(new Set(reports.map(({ ruleId }) => ruleId))).toStrictEqual(
        new Set([
          "@typescript-eslint/no-unused-vars",
          "jj-kit/no-dotted-jsdoc-param",
          "tsdoc/syntax",
        ])
      );
    });

    test.each([
      {
        description: "a .json",
        file: "scripts/data.json",
        text: '{ "a": 1 }\n',
      },
      {
        description: "a .json5",
        file: "scripts/data.json5",
        text: "{ a: 1 }\n",
      },
      { description: "a .yaml", file: "scripts/data.yaml", text: "a: 1\n" },
    ])(
      "stops on $description file with the language error",
      async ({ file, text }) => {
        // Given - a later object for `scripts/*`, which reaches the file
        const files = { [file]: text };

        // When - it's fixed
        const run = fixProject({
          configs: [{ files: ["scripts/*"], rules: sortImportsRules() }],
          files,
        });

        // Then - ESLint names the kit's JavaScript rule, not a missing plugin
        await expect(run).rejects.toThrow(
          /do not support the language[^]*no-blank-line-in-import-group/u
        );
      }
    );
  }
);
