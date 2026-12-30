/*
 * Fixes staged OKF records with okf-tools' `okf check --fix`.
 *
 * - `okf check` takes no file names and reads the disk, so it runs in a temp
 *   copy of the commit's files, and only the staged files' fixes are read
 *   back. Unstaged work and other records are never in its reach.
 *
 * - Two files in the copy need no guard, as runs with okf-tools 0.7.0 showed:
 *   okf left the target of a symlinked record, index or folder as it was, and
 *   gave a `git add -N` record, which the commit lacks, no line in the index.
 *
 * - okf alone decides which files are records, since it reads its config's
 *   `bundles` and `exclude` its own way; the hook only asks whether a bundle
 *   is set.
 */

import { parse, type ParseError } from "jsonc-parser";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  git,
  log,
  PRE_COMMIT_COMMAND,
  runCommand,
  splitNul,
} from "./process.ts";
import { createStagedTree, type StagedTree } from "./staged-tree.ts";
import { isRegularFile } from "./staged.ts";

/** What `okf check --fix` made of the commit's records. */
export type RecordFixes = {
  /**
   * The `index.md` files it changed that aren't staged, each beside or above
   * a staged Markdown file, to add to the commit.
   */
  addedIndexes: string[];

  /**
   * Whether the staged files and the added indexes have no error left that
   * stops the commit.
   */
  isClean: boolean;

  /** Each changed file's new text, by path, added indexes included. */
  texts: ReadonlyMap<string, Buffer>;
};

/** The part of one `okf check --format json` finding the hook reads. */
type OkfFinding = {
  /** The rule's code, such as `H002`. */
  code: string;

  /** The line it's on, or `null` when it's about a file that isn't there. */
  line: null | number;

  /** What's wrong. */
  message: string;

  /** The file's path from the repo root. */
  path: string;

  /** The rule's name, such as `tags-sorted`. */
  rule: string;

  /** How much it matters. */
  severity: "error" | "info" | "warning";
};

/** The part of `okf check --format json` the hook reads. */
type OkfReport = {
  /** What's left after the fixes, in every file of every bundle. */
  findings: OkfFinding[];

  /** The files okf couldn't read. */
  skipped: {
    /** The file's path from the repo root. */
    path: string;

    /** Why it couldn't be read, naming it. */
    reason: string;
  }[];
};

/** okf-tools' own config file, at the repo root, as JSON with comments. */
const CONFIG_FILE = "okf.config.json";

/** The name of a bundle's index, which okf keeps in step with its records. */
export const INDEX_NAME = "index.md";

/** The most characters of a tool's output an error quotes, about a line. */
const MAX_QUOTED = 100;

/**
 * What okf's trust and source rules' codes start with.
 *
 * - They judge a record's sign-off, not its text, and a later commit settles
 *   them, such as a re-stamp or a sign-off, so they never stop this one.
 */
const SIGN_OFF_CODE = "T";

/**
 * Runs `okf check --fix` over the commit's files and reads back its fixes,
 * writing nothing to the repo.
 *
 * @returns the fixes, and whether an error is left that stops the commit.
 * @throws when okf can't run or report, after its own error.
 */
