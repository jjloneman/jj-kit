import { lstatSync } from "node:fs";
import path from "node:path";

import { chunkPaths, git, splitNul, zipLines } from "./process.ts";

/** An index bit that `git update-index` sets, and clears on a rewrite. */
export type IndexFlag = "--assume-unchanged" | "--skip-worktree";

/** Files by how each is checked. */
export type SortedFiles = {
  /** Files whose working copy matches the index, checked on disk. */
  full: StagedFile[];

  /**
   * Files with no regular file on disk, such as one deleted since or one
   * outside a sparse checkout, checked from the index by Prettier alone.
   */
  offDisk: StagedFile[];

  /** Files with unstaged changes too, checked from the index alone. */
  partial: StagedFile[];
};

/** One regular file the commit adds or changes. */
export type StagedFile = {
  /** Its assume-unchanged and skip-worktree bits, which a rewrite clears. */
  flags: IndexFlag[];

  /**
   * Whether its disk copy hashes to the staged blob, which a file with a bit
   * may do though git doesn't compare it; `false` for any other file.
   */
  isDiskInSync: boolean;

  /** Its mode in the index, `100644` or `100755`. */
  mode: string;

  /** Its path from the repo root, exactly as git stores it. */
  path: string;

  /** Its staged blob's full SHA. */
  sha: string;
};

/** How each staged file is checked. */
export type StagedFiles = {
  /**
   * Files whose names aren't valid UTF-8, which Node can't pass back to git
   * or the tools, named here with U+FFFD in place of each bad byte.
   */
  unreadable: StagedFile[];
} & SortedFiles;

/**
 * One `git diff --raw -z` entry: the new mode, the new blob's SHA, an
 * added, copied, modified or type-changed status, then the path.
 */
const RAW_ENTRY =
  /:\d{6} (?<mode>\d{6}) [\da-f]+ (?<sha>[\da-f]+) [ACMT]\0(?<path>[^\0]+)\0/gu;

/**
 * A decoder that throws on bytes that aren't valid UTF-8, and keeps a
 * leading byte order mark, which is part of a file's name.
 */
const UTF8: TextDecoder = new TextDecoder("utf-8", {
  fatal: true,
  ignoreBOM: true,
});

/**
 * The modes of a regular file, as git writes them in octal; symlinks and
 * submodules are left alone.
 *
 * - A mode is a 4-bit object type, 3 unused bits and 9 Unix permission bits:
 *   `100` is a regular file, then `644` (`rw-r--r--`) or `755`
 *   (`rwxr-xr-x`), the only two permissions git keeps for one.
 *
 * - A symlink is `120000` and a submodule `160000`, with no permission bits.
 */
const REGULAR_MODES: ReadonlySet<string> = new Set(["100644", "100755"]);

/**
 * Tells whether a path is a regular file on disk, not a link, a folder or
 * nothing at all.
 *
 * @param filePath - the absolute path.
 * @returns whether it's a regular file.
 */
export function isRegularFile(filePath: string): boolean {
  try {
    return lstatSync(filePath).isFile();
  } catch {
    return false;
  }
}

/**
 * Lists which of `paths` differ between the index and the disk, as far as
 * `git diff` sees: it skips a file with an assume-unchanged or
 * skip-worktree bit, which `listIndexFlags` finds instead.
 *
 * @returns the paths with unstaged changes.
 */
