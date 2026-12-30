import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { git, splitNul } from "./process.ts";

/** A temp copy of the commit's files, for a tool that only reads a disk. */
export type StagedTree = {
  /** The environment that makes git in the tree read the copied index. */
  env: NodeJS.ProcessEnv;

  /** Removes the tree and the index copy. */
  remove: () => void;

  /** The tree's absolute path, which git there reports as the repo root. */
  root: string;
};

/**
 * The git settings the tree runs with.
 *
 * - `core.fsmonitor` is off, since a running monitor watches the real repo
 *   and so hides what changed in the tree, and a new one would watch the tree.
 *
 * - `advice.sparseIndexExpanded` is off, since the checkout always expands a
 *   sparse index, and git would print a hint about it on each commit.
 */
const TREE_CONFIG: readonly (readonly [string, string])[] = [
  ["advice.sparseIndexExpanded", "false"],
  ["core.fsmonitor", "false"],
];

/**
 * Checks the commit's index out into a temp folder, so a tool with no way to
 * take staged text reads exactly what's being committed.
 *
 * - Git there uses the repo's own git folder, so a tool sees the real
 *   history, but a copy of the index, so nothing it does reaches the real one.
 *
 * - The index is the one git gave the hook, which `git commit -- <path>`
 *   makes just for that commit.
 *
 * @returns the tree, which the caller removes.
 */
export function createStagedTree({
  env,
  root,
}: {
  /** The hook's environment, which carries `GIT_INDEX_FILE`. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): StagedTree {
  /**
   * Asks git for one of its paths.
   *
   * @param args - `git rev-parse`'s arguments.
   * @returns the path, absolute.
   */
  function readPath(...args: string[]): string {
    return path.resolve(
      root,
      git({ args: ["rev-parse", ...args], cwd: root, env })
        .toString("utf8")
        .replace(/\n$/u, "")
    );
  }

  const gitDir = readPath("--absolute-git-dir");
  const indexPath = readPath("--git-path", "index");

  // Resolved, since git reports the tree by its real path, and macOS's temp
  // folder is behind a symlink.
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "jj-kit-tree-")));
  const treeRoot = path.join(folder, "tree");
  const indexCopy = path.join(folder, "index");

  /** Removes the tree and its index. */
  function remove(): void {
    rmSync(folder, { force: true, recursive: true });
  }

  const treeEnv: NodeJS.ProcessEnv = {
    ...withGitConfig(env),
    GIT_DIR: gitDir,
    GIT_INDEX_FILE: indexCopy,

    // Leaves Git LFS files as pointers rather than downloading each one.
    GIT_LFS_SKIP_SMUDGE: "1",
    GIT_WORK_TREE: treeRoot,
  };

  try {
    mkdirSync(treeRoot);
    copyFileSync(indexPath, indexCopy);

    // Only git 2.36 and later know the flag that checks out a file outside a
    // sparse checkout, so it's passed only when the index holds one.
    const hasSkipped = splitNul(
      git({ args: ["ls-files", "-t", "-z"], cwd: treeRoot, env: treeEnv })
    ).some((entry) => entry.startsWith("S "));

    git({
      args: [
        "checkout-index",
        "--all",
        "--index",
        ...(hasSkipped ? ["--ignore-skip-worktree-bits"] : []),
      ],
      cwd: treeRoot,
      env: treeEnv,
    });
  } catch (error) {
    remove();

    throw error;
  }

  return { env: treeEnv, remove, root: treeRoot };
}

/**
 * Adds {@link TREE_CONFIG} to an environment, after any settings it already
 * passes the same way.
 *
 * @param env - the hook's environment.
 * @returns the environment with the settings added.
 */
function withGitConfig(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const start = Number(env.GIT_CONFIG_COUNT ?? 0);

  return {
    ...env,
    ...Object.fromEntries(
      TREE_CONFIG.flatMap(([key, value], index) => [
        [`GIT_CONFIG_KEY_${String(start + index)}`, key],
        [`GIT_CONFIG_VALUE_${String(start + index)}`, value],
      ])
    ),
    GIT_CONFIG_COUNT: String(start + TREE_CONFIG.length),
  };
}
