import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { log, PRE_COMMIT_COMMAND, runCommand } from "./process.ts";

/** One problem in an ESLint JSON result. */
export type EslintMessage = {
  /** The column it starts at. */
  column: number;

  /** The line it starts at. */
  line: number;

  /** What's wrong. */
  message: string;

  /** The rule that found it, or `null` for a parsing error. */
  ruleId: null | string;

  /** `1` for a warning, `2` for an error. */
  severity: 1 | 2;
};

/** The part of one ESLint JSON result the hook reads. */
export type EslintResult = {
  /** How many errors are left after any fixes. */
  errorCount: number;

  /** The file's absolute path, or the stdin file name, resolved. */
  filePath: string;

  /** What ESLint reports, errors and warnings alike. */
  messages: EslintMessage[];

  /** The fixed text, present only when a fix changed something. */
  output?: string;

  /** How many warnings are left after any fixes. */
  warningCount: number;
};

/** What one ESLint run found. */
export type EslintRun = {
  /** Each file's result, empty when ESLint couldn't lint at all. */
  results: EslintResult[];

  /** ESLint's exit code: `1` for problems, `2` when it couldn't lint. */
  status: number;
};

/**
 * ESLint's flags for every run.
 *
 * - `--no-error-on-unmatched-pattern` and `--no-warn-ignored` keep it quiet
 *   about files it doesn't lint.
 */
export const ESLINT_FLAGS: readonly string[] = [
  "--no-error-on-unmatched-pattern",
  "--no-warn-ignored",
];

/**
 * Prints a failed file's problems, from a second run over its unfixed text,
 * whose lines are the ones the user has.
 *
 * - An error only the fixed text has, such as on a line okf's fix wrote, isn't
 *   in that run, so when it finds no error, the fixed text's problems are
 *   printed instead, without positions, so the commit never stops unexplained.
 */
export function reportFailure({
  filePath,
  fixed,
  unfixed,
}: {
  /** The file's path from the repo root. */
  filePath: string;

  /** ESLint's problems for the fixed text. */
  fixed: readonly EslintMessage[];

  /** ESLint's problems for the file as the user staged it. */
  unfixed: readonly EslintMessage[];
}): void {
  const isOnlyInFixed = hasError(fixed) && !hasError(unfixed);

  reportProblems({
    filePath,
    hasPositions: !isOnlyInFixed,
    messages: isOnlyInFixed ? fixed : unfixed,
  });
}

/**
 * Prints the errors ESLint's second run found, once its own fix and Prettier
 * had changed the file its first run passed.
 *
 * - They have no positions, since the file is put back as the user staged it,
 *   and a last line says why ESLint may not report them on it.
 */
export function reportFormattedFailure({
  filePath,
  messages,
}: {
  /** The file's path from the repo root. */
  filePath: string;

  /** ESLint's problems for the formatted text. */
  messages: readonly EslintMessage[];
}): void {
  const errors = messages.filter(isError);

  if (errors.length === 0) {
    return;
  }

  reportProblems({ filePath, hasPositions: false, messages: errors });

  log({
    command: PRE_COMMIT_COMMAND,
    message: `ESLint reports this in ${filePath} only once its own fix and Prettier have run, so run \`eslint --fix\`, then \`prettier --write\`, on the file, then fix it`,
  });
}

/** Prints each problem ESLint found, one per line, as `path:line:col`. */
export function reportProblems({
  filePath,
  hasPositions = true,
  messages,
}: {
  /** The file's path from the repo root. */
  filePath: string;

  /** Whether the positions are ones the user can look up. */
  hasPositions?: boolean;

  /** ESLint's problems for it. */
  messages: readonly EslintMessage[];
}): void {
  for (const { column, line, message, ruleId, severity } of messages) {
    const level = severity === 2 ? "error" : "warning";
    const position = hasPositions ? `:${String(line)}:${String(column)}` : "";
    const rule = ruleId === null ? "" : ` (${ruleId})`;

    log({
      command: PRE_COMMIT_COMMAND,
      message: `${filePath}${position} ${level} ${message}${rule}`,
    });
  }
}

/**
 * Runs ESLint with JSON results written to a file of their own, so anything
 * a config, plugin or parser prints to stdout can't corrupt them.
 *
 * @returns the exit code and each file's result.
 */
export function runEslint({
  args,
  env,
  eslint,
  input,
  root,
}: {
  /** ESLint's own arguments, after the JSON flags, so they may end in `--`. */
  args: readonly string[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command. */
  eslint: string;

  /** What to write to its stdin, for a `--stdin` run. */
  input?: Buffer;

  /** The repo root, where ESLint looks for its config. */
  root: string;
}): EslintRun {
  const folder = mkdtempSync(path.join(tmpdir(), "jj-kit-eslint-"));
  const outputFile = path.join(folder, "results.json");

  try {
    const { status } = runCommand({
      args: [
        eslint,
        "--format=json",
        `--output-file=${outputFile}`,
        ...ESLINT_FLAGS,
        ...args,
      ],
      command: process.execPath,
      cwd: root,
      env,
      isStdoutInherited: true,
      ...(input === undefined ? {} : { input }),
    });

    return {
      results:
        status > 1
          ? []
          : (JSON.parse(readFileSync(outputFile, "utf8")) as EslintResult[]),
      status,
    };
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

/**
 * Tells whether any problem is an error, not a warning.
 *
 * @param messages - ESLint's problems for a file.
 * @returns whether one is.
 */
function hasError(messages: readonly EslintMessage[]): boolean {
  return messages.some(isError);
}

/**
 * Tells whether a problem is an error, not a warning.
 *
 * @param message - the problem.
 * @returns whether it is.
 */
function isError({ severity }: EslintMessage): boolean {
  return severity === 2;
}
