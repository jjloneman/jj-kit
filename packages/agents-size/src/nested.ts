import { execFileSync } from "node:child_process";
import path from "node:path";

import { measure, MISSING, NOT_A_FILE } from "./measure.ts";

/** What a failure tells the reader to do about a file that's too large. */
export const ADVICE: string =
  "keep each rule to one line, and move procedures and reasoning to other" +
  " docs.";

/** The name of each file in a chain, the one Codex reads in each folder. */
export const AGENTS_FILE = "AGENTS.md";

/**
 * 32 KiB, Codex's default `project_doc_max_bytes`, which it spends on the
 * AGENTS.md files from the repo's top down to the folder it runs in.
 */
export const DEFAULT_COMBINED_BUDGET_BYTES = 32_768;

/** Lists every AGENTS.md in or below git's working folder, top included. */
const LIST_ARGS = [
  "ls-files",
  "-z",
  "--cached",
  "--others",
  "--exclude-standard",
  "--",
  ":(glob)**/AGENTS.md",
];

/**
 * Git's variables that change how it reads a pathspec, always dropped, since
 * `GIT_LITERAL_PATHSPECS` turns off the `:(glob)` the listing needs.
 */
const PATHSPEC_VARIABLES: ReadonlySet<string> = new Set([
  "GIT_GLOB_PATHSPECS",
  "GIT_ICASE_PATHSPECS",
  "GIT_LITERAL_PATHSPECS",
  "GIT_NOGLOB_PATHSPECS",
]);

/**
 * Git's variables that point it at a repo, dropped unless `GIT_WORK_TREE` is
 * set too.
 *
 * - With `GIT_DIR` alone, as a hook may set it, git takes the folder it runs
 *   in as the repo's top, so a `<file>` below the top would pass as if at it.
 * - With `GIT_WORK_TREE` set, git knows the real top, and a repo reached only
 *   through them, such as a bare one for dotfiles, still lists; their paths
 *   are made absolute first, as `PATH_VARIABLES` says.
 * - They're the repo-locating names `git rev-parse --local-env-vars` prints,
 *   leaving out the config ones, which a runner may use for
 *   `safe.directory`, and those for grafts, replace refs and shallow files,
 *   which don't move the top.
 */
const REPO_VARIABLES: ReadonlySet<string> = new Set([
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_DIR",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
]);

/**
 * The kept variables that hold one path, which a caller wrote relative to its
 * own working folder, while git runs in the top file's folder and would read
 * them from there, so `GIT_WORK_TREE=.` would make that folder the top.
 */
const PATH_VARIABLES: ReadonlySet<string> = new Set([
  "GIT_COMMON_DIR",
  "GIT_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_WORK_TREE",
]);

/** A folder's key in a chain's sizes: its path from the top, with `/`. */
const TOP = ".";

/** What Node puts in place of bytes that aren't valid UTF-8. */
const REPLACEMENT_CHARACTER = "�";

/** A problem to report against one file. */
export type NestedFailure = {
  /** The file's path as the reader gave it, or below that path's folder. */
  label: string;

  /** What went wrong, starting with the file's path. */
  message: string;
};

/** What `checkNested` needs. */
export type NestedOptions = {
  /** The size, in bytes, each chain must stay under. */
  combinedBudget: number;

  /** The command's working folder, which git's path variables resolve from. */
  cwd: string;

  /** The command's environment, which git runs with, less a few of git's. */
  env: NodeJS.ProcessEnv;

  /** The top AGENTS.md's absolute path. */
  file: string;

  /** Whether the top file failed its own budget, so it isn't failed twice. */
  hasTopFailed: boolean;

  /** The top file's path as given, which names it and each nested file. */
  label: string;

  /** The top file's size in bytes. */
  topSize: number;
};

/** What the combined check found. */
export type NestedResult = {
  /** Each chain at or over the budget, and each file that can't be read. */
  failures: NestedFailure[];

  /** The line to print when nothing failed, naming the largest chain. */
  summary: string | undefined;
};

/** A git command that failed. */
type GitFailed = {
  /** Why, such as git's own message. */
  reason: string;
};

