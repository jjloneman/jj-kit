import {
  chmodSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { computeFile, type Result } from "./block.ts";
import { SECTIONS } from "./conventions.ts";
import { ConventionsError, messageOf } from "./errors.ts";

/** What the command reads and where it prints. */
export type RunOptions = {
  /** The arguments after the command's name. */
  argv: string[];

  /** The folder the file's path is relative to. */
  cwd: string;

  /** Prints one line to standard error. */
  stderr: (line: string) => void;

  /** Prints one line to standard output. */
  stdout: (line: string) => void;
};

/** The command's name, which opens each message. */
const COMMAND = "jj-kit-agents-conventions";

/** The file the block goes in unless one is named. */
const DEFAULT_FILE = "AGENTS.md";

/** The exit code when the block is current, or was written. */
const EXIT_OK = 0;

/** The exit code when `--check` finds the block missing or different. */
const EXIT_DIFFERS = 1;

/** The exit code when the file, its comments or the arguments are wrong. */
const EXIT_ERROR = 2;

/** How to run the command, printed after a bad argument. */
const USAGE = `usage: ${COMMAND} [--check | --list] [<file>]`;

/**
 * Writes the shared conventions into a file, or with `--check` says whether
 * they're missing or out of date, or with `--list` prints each rule's name.
 *
 * - It writes a temporary file, then renames it over the real one, so a failed
 *   write never leaves half a file.
 *
 * @param options - The arguments, folder and output.
 * @returns 0 when all is well, 1 when `--check` finds a difference, 2 on an
 *   error.
 */
export function runAgentsConventions(options: RunOptions): number {
  const { argv, cwd, stderr, stdout } = options;
  let parsed: ReturnType<typeof parseOptions>;

  try {
    parsed = parseOptions(argv);
  } catch (error: unknown) {
    stderr(`${COMMAND}: ${messageOf(error)}`);
    stderr(USAGE);

    return EXIT_ERROR;
  }

  const { file, isCheck, isList } = parsed;

  if (isList) {
    listRules(stdout);

    return EXIT_OK;
  }

  try {
    const target = realpathSync(path.resolve(cwd, file));
    const before = readText(target);
    const result = computeFile(before);

    if (isCheck && result.after !== before) {
      stderr(`${COMMAND}: ${file}: ${describeDifference(result)}`);

      return EXIT_DIFFERS;
    }

    if (result.after === before) {
      stdout(`${COMMAND}: ${file} is up to date`);
    } else {
      replaceFile({ target, text: result.after });
      stdout(`${COMMAND}: updated ${file}`);
    }

    for (const { name, reason } of result.off) {
      stdout(`  off: ${name} (${reason})`);
    }

    return EXIT_OK;
  } catch (error: unknown) {
    stderr(`${COMMAND}: ${file}: ${describeError(error)}`);

    return EXIT_ERROR;
  }
}

/**
 * Says how a file's block differs from the current one.
 *
 * @param result - The file, before and after.
 * @returns The message, with the first line that differs, each quoted so a
 *   difference in spaces or line endings shows.
 */
function describeDifference({ current, expected }: Result): string {
  const fix = `run ${COMMAND} to write it`;

  if (current === undefined) {
    return `has no shared conventions block; ${fix}`;
  }

  const actualLines = current.split("\n");
  const expectedLines = expected.split("\n");

  // The longer side, so a line missing at the end still counts.
  const longer =
    actualLines.length > expectedLines.length ? actualLines : expectedLines;

  const index = longer.findIndex(
    (_line, at) => actualLines[at] !== expectedLines[at]
  );

  return [
    `the shared conventions block is out of date; ${fix}`,
    `  first difference, now:       ${quote(actualLines[index])}`,
    `  first difference, should be: ${quote(expectedLines[index])}`,
  ].join("\n");
}

/**
 * Says what stopped the command.
 *
 * @param error - The caught value.
 * @returns The message, which for a missing file says to create it.
 */
function describeError(error: unknown): string {
  return error instanceof Error && "code" in error && error.code === "ENOENT"
    ? "doesn't exist; create it first, with at least a title"
    : messageOf(error);
}

/**
 * Prints each section and rule by the name an `off` comment uses.
 *
 * @param stdout - Prints one line.
 */
function listRules(stdout: (line: string) => void): void {
  for (const { heading, name, rules } of SECTIONS) {
    stdout(`${name} (all of ${heading})`);

    for (const rule of rules) {
      stdout(`  ${name}/${rule.name}: ${rule.lines.join(" ")}`);
    }
  }
}

/**
 * Parses the command's arguments.
 *
 * @param argv - The arguments.
 * @returns The options.
 * @throws {@link ConventionsError} Or Node's own error, on a bad argument.
 */
function parseOptions(argv: string[]): {
  /** The file, relative to the folder the command runs in. */
  file: string;

  /** Whether to check rather than write. */
  isCheck: boolean;

  /** Whether to print the rules' names instead. */
  isList: boolean;
} {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: argv,
    options: {
      check: { default: false, type: "boolean" },
      list: { default: false, type: "boolean" },
    },
    strict: true,
  });

  const [file = DEFAULT_FILE] = positionals;

  if (positionals.length > 1) {
    throw new ConventionsError("takes one file");
  }

  if (values.list && (values.check || positionals.length > 0)) {
    throw new ConventionsError("--list goes alone");
  }

  return { file, isCheck: values.check, isList: values.list };
}

/**
 * Quotes a line, so its trailing spaces and carriage return show.
 *
 * @param line - The line, or nothing past the block's end.
 * @returns The quoted line, or a note that there's none.
 */
function quote(line: string | undefined): string {
  return line === undefined ? "(no line)" : JSON.stringify(line);
}

/**
 * Reads a file as UTF-8, refusing one that isn't, since writing it back would
 * change the bytes it can't read.
 *
 * @param file - The file's path.
 * @returns Its text, with any byte order mark.
 */
function readText(file: string): string {
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    readFileSync(file)
  );
}

/**
 * Replaces a file's text in one step, keeping its mode.
 *
 * @throws When it can't be written; the file is then as it was.
 */
function replaceFile({
  target,
  text,
}: {
  /** The file's real path, so a symlink to it stays one. */
  target: string;

  /** The new text. */
  text: string;
}): void {
  const temporary = `${target}.${String(process.pid)}.tmp`;

  try {
    writeFileSync(temporary, text);
    chmodSync(temporary, statSync(target).mode);
    renameSync(temporary, target);
  } catch (error: unknown) {
    rmSync(temporary, { force: true });

    throw error;
  }
}