export function fixRecords({
  bundles,
  env,
  okf,
  paths,
  root,
}: {
  /** The folders okf's config names, or none when it can't be read. */
  bundles: readonly string[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** okf's command. */
  okf: string;

  /** The staged Markdown files, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): RecordFixes {
  const tree = createStagedTree({ env, root });

  try {
    makeBundleFolders({ bundles, treeRoot: tree.root });

    const staged = new Set(paths);

    const indexes = listIndexesAbove({ paths, treeRoot: tree.root }).filter(
      (indexPath) => !staged.has(indexPath)
    );

    /**
     * Reads every record and index in the tree.
     *
     * @returns each one's bytes, by its path.
     */
    function readAll(): Map<string, Buffer> {
      return new Map(
        [...paths, ...indexes].map((filePath) => [
          filePath,
          readFileSync(path.join(tree.root, filePath)),
        ])
      );
    }

    const before = readAll();
    const report = runOkf({ okf, tree });

    // Compared by their bytes, not with `git diff`, which trusts file times
    // and a file monitor.
    const texts = new Map(
      [...readAll()].filter(
        ([filePath, text]) => before.get(filePath)?.equals(text) !== true
      )
    );

    const addedIndexes = indexes.filter((indexPath) => texts.has(indexPath));

    return {
      addedIndexes,
      isClean: reportFindings({
        committed: new Set([...addedIndexes, ...paths]),
        report,
        texts,
      }),
      texts,
    };
  } finally {
    tree.remove();
  }
}

/**
 * Tells whether a Markdown file beside or below an index, other than the
 * index, has unstaged or untracked changes, which the index on disk may
 * already describe.
 *
 * @returns whether one has.
 */
export function hasUnstagedNeighbor({
  env,
  indexPath,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The index's path, from the repo root. */
  indexPath: string;

  /** The repo root. */
  root: string;
}): boolean {
  const output = git({
    args: [
      "ls-files",
      "-z",
      "--modified",
      "--others",
      "--exclude-standard",
      "--",
      path.posix.dirname(indexPath),
    ],
    cwd: root,
    env,
  });

  return splitNul(output).some(
    (filePath) => filePath.endsWith(".md") && filePath !== indexPath
  );
}

/**
 * Reads the bundles' folders from the commit's okf config, not the disk's, so
 * the records are fixed by the rules they're committed with.
 *
 * - The config is `okf.config.json` when the commit has one, else the `okf`
 *   key of `package.json`, as okf-tools reads it.
 *
 * @returns the folders, none when `okf.config.json` is broken or names none,
 *   which is okf's to report, or `undefined` when the repo keeps no OKF
 *   records.
 */
export function readBundles({
  env,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): string[] | undefined {
  const configText = readCommitted({ env, file: CONFIG_FILE, root });

  if (configText !== undefined) {
    const errors: ParseError[] = [];

    // okf-tools allows a byte order mark, which the parser refuses.
    const config: unknown = parse(configText.replace(/^\uFEFF/u, ""), errors, {
      allowTrailingComma: true,
    });

    // okf refuses a config it can't read or that names no bundle, so it runs
    // even then, or the records would be skipped without a word.
    return errors.length > 0 ? [] : (listBundles(config) ?? []);
  }

  const manifestText = readCommitted({ env, file: "package.json", root });

  if (manifestText === undefined) {
    return undefined;
  }

  let manifest: unknown;

  // A broken `package.json` is Prettier's to report.
  try {
    manifest = JSON.parse(manifestText);
  } catch {
    return undefined;
  }

  const { okf } = (manifest ?? {}) as {
    /** okf-tools' config. */
    okf?: unknown;
  };

  return listBundles(okf);
}

/**
 * Tells whether a file is only marked with `git add -N`, so the index lists it
 * and the commit lacks it.
 *
 * @returns whether it is.
 */
function isIntentToAdd({
  env,
  file,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The file's name. */
  file: string;

  /** The repo root. */
  root: string;
}): boolean {
  // Git compares the disk with the index here, and calls a file added only
  // when the index holds no content for it yet.
  const output = git({
    args: ["diff-files", "--name-only", "--diff-filter=A", "--", file],
    cwd: root,
    env,
  });

  return output.length > 0;
}

/**
 * Tells whether parsed JSON has the parts of okf's report the hook reads.
 *
 * @param value - the parsed JSON.
 * @returns whether it's a report.
 */
function isReport(value: unknown): value is OkfReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "findings" in value &&
    Array.isArray(value.findings) &&
    "skipped" in value &&
    Array.isArray(value.skipped)
  );
}

/**
 * Lists the folders an okf config names.
 *
 * @param config - the parsed config.
 * @returns the folders, or `undefined` when it names none.
 */
function listBundles(config: unknown): string[] | undefined {
  const { bundles } = (config ?? {}) as {
    /** The bundles' folders. */
    bundles?: unknown;
  };

  const folders = Array.isArray(bundles)
    ? bundles.filter((bundle) => typeof bundle === "string")
    : [];

  return folders.length === 0 ? undefined : folders;
}

/**
 * Lists the indexes beside or above the staged files.
 *
 * @returns each one's path from the repo root, once.
 */
function listIndexesAbove({
  paths,
  treeRoot,
}: {
  /** The staged Markdown files, from the repo root. */
  paths: readonly string[];

  /** The staged tree's root. */
  treeRoot: string;
}): string[] {
  const folders = new Set<string>();

  for (const filePath of paths) {
    let folder = path.posix.dirname(filePath);

    while (!folders.has(folder)) {
      folders.add(folder);
      folder = path.posix.dirname(folder);
    }
  }

  return [...folders]
    .map((folder) => path.posix.join(folder, INDEX_NAME))
    .filter((indexPath) => isRegularFile(path.join(treeRoot, indexPath)));
}

