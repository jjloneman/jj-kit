import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

/** What `runAgentsSize` needs from the command. */
export type AgentsSizeOptions = {
  /** The arguments after the command's name, such as `["--budget", "8192"]`. */
  argv: readonly string[];

  /** The folder a relative path, and the default `AGENTS.md`, resolve from. */
  cwd: string;

  /** The command's environment, read for `GITHUB_ACTIONS`. */
  env: NodeJS.ProcessEnv;

  /** Writes one line of the command's errors, with no newline of its own. */
  stderr: (line: string) => void;

  /** Writes one line of the command's output, with no newline of its own. */
  stdout: (line: string) => void;
};

/**
 * 24 KiB, which leaves 8 KiB of Codex's 32 KiB default
 * `project_doc_max_bytes` for nested AGENTS.md files.
 */
export const DEFAULT_BUDGET_BYTES = 24_576;

/** The command's name, which prefixes each line it writes to stderr. */
const COMMAND = "jj-kit-agents-size";

/** The file checked when no path is given, in the working folder. */
const DEFAULT_FILE = "AGENTS.md";

/** How to call the command, printed when its arguments don't parse. */
const USAGE = `usage: ${COMMAND} [--budget <bytes>] [<file>]`;

/** The command's arguments, once they parse. */
type CommandLine = {
  /** The size, in bytes, the file must stay under. */
  budget: number;

  /** The file's path as given, which resolves against `cwd` and names it. */
  label: string;
};

/** A positive whole number written in decimal digits, with no sign. */
const POSITIVE_DIGITS = /^[1-9]\d*$/u;

/**
 * Fails when an agent instructions file reaches its byte budget.
 *
 * @returns the exit code: `0` under the budget, `1` at or over it or when
 *   the file can't be read, and `2` for bad arguments.
 */
export function runAgentsSize({
  argv,
  cwd,
  env,
  stderr,
  stdout,
}: AgentsSizeOptions): number {
  const parsed = parseCommandLine(argv);

  if (typeof parsed === "string") {
    stderr(`${COMMAND}: ${parsed}`);
    stderr(USAGE);

    return 2;
  }

  const { budget, label } = parsed;
  const measured = measure(path.resolve(cwd, label));

  if (typeof measured === "string") {
    report({ env, label, message: `${label} ${measured}.`, stderr, stdout });

    return 1;
  }

  if (measured >= budget) {
    report({
      env,
      label,
      message:
        `${label} is ${measured} bytes, at or over its ${budget}-byte` +
        " budget: keep each rule to one line, and move procedures and" +
        " reasoning to other docs.",
      stderr,
      stdout,
    });

    return 1;
  }

  stdout(
    `${label} is ${measured} bytes, ${budget - measured} under its budget.`
  );

  return 0;
}

/**
 * Escapes text for a workflow command's message, as GitHub's toolkit does.
 *
 * @param text - the message.
 * @returns it with `%`, CR and LF escaped.
 */
function escapeData(text: string): string {
  return text
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
}

/**
 * Escapes text for a workflow command's property, as GitHub's toolkit does.
 *
 * @param text - the property's value, such as a file's path.
 * @returns it escaped as a message is, with `:` and `,` escaped too.
 */
function escapeProperty(text: string): string {
  return escapeData(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

/**
 * Reads a file's size.
 *
 * - A file its permission bits forbid reading fails, as `wc -c` does, though
 *   the size comes from its metadata, so a large file is never read into
 *   memory; Windows ACLs go unchecked, since `fs.access` ignores them.
 *
 * @param file - the file's absolute path.
 * @returns its size in bytes, or why it has none, worded to follow its path.
 */
function measure(file: string): number | string {
  try {
    const stats = statSync(file);

    if (!stats.isFile()) {
      return "isn't a file";
    }

    accessSync(file, constants.R_OK);

    return stats.size;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return "doesn't exist";
    }

    return `can't be read: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/**
 * Reads the command's arguments.
 *
 * @param argv - the arguments after the command's name.
 * @returns the budget and the file's path as given, or why they don't parse.
 */
function parseCommandLine(argv: readonly string[]): CommandLine | string {
  let positionals: string[];
  let budgetText: string | undefined;

  try {
    ({
      positionals,
      values: { budget: budgetText },
    } = parseArgs({
      allowPositionals: true,
      args: [...argv],
      options: { budget: { type: "string" } },
    }));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  if (positionals.length > 1) {
    return `takes one file, not ${positionals.length}`;
  }

  const [label = DEFAULT_FILE] = positionals;

  if (label === "") {
    return "the file's path is empty";
  }

  if (budgetText === undefined) {
    return { budget: DEFAULT_BUDGET_BYTES, label };
  }

  const budget = Number(budgetText);

  if (!POSITIVE_DIGITS.test(budgetText) || !Number.isSafeInteger(budget)) {
    return `--budget takes a positive whole number of bytes, not "${budgetText}"`;
  }

  return { budget, label };
}

/**
 * Reports a failure: as an error annotation under GitHub Actions, whose
 * runner reads workflow commands from stdout, or on stderr elsewhere.
 */
function report({
  env,
  label,
  message,
  stderr,
  stdout,
}: {
  /** The command's environment. */
  env: NodeJS.ProcessEnv;

  /** The file's path as given, which the annotation names. */
  label: string;

  /** What went wrong. */
  message: string;

  /** Writes one line to stderr. */
  stderr: (line: string) => void;

  /** Writes one line to stdout. */
  stdout: (line: string) => void;
}): void {
  if (env.GITHUB_ACTIONS === "true") {
    stdout(`::error file=${escapeProperty(label)}::${escapeData(message)}`);
  } else {
    stderr(`${COMMAND}: ${message}`);
  }
}
