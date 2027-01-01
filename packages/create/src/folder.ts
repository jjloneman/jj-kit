import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import type { Answers } from "./answers.ts";
import type { NewFile } from "./files/repo.ts";

import { type RunCommand, runOrThrow } from "./command.ts";
import { CreateError } from "./errors.ts";

/** What an earlier run left, so the next one picks up where it stopped. */
export type SavedRun = {
  /** What kind of repo it is. */
  answers: Answers;

  /** Each file the run writes, by its path from the root. */
  files: string[];

  /** Whether every file was written, so none is ever written again. */
  isWritten: boolean;

  /** The repo's npm name. */
  packageName: string;
};

/**
 * Where a run is saved: inside `.git/`, which git never commits, so it needs no
 * ignore rule and no clean-up.
 */
const SAVED_RUN = ".git/jj-kit-create.json";

/** What an empty folder may hold: a fresh repo, and what Finder leaves. */
const IGNORED_ENTRIES = [".DS_Store", ".git"];

/** The file `pnpm install` adds to the ones the command wrote. */
export const LOCKFILE = "pnpm-lock.yaml";

/**
 * The file mode of a git hook, in octal as `chmod` takes it: its owner writes
 * it, and everyone runs it.
 */
export const EXECUTABLE = 0o755;

/**
 * The file mode of everything else, in octal too: its owner writes it, and
 * everyone reads it.
 */
const REGULAR = 0o644;

/**
 * Says whether the repo has a first commit.
 *
 * @returns Whether it does.
 */
export function hasCommit({
  dir,
  run,
}: {
  /** The repo. */
  dir: string;

  /** Runs commands. */
  run: RunCommand;
}): boolean {
  return (
    run({
      args: ["rev-parse", "--quiet", "--verify", "HEAD"],
      command: "git",
      cwd: dir,
    }).status === 0
  );
}

/**
 * Says whether the repo's last commit holds the lockfile, which one made by
 * hand before the install doesn't.
 *
 * @returns Whether it does, or `false` with no commit.
 */
export function hasCommittedLockfile({
  dir,
  run,
}: {
  /** The repo. */
  dir: string;

  /** Runs commands. */
  run: RunCommand;
}): boolean {
  return (
    run({
      args: ["cat-file", "-e", `HEAD:${LOCKFILE}`],
      command: "git",
      cwd: dir,
    }).status === 0
  );
}

/**
 * Checks that the folder is free for a new repo, or holds one this command
 * started.
 *
 * @returns What the earlier run saved, or nothing for a new repo.
 * @throws {@link CreateError} When anything else is there.
 */
export function inspectFolder({
  dir,
  run,
}: {
  /** The folder's absolute path. */
  dir: string;

  /** Runs commands. */
  run: RunCommand;
}): SavedRun | undefined {
  if (!existsSync(dir)) {
    return undefined;
  }

  if (!statSync(dir).isDirectory()) {
    throw new CreateError(`${dir} is a file, not a folder`);
  }

  const git = path.join(dir, ".git");

  if (existsSync(git) && !statSync(git).isDirectory()) {
    throw new CreateError(`${dir} is a worktree of another repo`);
  }

  const saved = readSavedRun(dir);

  if (saved !== undefined) {
    return saved;
  }

  if (readdirSync(dir).some((entry) => !IGNORED_ENTRIES.includes(entry))) {
    throw new CreateError(
      `${dir} isn't empty, and this command only starts new repos; ` +
        "jj-kit-doctor says what an existing one is missing"
    );
  }

  if (existsSync(git) && hasCommit({ dir, run })) {
    throw new CreateError(`${dir} is a repo that already has commits`);
  }

  return undefined;
}

/**
 * Writes the repo's files, in a git repo whose branch is `main`.
 *
 * - The run is saved first as unfinished, so one stopped partway writes every
 *   file again, and saved as finished last, so the next never touches them.
 */
export function writeRepo({
  answers,
  dir,
  files,
  packageName,
  run,
}: {
  /** What kind of repo it is. */
  answers: Answers;

  /** Its folder, which needn't exist. */
  dir: string;

  /** Its files. */
  files: NewFile[];

  /** Its npm name. */
  packageName: string;

  /** Runs commands. */
  run: RunCommand;
}): void {
  const saved: SavedRun = {
    answers,
    files: files.map((file) => file.path),
    isWritten: false,
    packageName,
  };

  mkdirSync(dir, { recursive: true });
  runOrThrow({ args: ["init", "--quiet"], command: "git", cwd: dir, run });

  // Not `init -b main`, which leaves a repo that's already there on its branch.
  runOrThrow({
    args: ["symbolic-ref", "HEAD", "refs/heads/main"],
    command: "git",
    cwd: dir,
    run,
  });

  saveRun({ dir, saved });

  for (const { isExecutable = false, path: file, text } of files) {
    const target = path.join(dir, file);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text, { mode: isExecutable ? EXECUTABLE : REGULAR });
  }

  saveRun({ dir, saved: { ...saved, isWritten: true } });
}

/**
 * Reads what an earlier run saved.
 *
 * @param dir - The repo.
 * @returns The saved run, or nothing.
 * @throws {@link CreateError} When the file can't be read as one.
 */
function readSavedRun(dir: string): SavedRun | undefined {
  const file = path.join(dir, SAVED_RUN);

  if (!existsSync(file)) {
    return undefined;
  }

  try {
    return JSON.parse(readFileSync(file, "utf8")) as SavedRun;
  } catch {
    throw new CreateError(
      `${file} can't be read, so there's no telling where the last run ` +
        "stopped; delete the folder and start again"
    );
  }
}

/** Saves a run for the next one to pick up. */
function saveRun({
  dir,
  saved,
}: {
  /** The repo. */
  dir: string;

  /** The run. */
  saved: SavedRun;
}): void {
  writeFileSync(
    path.join(dir, SAVED_RUN),
    `${JSON.stringify(saved, undefined, 2)}\n`
  );
}