/** A git command that ran. */
type GitRan = {
  /** What it printed to stdout. */
  output: string;
};

/** What a git command printed, or why it failed. */
type GitResult = GitFailed | GitRan;

/**
 * Checks every chain of AGENTS.md files from the top file down to each folder
 * holding one, the files Codex reads when it starts in that folder.
 *
 * - It finds them with `git ls-files`, so ignored folders, nested repos and
 *   submodules are skipped, and untracked files count before their commit.
 * - A listed file that's gone or isn't a file is skipped, as Codex skips it.
 * - A chain fails only when the chain above it passes, so one large file
 *   fails once, not once for each folder below it.
 *
 * @returns the failures, and the summary line when there are none.
 */
export function checkNested({
  combinedBudget,
  cwd,
  env,
  file,
  hasTopFailed,
  label,
  topSize,
}: NestedOptions): NestedResult {
  const folder = path.dirname(file);
  const gitEnv = gitEnvironment({ cwd, env });

  const prefix = runGit({
    args: ["rev-parse", "--show-prefix"],
    cwd: folder,
    env: gitEnv,
  });

  if ("reason" in prefix) {
    return listFailure({ label, reason: prefix.reason });
  }

  if (prefix.output.trim() !== "") {
    return {
      failures: [
        {
          label,
          message:
            `${label} isn't at its repo's top (it's in` +
            ` ${prefix.output.trim()}), so --nested can't count the AGENTS.md` +
            " files above it.",
        },
      ],
      summary: undefined,
    };
  }

  const listing = runGit({ args: LIST_ARGS, cwd: folder, env: gitEnv });

  if ("reason" in listing) {
    return listFailure({ label, reason: listing.reason });
  }

  const failures: NestedFailure[] = [];
  const sizes = new Map([[TOP, topSize]]);

  const nested = [...new Set(listing.output.split("\0"))]
    .filter((relative) => relative !== "" && relative !== AGENTS_FILE)
    .sort();

  for (const relative of nested) {
    const nestedLabel = path.join(path.dirname(label), relative);

    // A name that isn't UTF-8 decodes to a path that doesn't exist, which
    // would otherwise be skipped as a deleted file.
    if (relative.includes(REPLACEMENT_CHARACTER)) {
      failures.push({
        label: nestedLabel,
        message: `${nestedLabel} can't be read: its path isn't valid UTF-8.`,
      });

      continue;
    }

    const measured = measure(path.join(folder, relative));

    if (measured === MISSING || measured === NOT_A_FILE) {
      continue;
    }

    if (typeof measured === "string") {
      failures.push({
        label: nestedLabel,
        message: `${nestedLabel} ${measured}.`,
      });

      continue;
    }

    sizes.set(path.posix.dirname(relative), measured);
  }

  let largest = { folder: TOP, total: topSize };

  for (const chainFolder of sizes.keys()) {
    const total = chainTotal({ folder: chainFolder, sizes });

    if (total > largest.total) {
      largest = { folder: chainFolder, total };
    }

    if (total < combinedBudget) {
      continue;
    }

    if (chainFolder === TOP) {
      if (!hasTopFailed) {
        failures.push({
          label,
          message:
            `${label} is ${total} bytes, at or over its ${combinedBudget}-byte` +
            ` combined budget, where Codex stops reading: ${ADVICE}`,
        });
      }

      continue;
    }

    const parentTotal = chainTotal({
      folder: parentFolder({ folder: chainFolder, sizes }),
      sizes,
    });

    if (parentTotal >= combinedBudget) {
      continue;
    }

    const nestedLabel = path.join(
      path.dirname(label),
      chainFolder,
      AGENTS_FILE
    );

    failures.push({
      label: nestedLabel,
      message:
        `${nestedLabel} and the AGENTS.md files above it are ${total} bytes` +
        ` combined, at or over their ${combinedBudget}-byte combined budget,` +
        ` where Codex stops reading: ${ADVICE}`,
    });
  }

  if (failures.length > 0 || largest.total >= combinedBudget) {
    return { failures, summary: undefined };
  }

  const largestLabel =
    largest.folder === TOP
      ? label
      : path.join(path.dirname(label), largest.folder, AGENTS_FILE);

  return {
    failures,
    summary:
      `The largest chain of AGENTS.md files, down to ${largestLabel}, is` +
      ` ${largest.total} bytes, ${combinedBudget - largest.total} under its` +
      " combined budget.",
  };
}

