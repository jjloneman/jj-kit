import { parseArgs } from "node:util";

import { describeError } from "./errors.ts";
import { findRoot, git, log, PRE_PUSH_COMMAND, runCommand } from "./process.ts";

/** What `runPrePush` needs from the hook. */
export type PrePushOptions = {
  /** The arguments after the command's name, such as `["--test"]`. */
  argv: readonly string[];

  /** The folder git ran the hook in, anywhere inside the repo. */
  cwd: string;

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /**
   * Reads what git wrote to the hook's stdin: one
   * `<local ref> <local sha> <remote ref> <remote sha>` line per pushed ref.
   *
   * - Called only when the arguments hold git's `<remote> <url>`, since a
   *   wrapper run by hand may leave stdin open and never closed.
   */
  readRefs: () => Promise<string>;
};

/** How to call the command, printed when its arguments don't parse. */
const USAGE = "usage: jj-kit-pre-push [--test] [<remote> <url>]";

/** A full SHA-1 or SHA-256 object name. */
const FULL_SHA = /^[\da-f]{40}(?:[\da-f]{24})?$/u;

/** A local SHA of all zeros, which marks a ref being deleted. */
const ZERO_SHA = /^0+$/u;

/**
 * Typechecks the project before a push, and runs its tests too with
 * `--test`.
 *
 * - It checks the working tree, not the pushed commits, so it warns when
 *   tracked files have uncommitted changes.
 *
 * @returns the exit code: `0` to push, `1` when a check failed and `2` for
 *   bad arguments.
 */
export async function runPrePush({
  argv,
  cwd,
  env,
  readRefs,
}: PrePushOptions): Promise<number> {
  let positionals: string[];
  let shouldTest: boolean;

  try {
    ({
      positionals,
      values: { test: shouldTest },
    } = parseArgs({
      // git passes the remote's name and URL, which the checks don't need.
      allowPositionals: true,
      args: [...argv],
      options: { test: { default: false, type: "boolean" } },
    }));
  } catch (error) {
    log({ command: PRE_PUSH_COMMAND, message: describeError(error) });
    log({ command: PRE_PUSH_COMMAND, message: USAGE });

    return 2;
  }

  const refs = positionals.length >= 2 ? await readRefs() : "";

  if (isDeleteOnly(refs)) {
    log({
      command: PRE_PUSH_COMMAND,
      message: "skipped, since the push only deletes",
    });

    return 0;
  }

  try {
    return prePush({ cwd, env, refs, shouldTest });
  } catch (error) {
    log({ command: PRE_PUSH_COMMAND, message: describeError(error) });

    return 1;
  }
}

/**
 * Tells whether every ref in the push is being deleted, which leaves
 * nothing to check.
 *
 * @param refs - the lines git wrote to the hook's stdin.
 * @returns whether there's at least one ref and each is a deletion.
 */
function isDeleteOnly(refs: string): boolean {
  const shas = localShas(refs);

  return shas.length > 0 && shas.every((sha) => ZERO_SHA.test(sha));
}

/**
 * Tells whether the push includes a commit other than HEAD, whose tree the
 * checks don't cover.
 *
 * - Each SHA is peeled to its commit, since an annotated tag's own SHA
 *   never equals HEAD's.
 *
 * - With no HEAD, as on an unborn branch, it answers no, and a SHA git
 *   can't peel counts as HEAD, since the warning is only advice.
 *
 * @returns whether any pushed commit isn't HEAD.
 */
function isOtherThanHead({
  env,
  refs,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The lines git wrote to the hook's stdin. */
  refs: string;

  /** The repo root. */
  root: string;
}): boolean {
  const pushed = localShas(refs).filter(
    (sha) => FULL_SHA.test(sha) && !ZERO_SHA.test(sha)
  );

  if (pushed.length === 0) {
    return false;
  }

  // Read on stdin, so a push of thousands of refs can't overflow the
  // command line; git prints `<name> missing` for one it can't peel.
  const peeled = git({
    args: ["cat-file", "--batch-check=%(objectname)"],
    cwd: root,
    env,
    input: ["HEAD", ...pushed.map((sha) => `${sha}^{commit}`)].join("\n"),
    isStderrIgnored: true,
  })
    .toString("utf8")
    .trim()
    .split("\n");

  const [head = "", ...commits] = peeled;

  return (
    FULL_SHA.test(head) &&
    commits.some((commit) => FULL_SHA.test(commit) && commit !== head)
  );
}

/**
 * Reads the local SHA of each pushed ref, the third field from the end of
 * each line, since the first is the push's own source expression, such as
 * `HEAD@{1 day ago}`, which can hold spaces.
 *
 * @param refs - the lines git wrote to the hook's stdin.
 * @returns each line's local SHA, empty for a line with none.
 */
function localShas(refs: string): string[] {
  return refs
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.split(" ").at(-3) ?? "");
}

/**
 * Runs the project's checks through pnpm.
 *
 * @returns the exit code.
 */
function prePush({
  cwd,
  env,
  refs,
  shouldTest,
}: {
  /** A folder inside the repo. */
  cwd: string;

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The lines git wrote to the hook's stdin. */
  refs: string;

  /** Whether `pnpm test` runs after the typecheck. */
  shouldTest: boolean;
}): number {
  const root = findRoot({ cwd, env });

  const changes = git({
    args: ["status", "--porcelain", "-z", "--untracked-files=no"],
    cwd: root,
    env,
  });

  if (changes.length > 0) {
    log({
      command: PRE_PUSH_COMMAND,
      message:
        "tracked files have uncommitted changes, which these checks include but the push doesn't",
    });
  }

  if (isOtherThanHead({ env, refs, root })) {
    log({
      command: PRE_PUSH_COMMAND,
      message:
        "the push includes a commit other than HEAD, which these checks don't cover",
    });
  }

  /*
   * git's own list of the variables that tie a process to this repo, such
   * as `GIT_DIR` and the config from `git -c`.
   *
   * - Left in, they'd point a test suite's git calls in its scratch repos at
   *   the repo being pushed.
   */
  const repoVariables = new Set(
    git({ args: ["rev-parse", "--local-env-vars"], cwd: root, env })
      .toString("utf8")
      .split("\n")
  );

  const childEnv = Object.fromEntries(
    Object.entries(env).filter(([name]) => !repoVariables.has(name))
  );

  const scripts = shouldTest ? ["typecheck", "test"] : ["typecheck"];

  return scripts.every(
    (script) =>
      runCommand({
        args: [script],
        command: "pnpm",
        cwd: root,
        env: childEnv,
        isStdoutInherited: true,
      }).status === 0
  )
    ? 0
    : 1;
}
