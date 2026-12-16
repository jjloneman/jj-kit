import {
  chmodSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import type { RootFacts } from "./repo.ts";

import { checkAlt } from "./checks.ts";
import { BadgeError, messageOf } from "./errors.ts";
import { computeReadme, type ReadmeResult } from "./readme.ts";

/** What the command reads and where it prints. */
export type RunOptions = {
  /** The arguments after the command's name. */
  argv: string[];

  /** The folder README paths are relative to. */
  cwd: string;

  /** Prints to standard error. */
  stderr: (text: string) => void;

  /** Prints to standard output. */
  stdout: (text: string) => void;
};

/**
 * Characters git allows in no branch name, but for those `checkAlt` refuses
 * (git-check-ref-format).
 */
const NOT_IN_A_BRANCH = /[ ~:?*]/u;

/** The exit code when every row matches, or every write went through. */
const EXIT_OK = 0;

/** The exit code when `--check` finds a row that differs. */
const EXIT_DIFFERS = 1;

/** The exit code when a README, its manifest or the arguments are wrong. */
const EXIT_ERROR = 2;

/** The command's name, which opens each message. */
const COMMAND = "jj-kit-readme-badges";

/** How to run the command, printed after a bad argument. */
const USAGE = `usage: ${COMMAND} [--check] [--branch <name>] [--workflow <file>] [<readme>...]`;

/** A workflow's file name: no folder, ending in `.yml` or `.yaml`. */
const WORKFLOW_FILE = /^[\w.-]+\.ya?ml$/u;

/**
 * Writes each README's badge row, or with `--check` reports each one that
 * differs from what it would write.
 *
 * - Every README is computed before any is written, so a bad one leaves
 *   every file as it was.
 *
 * - Each write goes to a temporary file first, then replaces the README, so
 *   a failed write never leaves half a file.
 *
 * @param options - The arguments, folder and output.
 * @returns 0 when all is well, 1 when `--check` finds a difference, 2 on an
 *   error.
 */
export function runReadmeBadges(options: RunOptions): number {
  const { cwd, stderr, stdout } = options;
  let parsed: ReturnType<typeof parseOptions>;

  try {
    parsed = parseOptions(options.argv);
  } catch (error: unknown) {
    stderr(`${COMMAND}: ${messageOf(error)}\n${USAGE}\n`);

    return EXIT_ERROR;
  }

  const roots = new Map<string, RootFacts>();
  const results: { file: string; result: ReadmeResult }[] = [];
  let hasErrors = false;

  for (const file of parsed.readmes) {
    try {
      results.push({
        file,
        result: computeReadme({
          branch: parsed.branch,
          path: path.resolve(cwd, file),
          roots,
          workflow: parsed.workflow,
        }),
      });
    } catch (error: unknown) {
      hasErrors = true;
      stderr(`${COMMAND}: ${file}: ${messageOf(error)}\n`);
    }
  }

  const changed = results.filter(
    ({ result }) => result.after !== result.before
  );

  if (parsed.isCheck) {
    for (const { file, result } of changed) {
      stdout(describeDifference({ file, result }));
    }

    if (hasErrors) {
      return EXIT_ERROR;
    }

    return changed.length === 0 ? EXIT_OK : EXIT_DIFFERS;
  }

  if (hasErrors) {
    stderr(`${COMMAND}: wrote nothing\n`);

    return EXIT_ERROR;
  }

  for (const { file, result } of changed) {
    // A symlinked README is written through, keeping the link and its mode.
    const target = result.realPath;
    const temporary = `${target}.${String(process.pid)}.tmp`;

    try {
      const { mode } = statSync(target);

      writeFileSync(temporary, result.after);
      chmodSync(temporary, mode);
      renameSync(temporary, target);
    } catch (error: unknown) {
      rmSync(temporary, { force: true });
      stderr(`${COMMAND}: ${file}: can't be written (${messageOf(error)})\n`);

      return EXIT_ERROR;
    }

    stdout(`${COMMAND}: updated ${file}\n`);
  }

  return EXIT_OK;
}

/**
 * Prints a README whose row differs: the row it holds, then the row it would
 * get.
 *
 * @returns The report.
 */
function describeDifference({
  file,
  result,
}: {
  /** The README's path as given. */
  file: string;

  /** The README's rows. */
  result: ReadmeResult;
}): string {
  if (result.current?.join("\n") === result.row.join("\n")) {
    return (
      `${COMMAND}: ${file}: the badges match, but the blank lines or ` +
      `line endings between the markers differ; run ${COMMAND} to rewrite ` +
      `them\n`
    );
  }

  const actual =
    result.current === undefined
      ? ["(no badge markers yet)"]
      : orEmptyRow(result.current);

  return [
    `${COMMAND}: ${file}: the badge row differs; run ${COMMAND} to rewrite it`,
    "--- actual",
    ...actual,
    "+++ expected",
    ...orEmptyRow(result.row),
    "",
  ].join("\n");
}

/**
 * Stands in a note for an empty row, so the report never shows nothing.
 *
 * @param row - The badge lines.
 * @returns The lines, or a note when there are none.
 */
function orEmptyRow(row: string[]): string[] {
  return row.length === 0 ? ["(empty row)"] : row;
}

/**
 * Parses the command's arguments.
 *
 * @param argv - The arguments.
 * @returns The options, with `README.md` when no README is named.
 * @throws {@link BadgeError} Or Node's own error, on a bad argument.
 */
function parseOptions(argv: string[]): {
  /** The default branch. */
  branch: string;

  /** Whether to check rather than write. */
  isCheck: boolean;

  /** The READMEs, relative to the cwd. */
  readmes: string[];

  /** The CI workflow's file name. */
  workflow: string;
} {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: argv,
    options: {
      branch: { default: "main", type: "string" },
      check: { default: false, type: "boolean" },
      workflow: { default: "ci.yml", type: "string" },
    },
    strict: true,
  });

  if (!WORKFLOW_FILE.test(values.workflow)) {
    throw new BadgeError(
      `--workflow takes a file name under .github/workflows/, such as ci.yml`
    );
  }

  // The name goes into the alt text of the badges that read the branch.
  if (
    checkAlt(values.branch) !== undefined ||
    NOT_IN_A_BRANCH.test(values.branch)
  ) {
    throw new BadgeError(
      "--branch takes a branch name git allows, with a letter or digit, no " +
        "line break, no space at either end, and none of ] < { ` $$"
    );
  }

  return {
    branch: values.branch,
    isCheck: values.check,
    readmes: positionals.length === 0 ? ["README.md"] : positionals,
    workflow: values.workflow,
  };
}