/**
 * Makes each bundle's folder the tree lacks, since git keeps no empty folder
 * and okf stops on a bundle that isn't there, such as one whose records are
 * all still untracked.
 */
function makeBundleFolders({
  bundles,
  treeRoot,
}: {
  /** The folders okf's config names. */
  bundles: readonly string[];

  /** The staged tree's root. */
  treeRoot: string;
}): void {
  for (const bundle of bundles) {
    const folder = path.resolve(treeRoot, bundle);

    // A bundle outside the repo is okf's to refuse.
    if (folder.startsWith(treeRoot + path.sep) && !existsSync(folder)) {
      mkdirSync(folder, { recursive: true });
    }
  }
}

/**
 * Reads a file at the repo root as the commit has it.
 *
 * @returns its text, or `undefined` when the commit has no such file.
 */
function readCommitted({
  env,
  file,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The file's name. */
  file: string;

  /** The repo root. */
  root: string;
}): string | undefined {
  const { status, stdout } = runCommand({
    args: ["cat-file", "blob", `:${file}`],
    command: "git",
    cwd: root,
    env,
    stderr: "ignore",
  });

  if (status !== 0) {
    return undefined;
  }

  // Git reads a `git add -N` file as empty, so only an empty one is checked.
  return stdout.length === 0 && isIntentToAdd({ env, file, root })
    ? undefined
    : stdout.toString("utf8");
}

/**
 * Prints what okf left in the files being committed, errors and warnings
 * alike.
 *
 * - An added index counts as one, even when its error is older than the
 *   commit, since CI would fail on it all the same.
 *
 * - A finding's line is in okf's fixed text, so it's left out for a file okf
 *   changed, whose copy on disk still has the old lines.
 *
 * @returns whether nothing printed stops the commit.
 */
function reportFindings({
  committed,
  report,
  texts,
}: {
  /** The staged files and the added indexes, the only ones reported on. */
  committed: ReadonlySet<string>;

  /** okf's report, over every file of every bundle. */
  report: OkfReport;

  /** The files okf changed. */
  texts: ReadonlyMap<string, Buffer>;
}): boolean {
  let isClean = true;

  for (const { path: filePath, reason } of report.skipped) {
    if (committed.has(filePath)) {
      isClean = false;
      log({ command: PRE_COMMIT_COMMAND, message: reason });
    }
  }

  for (const {
    code,
    line,
    message,
    path: filePath,
    rule,
    severity,
  } of report.findings) {
    if (!committed.has(filePath) || severity === "info") {
      continue;
    }

    const isSignOff = code.startsWith(SIGN_OFF_CODE);

    const position =
      line === null || texts.has(filePath) ? "" : `:${String(line)}`;

    const note =
      severity === "error" && isSignOff ? "; this doesn't stop the commit" : "";

    isClean &&= severity !== "error" || isSignOff;

    log({
      command: PRE_COMMIT_COMMAND,
      message: `${filePath}${position} ${severity} ${message} (${code} ${rule})${note}`,
    });
  }

  return isClean;
}

/**
 * Runs `okf check --fix` in the staged tree.
 *
 * - Its exit code and stderr cover every record, staged or not, so only a run
 *   with no report counts as failed, and only then is its stderr shown.
 *
 * @returns its report.
 * @throws when it printed no report, after its own error, naming its file and
 *   what it printed instead.
 */
function runOkf({
  okf,
  tree,
}: {
  /** okf's command. */
  okf: string;

  /** The staged tree. */
  tree: StagedTree;
}): OkfReport {
  const { status, stderr, stdout } = runCommand({
    args: [okf, "check", "--fix", "--format", "json"],
    command: process.execPath,
    cwd: tree.root,
    env: tree.env,
    stderr: "pipe",
  });

  const output = stdout.toString("utf8");

  try {
    const report: unknown = JSON.parse(output);

    if (isReport(report)) {
      return report;
    }
  } catch {
    // Reported below, with okf's own error.
  }

  process.stderr.write(stderr.toString("utf8"));

  const [firstLine = ""] = output.trim().split("\n");

  const printed =
    firstLine === ""
      ? "nothing"
      : `"${firstLine.slice(0, MAX_QUOTED)}" and no report`;

  throw new Error(
    `couldn't check the staged records: ${okf} exited with ${String(status)} and printed ${printed}; fix that, or pass --no-okf`
  );
}
