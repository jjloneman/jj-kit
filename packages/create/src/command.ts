import { spawnSync, type SpawnSyncReturns } from "node:child_process";

import { CreateError } from "./errors.ts";

/** What a command printed, and how it ended. */
export type CommandResult = {
  /** Its exit code, or `null` when a signal ended it. */
  status: null | number;

  /** What it printed to standard error, empty when it was shown instead. */
  stderr: string;

  /** What it printed to standard output, empty when it was shown instead. */
  stdout: string;
};

/** Runs a command and waits for it. */
export type RunCommand = (options: {
  /** Its arguments. */
  args: string[];

  /** Its name, found on `PATH`. */
  command: string;

  /** The folder it runs in. */
  cwd: string;

  /** What it reads from standard input. */
  input?: string;

  /** Whether it uses the terminal itself, rather than being read from here. */
  isShown?: boolean;
}) => CommandResult;

/**
 * Makes the function that runs commands.
 *
 * @param env - The environment to run them in.
 * @returns The function, which throws a {@link CreateError} when a command
 *   can't start.
 */
export function makeRunCommand(env: NodeJS.ProcessEnv): RunCommand {
  return ({ args, command, cwd, input = "", isShown = false }) => {
    // Both outputs are `null` when the command had the terminal.
    const result: SpawnSyncReturns<null | string> = spawnSync(command, args, {
      cwd,
      encoding: "utf8",
      env,
      maxBuffer: Infinity,
      ...(isShown ? { stdio: "inherit" } : { input }),
    });

    const { error, status, stderr, stdout } = result;

    if (error !== undefined) {
      throw new CreateError(
        "code" in error && error.code === "ENOENT"
          ? `${command} isn't installed, or isn't on PATH`
          : `${command} didn't run (${error.message})`
      );
    }

    return { status, stderr: stderr ?? "", stdout: stdout ?? "" };
  };
}

/**
 * Runs a command that must succeed.
 *
 * @returns What it printed to standard output, with no space around it.
 * @throws {@link CreateError} When it fails, with what it said.
 */
export function runOrThrow({
  run,
  ...options
}: {
  /** Runs commands. */
  run: RunCommand;
} & Parameters<RunCommand>[0]): string {
  const { status, stderr, stdout } = run(options);

  if (status !== 0) {
    const said = stderr.trim() === "" ? stdout.trim() : stderr.trim();

    throw new CreateError(
      `${[options.command, ...options.args].join(" ")} failed` +
        (said === "" ? "" : `:\n${said}`)
    );
  }

  return stdout.trim();
}
