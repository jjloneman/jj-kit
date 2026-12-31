import { spawnSync } from "node:child_process";
import {
  closeSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** What a finished child process left behind. */
export type Finished = {
  /** Its exit code. */
  status: number;

  /** What it wrote to stderr, or nothing unless stderr was piped. */
  stderr: Buffer;

  /** What it wrote to stdout, or nothing when stdout was inherited. */
  stdout: Buffer;
};

/** The commit-msg command's name, which prefixes its messages. */
export const COMMIT_MSG_COMMAND = "jj-kit-commit-msg";

/** The pre-commit command's name, which prefixes its messages. */
export const PRE_COMMIT_COMMAND = "jj-kit-pre-commit";

/** The pre-push command's name, which prefixes its messages. */
export const PRE_PUSH_COMMAND = "jj-kit-pre-push";

/**
 * Most bytes of paths one command line carries, a quarter of macOS's 1 MiB
 * `ARG_MAX`, which also has to hold the environment.
 */
export const MAX_ARG_BYTES: number = 256 * 1024;

/**
 * Splits paths into runs whose combined length stays under `maxBytes`, so
 * no single command line overflows `ARG_MAX`.
 *
 * @returns the runs, in order; a path longer than `maxBytes` gets a run of
 *   its own.
 */
export function chunkPaths({
  maxBytes = MAX_ARG_BYTES,
  paths,
}: {
  /** The most bytes of paths a run may hold. */
  maxBytes?: number;

  /** The paths to split. */
  paths: readonly string[];
}): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let currentBytes = 0;

  for (const filePath of paths) {
    const bytes = Buffer.byteLength(filePath) + 1;

    if (current.length > 0 && currentBytes + bytes > maxBytes) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }

    current.push(filePath);
    currentBytes += bytes;
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

/**
 * Finds the repo root, which git's paths and the tools' configs are
 * relative to.
 *
 * @returns its absolute path.
 */
export function findRoot({
  cwd,
  env,
}: {
  /** A folder inside the repo. */
  cwd: string;

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;
}): string {
  const output = git({ args: ["rev-parse", "--show-toplevel"], cwd, env });

  return output.toString("utf8").replace(/\n$/u, "");
}

/**
 * Runs git with every path read literally, failing on a non-zero exit.
 *
 * - `--literal-pathspecs` keeps a name such as `:0:x` from reading as
 *   pathspec magic.
 *
 * @returns what git wrote to stdout.
 */
export function git({
  args,
  cwd,
  env,
  input,
  isStderrIgnored = false,
}: {
  /** git's arguments, after `--literal-pathspecs`. */
  args: readonly string[];

  /** The folder to run it in. */
  cwd: string;

  /** The environment, which carries `GIT_INDEX_FILE` from the hook. */
  env: NodeJS.ProcessEnv;

  /** What to write to its stdin. */
  input?: Buffer | string;

  /** Whether git's stderr is dropped rather than shown. */
  isStderrIgnored?: boolean;
}): Buffer {
  const { status, stdout } = runCommand({
    args: ["--literal-pathspecs", ...args],
    command: "git",
    cwd,
    env,
    stderr: isStderrIgnored ? "ignore" : "inherit",
    ...(input === undefined ? {} : { input }),
  });

  if (status !== 0) {
    throw new Error(`git ${args.join(" ")} exited with ${String(status)}`);
  }

  return stdout;
}

/**
 * Writes one line to stderr under the command's name, where git shows a
 * hook's output.
 */
export function log({
  command,
  message,
}: {
  /** The command's name, such as `jj-kit-pre-commit`. */
  command: string;

  /** The line to write. */
  message: string;
}): void {
  process.stderr.write(`${command}: ${message}\n`);
}

/**
 * Runs a command to completion from an argument array, never through a
 * shell; stderr goes to the hook's own unless ignored or piped.
 *
 * - Its stdin is a file or `/dev/null`, whose end the command always sees,
 *   where a pipe's end waits on Node closing it, which once hung a hook. It's
 *   a pipe only when the temp folder can't be written.
 *
 * - Output has no size cap, since the 1 MiB default truncates a large
 *   file's contents.
 *
 * @returns its exit code, its stderr if piped and, unless inherited, its
 *   stdout.
 * @throws when it can't start or a signal stops it, so a crash never reads
 *   as a clean run.
 */
export function runCommand({
  args,
  command,
  cwd,
  env,
  input,
  isStdoutInherited = false,
  stderr = "inherit",
}: {
  /** The command's arguments. */
  args: readonly string[];

  /** The executable, found on `PATH` unless absolute. */
  command: string;

  /** The folder to run it in. */
  cwd: string;

  /** The environment it gets. */
  env: NodeJS.ProcessEnv;

  /** What to write to its stdin; it gets an empty stdin otherwise. */
  input?: Buffer | string;

  /** Whether its stdout goes straight to the hook's own. */
  isStdoutInherited?: boolean;

  /** Whether its stderr is dropped, shown or returned. */
  stderr?: "ignore" | "inherit" | "pipe";
}): Finished {
  const inputFile = input === undefined ? undefined : openInput(input);
  const stdin = input === undefined ? "ignore" : (inputFile ?? "pipe");
  let result;

  try {
    result = spawnSync(command, args, {
      cwd,
      env,

      // Node writes this only to a pipe, and ignores it otherwise.
      input,
      maxBuffer: Infinity,
      stdio: [stdin, isStdoutInherited ? "inherit" : "pipe", stderr],
    });
  } finally {
    if (inputFile !== undefined) {
      closeSync(inputFile);
    }
  }

  if (result.error !== undefined) {
    throw new Error(`couldn't run ${command}: ${result.error.message}`);
  }

  if (result.status === null) {
    throw new Error(`${command} was stopped by ${String(result.signal)}`);
  }

  return {
    status: result.status,
    stderr: stderr === "pipe" ? result.stderr : Buffer.alloc(0),
    stdout: isStdoutInherited ? Buffer.alloc(0) : result.stdout,
  };
}

/**
 * Splits git's `-z` output into its NUL-separated fields.
 *
 * @param output - the bytes git wrote.
 * @returns each field, without the empty one after the last NUL.
 */
export function splitNul(output: Buffer): string[] {
  const fields = output.toString("utf8").split("\0");

  return fields.slice(0, -1);
}

/**
 * Pairs each key with the matching line of a command's output, such as the
 * one hash `git hash-object` prints per path.
 *
 * @returns each key with its line, or an empty string past the last line.
 */
export function zipLines({
  keys,
  output,
}: {
  /** The keys, in the order the command printed their lines. */
  keys: readonly string[];

  /** What the command wrote, one line per key. */
  output: Buffer;
}): [string, string][] {
  const lines = output.toString("utf8").trim().split("\n");

  return keys.map((key, index) => [key, lines[index] ?? ""]);
}

/**
 * Writes a command's input to a temp file and opens it, removing the file
 * before the command starts, so stopping the hook while it runs leaves no
 * copy behind.
 *
 * @param input - what the command reads on its stdin.
 * @returns the file's descriptor, or nothing when the temp folder can't be
 *   written, such as on a full disk, where putting the index back must still
 *   work.
 */
function openInput(input: Buffer | string): number | undefined {
  let descriptor: number | undefined;

  try {
    const folder = mkdtempSync(path.join(tmpdir(), "jj-kit-stdin-"));
    const file = path.join(folder, "input");

    try {
      writeFileSync(file, input);

      descriptor = openSync(file, "r");
    } finally {
      rmSync(folder, { force: true, recursive: true });
    }
  } catch {
    // A file that opened but can't be removed is still used, and so closed.
  }

  return descriptor;
}
