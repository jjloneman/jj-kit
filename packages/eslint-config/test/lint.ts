/*
 * Lints fabricated files the way a consumer's `eslint .` would: from a scratch
 * folder with its own `tsconfig.json`, under `createConfig`'s config.
 *
 * - The fixture's `tsconfig.json` sets `types: []` and includes only `src/`,
 *   so it needs no `node_modules`, and a file outside `src/` tests
 *   `allowDefaultProject`.
 *
 * - Typed linting starts a TypeScript program per run, about a second, so each
 *   test makes one run over all its files.
 */

import { ESLint, type Linter } from "eslint";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createConfig, type KitEslintOptions } from "../src/index.ts";

/** One message ESLint reported, reduced to what tests compare. */
export type Report = {
  /** The file, relative to the scratch folder. */
  file: string;

  /** The line the message starts on; ESLint leaves it out of a fatal one. */
  line: number | undefined;

  /** The rule ID, or `null` for a fatal parse or project error. */
  ruleId: null | string;
};

/**
 * The fixture's `tsconfig.json`, which typed linting resolves `src/` by.
 *
 * - Nothing checks its shape yet: type-fest's `TsConfigJson` fits it with
 *   `satisfies` (checked 2026-11-29), but would be a dependency for one type,
 *   so a zero-dependency one is tracked in
 *   https://github.com/jjloneman/safe-fns/issues/190, to use instead.
 */
const TSCONFIG: string = JSON.stringify({
  compilerOptions: {
    jsx: "preserve",
    lib: ["esnext"],
    module: "nodenext",
    noEmit: true,
    strict: true,
    target: "esnext",
    types: [],
  },
  include: ["src"],
});

/** What one lint run of a scratch project found. */
export type ProjectRun = {
  /** Each file's text after `--fix`, or as written without it. */
  outputs: Record<string, string>;

  /** Every message left, sorted by file, then line. */
  reports: Report[];
};

/**
 * Lints a scratch project with `--fix`, as `eslint --fix .` would, applying
 * ESLint's passes until nothing more changes or its pass limit stops it.
 *
 * @returns each file's fixed text and the messages left after it.
 */
export async function fixProject({
  configs,
  files,
  options = {},
}: {
  /** Config objects to add after `createConfig`'s, as a repo's would be. */
  configs?: Linter.Config[] | undefined;

  /** The files' contents, by path relative to the scratch folder. */
  files: Record<string, string>;

  /** What to pass `createConfig` besides `tsconfigRootDir`. */
  options?: Omit<KitEslintOptions, "tsconfigRootDir"> | undefined;
}): Promise<ProjectRun> {
  return runProject({ configs, files, isFixing: true, options, rootDir: "." });
}

/**
 * Writes `files` and a `tsconfig.json` to a scratch folder, lints it with
 * `createConfig`, and removes it.
 *
 * @returns every message, sorted by file, then line.
 */
export async function lintProject({
  files,
  options = {},
  rootDir = ".",
}: {
  /** The files' contents, by path relative to the scratch folder. */
  files: Record<string, string>;

  /** What to pass `createConfig` besides `tsconfigRootDir`. */
  options?: Omit<KitEslintOptions, "tsconfigRootDir"> | undefined;

  /**
   * The folder to pass as `tsconfigRootDir`, relative to the scratch folder,
   * which ESLint runs from; the scratch folder itself by default.
   */
  rootDir?: string;
}): Promise<Report[]> {
  const { reports } = await runProject({
    files,
    isFixing: false,
    options,
    rootDir,
  });

  return reports;
}

/**
 * Lints a project and keeps only one rule's messages.
 *
 * @returns that rule's messages, as `<file>:<line>`.
 */
export async function reportsOf({
  files,
  options,
  ruleId,
}: {
  /** The files' contents, by path relative to the scratch folder. */
  files: Record<string, string>;

  /** What to pass `createConfig` besides `tsconfigRootDir`. */
  options?: Omit<KitEslintOptions, "tsconfigRootDir"> | undefined;

  /** The rule whose messages to keep, or `null` for fatal ones. */
  ruleId: null | string;
}): Promise<string[]> {
  const reports = await lintProject({ files, options });

  return reports
    .filter((report) => report.ruleId === ruleId)
    .map(({ file, line }) => `${file}:${String(line)}`);
}

/**
 * Joins source lines with a trailing newline, as Prettier leaves a file.
 *
 * @param lines - the file's lines.
 * @returns the file's text.
 */
export function source(...lines: string[]): string {
  return `${lines.join("\n")}\n`;
}

/**
 * Writes `files` and a `tsconfig.json` to a scratch folder, lints it with
 * `createConfig` and any later `configs`, with or without `--fix`, and removes
 * it.
 *
 * @returns each file's output and every message left.
 */
async function runProject({
  configs = [],
  files,
  isFixing,
  options,
  rootDir,
}: {
  /** Config objects to add after `createConfig`'s; none by default. */
  configs?: Linter.Config[] | undefined;

  /** The files' contents, by path relative to the scratch folder. */
  files: Record<string, string>;

  /** Whether to apply fixes, as `eslint --fix` does. */
  isFixing: boolean;

  /** What to pass `createConfig` besides `tsconfigRootDir`. */
  options: Omit<KitEslintOptions, "tsconfigRootDir">;

  /** The folder to pass as `tsconfigRootDir`, relative to the scratch one. */
  rootDir: string;
}): Promise<ProjectRun> {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kit-eslint-")));

  try {
    const written: Record<string, string> = {
      "tsconfig.json": TSCONFIG,
      ...files,
    };

    for (const [file, text] of Object.entries(written)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }

    const eslint = new ESLint({
      cwd: root,
      fix: isFixing,
      overrideConfig: [
        ...createConfig({
          ...options,
          tsconfigRootDir: path.join(root, rootDir),
        }),
        ...configs,
      ],
      overrideConfigFile: true,
    });

    const results = await eslint.lintFiles(["."]);

    const outputs = Object.fromEntries(
      results.map((result) => [
        path.relative(root, result.filePath),
        result.output ?? written[path.relative(root, result.filePath)] ?? "",
      ])
    );

    const reports = results
      .flatMap((result) =>
        result.messages.map((message): Report => ({
          file: path.relative(root, result.filePath),
          line: message.line,
          ruleId: message.ruleId,
        }))
      )
      .sort(
        (a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0)
      );

    return { outputs, reports };
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
}
