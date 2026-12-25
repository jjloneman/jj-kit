import { spawnSync } from "node:child_process";

/** What git printed, or why it didn't finish. */
export type GitResult =
  | {
      /** Its exit code, or `null` when a signal ended it. */
      status: null | number;

      /** What it printed to standard error. */
      stderr: string;

      /** What it printed to standard output. */
      stdout: string;
    }
  | { error: string };

/** How long git may take, in milliseconds: 10 seconds. */
const TIMEOUT_MS = 10_000;

/** How many milliseconds a second has, to name the timeout in seconds. */
const MS_PER_SECOND = 1000;

/**
 * Reads the first line git printed to standard error.
 *
 * @param stderr - The output.
 * @returns The line, empty when there's none.
 */
export function firstLine(stderr: string): string {
  const [line = ""] = stderr.trim().split("\n");

  return line;
}

/**
 * Runs git, with a time limit and no limit on its output.
 *
 * @returns What it printed, or why it didn't finish.
 */
export function runGit({
  args,
  cwd,
  env,
  input = "",
  timeoutMs = TIMEOUT_MS,
}: {
  /** The arguments after `git`. */
  args: string[];

  /** The folder to run it in. */
  cwd: string;

  /** Its whole environment, whose `PATH` finds it. */
  env: NodeJS.ProcessEnv;

  /** What it reads from standard input. */
  input?: string;

  /** How long it may take, in milliseconds. */
  timeoutMs?: number;
}): GitResult {
  const { error, status, stderr, stdout } = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env,
    input,
    killSignal: "SIGKILL",
    maxBuffer: Infinity,
    timeout: timeoutMs,
  });

  if (error === undefined) {
    return { status, stderr, stdout };
  }

  return "code" in error && error.code === "ETIMEDOUT"
    ? {
        error:
          `git didn't answer within ${String(timeoutMs / MS_PER_SECOND)} ` +
          `seconds`,
      }
    : { error: `git didn't run (${error.message})` };
}