export function listChanged({
  env,
  paths,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The paths to check, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): Set<string> {
  const changed = new Set<string>();

  for (const chunk of chunkPaths({ paths })) {
    const output = git({
      args: ["diff", "--name-only", "-z", "--", ...chunk],
      cwd: root,
      env,
    });

    for (const filePath of splitNul(output)) {
      changed.add(filePath);
    }
  }

  return changed;
}

/**
 * Lists which of `paths` carry an assume-unchanged or skip-worktree bit,
 * which `git diff` hides changes behind and an index rewrite clears.
 *
 * - A file with either bit is checked from its staged copy, since its disk
 *   copy may differ unseen.
 *
 * @returns each flagged path's bits.
 */
export function listIndexFlags({
  env,
  paths,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The paths to check, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): Map<string, IndexFlag[]> {
  const flags = new Map<string, IndexFlag[]>();

  for (const chunk of chunkPaths({ paths })) {
    const tagged = git({
      args: ["ls-files", "-v", "-z", "--", ...chunk],
      cwd: root,
      env,
    });

    // `H` marks a plain tracked file and `S` skip-worktree; a lowercase tag
    // adds assume-unchanged.
    for (const entry of splitNul(tagged)) {
      const tag = entry.slice(0, 1);
      const entryFlags: IndexFlag[] = [];

      if (tag !== tag.toUpperCase()) {
        entryFlags.push("--assume-unchanged");
      }

      if (tag.toUpperCase() === "S") {
        entryFlags.push("--skip-worktree");
      }

      if (entryFlags.length > 0) {
        flags.set(entry.slice(2), entryFlags);
      }
    }
  }

  return flags;
}

/**
 * Lists the regular files the commit adds or changes, and sorts each by how
 * it can be checked.
 *
 * - `--no-renames` reports a rename's new path as added, and `-z` never
 *   quotes a path.
 *
 * - `T` covers a symlink replaced by a regular file, which the mode filter
 *   then keeps.
 *
 * - Intent-to-add files (`git add -N`) aren't listed, since nothing of
 *   theirs is staged.
 *
 * @returns the staged files, in git's order within each group.
 */
export function listStagedFiles({
  env,
  root,
}: {
  /** The hook's environment, which carries `GIT_INDEX_FILE`. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): StagedFiles {
  // Read byte for byte, so a path that isn't valid UTF-8 can be told apart
  // from one that holds U+FFFD.
  const raw = git({
    args: [
      "diff",
      "--cached",
      "--raw",
      "-z",
      "--no-renames",
      "--no-abbrev",
      "--diff-filter=ACMT",
    ],
    cwd: root,
    env,
  }).toString("latin1");

  // TypeScript can't see that a match always fills every named group.
  const matched = Array.from(
    raw.matchAll(RAW_ENTRY),
    ({ groups }) =>
      ({ ...groups }) as Omit<StagedFile, "flags" | "isDiskInSync">
  ).filter(({ mode }) => REGULAR_MODES.has(mode));

  const unreadable: StagedFile[] = [];

  const entries = matched.flatMap((entry) => {
    const filePath = decodePath(entry.path);

    if (filePath === undefined) {
      unreadable.push({
        ...entry,
        flags: [],
        isDiskInSync: false,
        path: Buffer.from(entry.path, "latin1").toString("utf8"),
      });

      return [];
    }

    return [{ ...entry, path: filePath }];
  });

  return { ...sortByDisk({ entries, env, root }), unreadable };
}

/**
 * Lists tracked files as if they were staged, such as an `index.md` the hook
 * adds to the commit, and sorts each by how it can be checked.
 *
 * @returns the files, in git's order within each group.
 */
export function listTrackedFiles({
  env,
  paths,
  root,
}: {
  /** The hook's environment, which carries `GIT_INDEX_FILE`. */
  env: NodeJS.ProcessEnv;

  /** The files to list, each a regular file in the index. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): SortedFiles {
  const entries = chunkPaths({ paths }).flatMap((chunk) =>
    splitNul(
      git({
        args: ["ls-files", "--stage", "-z", "--", ...chunk],
        cwd: root,
        env,
      })
    ).map((entry) => {
      // Each is the mode, SHA and stage, a tab, then the path.
      const [mode, sha] = entry.split(" ") as [string, string];

      return { mode, path: entry.slice(entry.indexOf("\t") + 1), sha };
    })
  );

  return sortByDisk({ entries, env, root });
}

/**
 * Decodes a path git printed, read as latin1 so each byte is one character.
 *
 * @param latin1 - the path's bytes, one character each.
 * @returns the path as UTF-8, or `undefined` when its bytes aren't valid
 *   UTF-8.
 */
function decodePath(latin1: string): string | undefined {
  try {
    return UTF8.decode(Buffer.from(latin1, "latin1"));
  } catch {
    return undefined;
  }
}

/**
 * Lists which files' disk copies hash to their staged blobs, through the
 * same `.gitattributes` filters `git add` applies.
 *
 * @returns the paths in sync.
 */
function listInSync({
  env,
  files,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The files to compare, each on disk. */
  files: readonly Omit<StagedFile, "flags" | "isDiskInSync">[];

  /** The repo root. */
  root: string;
}): Set<string> {
  const inSync = new Set<string>();
  const shas = new Map(files.map(({ path: filePath, sha }) => [filePath, sha]));

  for (const chunk of chunkPaths({ paths: [...shas.keys()] })) {
    const hashes = git({
      args: ["hash-object", "--", ...chunk],
      cwd: root,
      env,
    });

    for (const [filePath, hash] of zipLines({ keys: chunk, output: hashes })) {
      if (hash === shas.get(filePath)) {
        inSync.add(filePath);
      }
    }
  }

  return inSync;
}

/**
 * Sorts index entries by how each can be checked.
 *
 * @returns the files, in the entries' order within each group.
 */
function sortByDisk({
  entries,
  env,
  root,
}: {
  /** The entries, each a regular file. */
  entries: readonly Omit<StagedFile, "flags" | "isDiskInSync">[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): SortedFiles {
  const paths = entries.map(({ path: filePath }) => filePath);
  const changed = listChanged({ env, paths, root });
  const flags = listIndexFlags({ env, paths, root });

  const onDisk = new Set(
    paths.filter((filePath) => isRegularFile(path.join(root, filePath)))
  );

  const inSync = listInSync({
    env,
    files: entries.filter(
      ({ path: filePath }) => flags.has(filePath) && onDisk.has(filePath)
    ),
    root,
  });

  const files: SortedFiles = { full: [], offDisk: [], partial: [] };

  for (const entry of entries) {
    const file: StagedFile = {
      ...entry,
      flags: flags.get(entry.path) ?? [],
      isDiskInSync: inSync.has(entry.path),
    };

    /*
     * A file with a bit always goes through the index, since `git add` skips
     * it; one whose disk copy is in sync then gets the fix on disk too.
     *
     * - Under `core.ignoreStat`, git gives every added file the
     *   assume-unchanged bit, so this is the usual case there.
     */
    if (!onDisk.has(file.path)) {
      files.offDisk.push(file);
    } else if (file.flags.length > 0 || changed.has(file.path)) {
      files.partial.push(file);
    } else {
      files.full.push(file);
    }
  }

  return files;
}
