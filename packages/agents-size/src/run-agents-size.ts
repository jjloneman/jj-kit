import path from "node:path";
import { parseArgs } from "node:util";

import { measure } from "./measure.ts";
import {
  ADVICE,
  AGENTS_FILE,
  checkNested,
  DEFAULT_COMBINED_BUDGET_BYTES,
} from "./nested.ts";

/** What `runAgentsSize` needs from the command. */
export type AgentsSizeOptions = {
  /** The arguments after the command's name, such as `["--budget", "8192"]`. */
  argv: readonly string[];

  /** The folder a relative path, and the default `AGENTS.md`, resolve from. */
  cwd: string;

  /** The command's environment, read for `GITHUB_ACTIONS` and run git with. */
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

/** How to call the command, printed when its arguments don't parse. */
const USAGE =
  `usage: ${COMMAND} [--budget <bytes>]` +
  " [--nested [--combined-budget <bytes>]] [<file>]";

/** The command's arguments, once they parse. */
type CommandLine = {
  /** The size, in bytes, the file must stay under. */
  budget: number;

  /** The combined check's budget in bytes, `undefined` without `--nested`. */
  combinedBudget: number | undefined;

  /** The file's path as given, which resolves against `cwd` and names it. */
  label: string;
};

/** A positive whole number written in decimal digits, with no sign. */
const POSITIVE_DIGITS = /^[1-9]\d*$/u;

/**
 * Fails when an agent instructions file reaches its byte budget, and, with
 * `--nested`, when it and the AGENTS.md files below it reach a combined one.
 *
 * @returns the exit code: `0` under the budgets, `1` at or over one or when
 *   a file can't be read or listed, and `2` for bad arguments.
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

  const { budget, combinedBudget, label } = parsed;
  const file = path.resolve(cwd, label);
  const measured = measure(file);

  if (typeof measured === "string") {
    report({ env, label, message: `${label} ${measured}.`, stderr, stdout });

    return 1;
  }

  const hasTopFailed = measured >= budget;

  if (hasTopFailed) {
    report({
      env,
      label,
      message:
        `${label} is ${measured} bytes, at or over its ${budget}-byte` +
        ` budget: ${ADVICE}`,
      stderr,
      stdout,
    });
  } else {
    stdout(
      `${label} is ${measured} bytes, ${budget - measured} under its budget.`
    );
  }

  if (combinedBudget === undefined) {
    return hasTopFailed ? 1 : 0;
  }

  const { failures, summary } = checkNested({
    combinedBudget,
    cwd,
    env,
    file,
    hasTopFailed,
    label,
    topSize: measured,
  });

  for (const failure of failures) {
    report({ env, ...failure, stderr, stdout });
  }

  if (summary !== undefined) {
    stdout(summary);
  }

  return hasTopFailed || failures.length > 0 ? 1 : 0;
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
 * Reads a byte budget given as an option.
 *
 * @returns the budget, or why it doesn't parse.
 */
function parseBudget({
  name,
  text,
}: {
  /** The option's name, such as `--budget`. */
  name: string;

  /** The option's value as given. */
  text: string;
}): number | string {
  const budget = Number(text);

  if (!POSITIVE_DIGITS.test(text) || !Number.isSafeInteger(budget)) {
    return `${name} takes a positive whole number of bytes, not "${text}"`;
  }

  return budget;
}

/**
 * Reads the command's arguments.
 *
 * @param argv - the arguments after the command's name.
 * @returns the budgets and the file's path as given, or why they don't parse.
 */
function parseCommandLine(argv: readonly string[]): CommandLine | string {
  let positionals: string[];
  let budgetText: string | undefined;
  let combinedText: string | undefined;
  let isNested: boolean | undefined;

  try {
    ({
      positionals,
      values: {
        budget: budgetText,
        "combined-budget": combinedText,
        nested: isNested,
      },
    } = parseArgs({
      allowPositionals: true,
      args: [...argv],
      options: {
        budget: { type: "string" },
        "combined-budget": { type: "string" },
        nested: { type: "boolean" },
      },
    }));
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }

  if (positionals.length > 1) {
    return `takes one file, not ${positionals.length}`;
  }

  const [label = AGENTS_FILE] = positionals;

  if (label === "") {
    return "the file's path is empty";
  }

  const budget =
    budgetText === undefined
      ? DEFAULT_BUDGET_BYTES
      : parseBudget({ name: "--budget", text: budgetText });

  if (typeof budget === "string") {
    return budget;
  }

  if (isNested !== true) {
    return combinedText === undefined
      ? { budget, combinedBudget: undefined, label }
      : "--combined-budget needs --nested";
  }

  if (path.basename(label) !== AGENTS_FILE) {
    return `--nested measures ${AGENTS_FILE} files, so the file can't be "${label}"`;
  }

  const combinedBudget =
    combinedText === undefined
      ? DEFAULT_COMBINED_BUDGET_BYTES
      : parseBudget({ name: "--combined-budget", text: combinedText });

  if (typeof combinedBudget === "string") {
    return combinedBudget;
  }

  return { budget, combinedBudget, label };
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
