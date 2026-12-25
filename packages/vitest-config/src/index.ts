import path from "node:path";
import {
  configDefaults,
  type TestProjectConfiguration,
  type ViteUserConfig,
} from "vitest/config";

import { findProblems } from "./check-globs.ts";

/** What a repo tells the shared config about itself. */
export type ConfigOptions = CoverageOptions & (ProjectsOptions | TestsOptions);

/** What the coverage gate measures. */
export type CoverageOptions = {
  /**
   * The files left out of coverage, each file or glob with its reason.
   *
   * @example `{ "src/main.ts": "only calls main(), which the tests import" }`
   */
  exclude?: Readonly<Record<string, string>>;

  /**
   * The repo's folder, which every glob is relative to wherever Vitest starts.
   *
   * @example import.meta.dirname
   */
  root: string;

  /**
   * The globs of the files to measure, tested or not.
   *
   * @example ["src/**\/*.ts"]
   */
  sources: readonly string[];
};

/** A repo whose tests run as several Vitest projects. */
export type ProjectsOptions = {
  /** The projects, passed to Vitest as they are. */
  projects: readonly TestProjectConfiguration[];

  /** Each project names its own test files. */
  tests?: never;
};

/** A repo whose tests run as one. */
export type TestsOptions = {
  /** Without projects, `tests` names the test files. */
  projects?: never;

  /**
   * The test files' globs; no other file runs as a test.
   *
   * @example ["src/**\/*.test.ts"]
   */
  tests: readonly string[];
};

/**
 * The reporter that fails a run which measured nothing, as the file beside
 * this one: `.ts` in `src/`, `.js` once built.
 */
const NON_EMPTY_REPORTER: string = path.join(
  import.meta.dirname,
  `non-empty-reporter${path.extname(import.meta.filename)}`
);

/**
 * Creates a repo's Vitest config, with coverage gated at 100%.
 *
 * - Add any other setting with Vitest's own `mergeConfig`.
 *
 * @param options - What to measure, and which files are tests.
 * @returns The config, to export from `vitest.config.ts`.
 * @throws An error when a glob matches nothing, or an `exclude` entry has no
 *   reason, since the gate would then pass without measuring those files.
 */
export function createConfig(options: ConfigOptions): ViteUserConfig {
  const { exclude = {}, projects, root, sources, tests } = options;

  const problems = findProblems({
    exclude,
    root,
    sources,

    // With projects, the root keeps Vitest's default test globs, which are
    // the ones it leaves out of coverage.
    tests: tests ?? configDefaults.include,
  });

  if (problems.length > 0) {
    throw new Error(
      ["jj-kit-vitest-config: fix the coverage globs:", ...problems].join(
        "\n- "
      )
    );
  }

  return {
    root,
    test: {
      ...(tests === undefined
        ? { projects: [...projects] }
        : { include: [...tests] }),

      /*
       * An explicit `include` counts untested files against coverage instead
       * of leaving them out of the report.
       *
       * - `text` is listed twice: the bare entry prints to the log, and the
       *   one given a `file` writes the per-file table to `coverage/`.
       *
       * - The kit's own reporter comes last, so the others have written by the
       *   time it fails a run.
       */
      coverage: {
        exclude: Object.keys(exclude),
        include: [...sources],
        provider: "v8",
        reporter: [
          "html",
          "json",
          "json-summary",
          "text",
          ["text", { file: "coverage.txt" }],
          [NON_EMPTY_REPORTER, {}],
        ],
        thresholds: { 100: true },
      },
    },
  };
}
