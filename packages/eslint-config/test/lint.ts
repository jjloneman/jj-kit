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
import { ESLint } from "eslint";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { KitEslintOptions } from "../src/index.ts";

import { createConfig } from "../src/index.ts";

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
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kit-eslint-")));

  try {
    for (const [file, text] of Object.entries({
      "tsconfig.json": TSCONFIG,
      ...files,
    })) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), text);
    }

    const eslint = new ESLint({
      cwd: root,
      overrideConfig: createConfig({
        ...options,
        tsconfigRootDir: path.join(root, rootDir),
      }),
      overrideConfigFile: true,
    });
    const results = await eslint.lintFiles(["."]);

    return results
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
  } finally {
    rmSync(root, { force: true, recursive: true });
  }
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