/**
 * Adds up a chain: the file in a folder and those in every folder above it.
 *
 * @returns the chain's size in bytes.
 */
function chainTotal({
  folder,
  sizes,
}: {
  /** The chain's lowest folder, as a key of `sizes`. */
  folder: string;

  /** Each folder's file size, keyed by its path from the top. */
  sizes: ReadonlyMap<string, number>;
}): number {
  let total = 0;

  for (let current = folder; ; current = path.posix.dirname(current)) {
    total += sizes.get(current) ?? 0;

    if (current === TOP) {
      return total;
    }
  }
}

/**
 * Builds the environment git runs with from the command's own.
 *
 * @returns it without the pathspec variables, and without the repo ones
 *   unless `GIT_WORK_TREE` is set, whose paths then resolve from `cwd`.
 */
function gitEnvironment({
  cwd,
  env,
}: {
  /** The command's working folder. */
  cwd: string;

  /** The command's environment. */
  env: NodeJS.ProcessEnv;
}): NodeJS.ProcessEnv {
  const hasWorkTree = env.GIT_WORK_TREE !== undefined;
  const kept: NodeJS.ProcessEnv = {};

  for (const [name, value] of Object.entries(env)) {
    if (
      PATHSPEC_VARIABLES.has(name) ||
      (!hasWorkTree && REPO_VARIABLES.has(name))
    ) {
      continue;
    }

    kept[name] =
      PATH_VARIABLES.has(name) && value !== undefined && value !== ""
        ? path.resolve(cwd, value)
        : value;
  }

  return kept;
}

/**
 * Explains a git command's failure.
 *
 * @param error - what `execFileSync` threw.
 * @returns git's own message, or why git didn't run.
 */
function gitReason(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }

  if ("code" in error && error.code === "ENOENT") {
    return "git isn't on PATH";
  }

  if (
    "stderr" in error &&
    typeof error.stderr === "string" &&
    error.stderr.trim() !== ""
  ) {
    return error.stderr.trim();
  }

  return error.message;
}

/**
 * Explains why the AGENTS.md files below the top couldn't be listed.
 *
 * @returns a failure against the top file, and no summary.
 */
function listFailure({
  label,
  reason,
}: {
  /** The top file's path as given. */
  label: string;

  /** Why, such as git's own message. */
  reason: string;
}): NestedResult {
  return {
    failures: [
      {
        label,
        message: `--nested can't list the AGENTS.md files below ${label}: ${reason}`,
      },
    ],
    summary: undefined,
  };
}

/**
 * Finds the nearest folder above a chain's lowest one that holds a file.
 *
 * @returns that folder's key, the top when nothing between holds one.
 */
function parentFolder({
  folder,
  sizes,
}: {
  /** The chain's lowest folder, below the top. */
  folder: string;

  /** Each folder's file size, keyed by its path from the top. */
  sizes: ReadonlyMap<string, number>;
}): string {
  let current = path.posix.dirname(folder);

  while (!sizes.has(current)) {
    current = path.posix.dirname(current);
  }

  return current;
}

/**
 * Runs git, keeping its stderr for the report rather than the terminal.
 *
 * @returns what it printed, or why it failed.
 */
function runGit({
  args,
  cwd,
  env,
}: {
  /** The arguments after `git`. */
  args: readonly string[];

  /** The folder it runs in. */
  cwd: string;

  /** Its environment, as `gitEnvironment` builds it. */
  env: NodeJS.ProcessEnv;
}): GitResult {
  try {
    return {
      output: execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        env,
        maxBuffer: Number.POSITIVE_INFINITY,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    };
  } catch (error) {
    return { reason: gitReason(error) };
  }
}
