import { readFileSync } from "node:fs";
import path from "node:path";

import { checkBody, checkSubject, isGitSubject } from "./commit-message.ts";
import { readCommitSettings } from "./commit-settings.ts";
import { describeError } from "./errors.ts";
import {
  COMMIT_MSG_COMMAND,
  findRoot,
  git,
  log,
  runCommand,
} from "./process.ts";

/** What `runCommitMsg` needs from the hook. */
export type CommitMsgOptions = {
  /** The arguments after the command's name: git's message file. */
  argv: readonly string[];

  /** The folder git ran the hook in, which the file's path starts from. */
  cwd: string;

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;
};

/** How to call the command, printed when its arguments are wrong. */
const USAGE = "usage: jj-kit-commit-msg <message file>";

/**
 * The refs git keeps while it finishes a commit whose message it wrote or
 * copied from an older commit.
 */
const UNFINISHED_REFS: readonly string[] = [
  "CHERRY_PICK_HEAD",
  "MERGE_HEAD",
  "REVERT_HEAD",
];

/** The line above the diff `git commit -v` adds, whatever starts it. */
const SCISSORS = /^.* -{24} >8 -{24}$/mu;

/**
 * Checks the message git is about to commit.
 *
 * @returns the exit code: `0` to commit, `1` when the message needs a change
 *   or can't be checked and `2` for bad arguments.
 */
export function runCommitMsg({ argv, cwd, env }: CommitMsgOptions): number {
  const [file, ...others] = argv;

  if (file === undefined || file === "" || others.length > 0) {
    log({ command: COMMIT_MSG_COMMAND, message: USAGE });

    return 2;
  }

  try {
    return commitMsg({ cwd, env, file: path.resolve(cwd, file) });
  } catch (error: unknown) {
    log({ command: COMMIT_MSG_COMMAND, message: describeError(error) });

    return 1;
  }
}

/**
 * Checks one message file and prints each problem.
 *
 * @returns the exit code.
 */
function commitMsg({
  cwd,
  env,
  file,
}: {
  /** A folder inside the repo. */
  cwd: string;

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The message file's absolute path. */
  file: string;
}): number {
  const root = findRoot({ cwd, env });
  const message = readMessage({ env, file, root });

  /*
   * These skip the check, so they come before the settings, which may be
   * broken.
   *
   * - git itself stops a commit with an empty message, in its own words.
   */
  if (message === "" || isGitSubject(message) || isUnfinished({ env, root })) {
    return 0;
  }

  const [subject = ""] = message.split("\n");

  const problems = [
    ...checkSubject({ settings: readCommitSettings(root), subject }),
    ...checkBody(message),
  ];

  if (problems.length === 0) {
    return 0;
  }

  const lines = [
    `"${subject}" can't be committed:`,
    ...problems.map((problem) => `- ${problem}`),
    "your message is saved; to edit it, run the same git command with " +
      `-v -e -F "${file}" in place of any -m`,
  ];

  for (const line of lines) {
    log({ command: COMMIT_MSG_COMMAND, message: line });
  }

  return 1;
}

/**
 * Tells whether git is finishing a merge, a cherry-pick or a revert, whose
 * message isn't the user's to write.
 *
 * @returns whether it is.
 */
function isUnfinished({
  env,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): boolean {
  return UNFINISHED_REFS.some(
    (ref) =>
      runCommand({
        args: ["rev-parse", "--quiet", "--verify", ref],
        command: "git",
        cwd: root,
        env,
      }).status === 0
  );
}

/**
 * Reads the message without what git drops from it: the diff under the
 * scissors line, then comment lines, by the repo's own `core.commentChar`.
 *
 * - The diff goes first, since `git stripspace` keeps it.
 *
 * @returns the message, or an empty string when nothing is left.
 */
function readMessage({
  env,
  file,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The message file's absolute path. */
  file: string;

  /** The repo root. */
  root: string;
}): string {
  const [text = ""] = readFileSync(file, "utf8").split(SCISSORS);

  return git({
    args: ["stripspace", "--strip-comments"],
    cwd: root,
    env,
    input: text,
  })
    .toString("utf8")
    .trimEnd();
}
