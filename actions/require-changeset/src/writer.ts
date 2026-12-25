import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describeError } from "../../lib/src/annotate.ts";
import { MAX_BUFFER } from "../../lib/src/environment.ts";
import { git, packFiles, readRevisions, splitNul } from "./readers.ts";
import { analyzeRenovateChange } from "./ships.ts";

/** The folder Changesets keeps pending changesets in. */
const CHANGESET_FOLDER = ".changeset";

/**
 * The oldest Node the script runs on: 26, as the actions' `engines` and
 * `check-node.sh` ask.
 */
const MIN_NODE_MAJOR = 26;

/**
 * The oldest pnpm whose `pack --dry-run` the analysis reads: 10.26, as
 * `packFiles`' error names.
 */
const MIN_PNPM = [10, 26] as const;

/**
 * How many of the base commit's hex digits a file name takes: 12, enough to
 * tell two bases apart in one repo.
 */
const SHA_LENGTH = 12;

/**
 * The files this script writes: each changeset, which Renovate's
 * `fileFilters` match, and its partial copy, `.<name>.partial`.
 */
const WRITTEN_FILE =
  /^\.changeset\/(?:renovate-[^/]*\.md|\.renovate-[^/]*\.md\.partial)$/u;

/**
 * The `yaml` package's CLI, run through `pnpm dlx`, since Renovate's image
 * has no `yq`, pinned to an exact version.
 *
 * - Renovate keeps the version current, through the custom manager in
 *   `renovate.json5`, which matches this line as it's written.
 */
const YAML_CLI = "yaml@2.9.1";

/**
 * Writes the changeset a Renovate branch needs, as a Renovate post-upgrade
 * task, run from the repo's root with the updates uncommitted.
 *
 * - Any error fails the task, which Renovate shows on the PR as an artifact
 *   error, and leaves no changeset for it to commit.
 *
 * @param args - the branch's name, then each updated dependency's name.
 * @returns the process exit code: `0` when it wrote one or none was needed,
 *   else `1`.
 */
export function writeChangeset(args: readonly string[]): number {
  try {
    const written = write(args);

    console.log(
      written === undefined
        ? "This branch needs no changeset."
        : `Wrote ${written}.`
    );

    return 0;
  } catch (error: unknown) {
    console.error(`write-changeset: ${describeError(error)}`);

    return 1;
  }
}

/**
 * Checks that Node and pnpm are new enough for the analysis.
 *
 * - Renovate installs the newest of each when the branch's updates carry no
 *   constraint for it, such as a catalog-only branch.
 */
function checkTools(): void {
  const nodeMajor = Number(process.versions.node.split(".")[0]);

  if (nodeMajor < MIN_NODE_MAJOR) {
    throw new Error(
      `needs Node ${MIN_NODE_MAJOR} or later, but found ` +
        `${process.versions.node}.`
    );
  }

  const pnpmVersion = execFileSync("pnpm", ["--version"], {
    encoding: "utf8",
  }).trim();

  if (!isPnpmNewEnough(pnpmVersion)) {
    throw new Error(
      `needs pnpm ${MIN_PNPM.join(".")} or later, but found ${pnpmVersion}.`
    );
  }
}

/**
 * Builds the changeset's text.
 *
 * @returns the file's text.
 */
function formatChangeset({
  dependencies,
  packages,
}: {
  /** The updated dependencies' names, sorted, with no repeats. */
  dependencies: readonly string[];

  /** The packages to release, sorted; none writes an empty changeset. */
  packages: readonly string[];
}): string {
  if (packages.length === 0) {
    return "---\n---\n";
  }

  const releases = packages.map((name) => `${JSON.stringify(name)}: patch\n`);

  return `---\n${releases.join("")}---\n\n${formatSummary(dependencies)}\n`;
}

/**
 * Words the summary, which each released package's changelog shows.
 *
 * @param dependencies - the updated dependencies' names, sorted.
 * @returns one sentence.
 */
function formatSummary(dependencies: readonly string[]): string {
  if (dependencies.length === 0) {
    return "Update dependencies.";
  }

  const names = dependencies.map((name) => `\`${name}\``);
  const last = names.pop();

  return names.length === 0
    ? `Update ${last}.`
    : `Update ${names.join(", ")} and ${last}.`;
}

/**
 * Tells whether a pnpm version is at least `MIN_PNPM`.
 *
 * @param version - what `pnpm --version` printed, such as `12.22.0`.
 * @returns `false` too for a version it can't read.
 */
function isPnpmNewEnough(version: string): boolean {
  const match = /^(?<major>\d+)\.(?<minor>\d+)\./u.exec(version);

  if (match?.groups === undefined) {
    return false;
  }

  const major = Number(match.groups.major);
  const [minMajor, minMinor] = MIN_PNPM;

  return (
    major > minMajor ||
    (major === minMajor && Number(match.groups.minor) >= minMinor)
  );
}

/**
 * Names the changeset after the branch and the base commit, so a changeset
 * still pending from an earlier PR on the same branch is never overwritten.
 *
 * @returns its path, relative to the repo's root.
 */
function nameChangeset({
  base,
  branch,
}: {
  /** The base commit's full SHA. */
  base: string;

  /** The branch's name, such as `renovate/npm-patch-and-minor`. */
  branch: string;
}): string {
  const slug = branch
    .replace(/^renovate\//u, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");

  const stem = ["renovate", slug, base.slice(0, SHA_LENGTH)]
    .filter((part) => part !== "")
    .join("-");

  return `${CHANGESET_FOLDER}/${stem}.md`;
}

/**
 * Parses YAML with the `yaml` package's CLI, as `main.ts` does with `yq`.
 *
 * - `--merge` reads `<<` merge keys, as `yq` does.
 *
 * - The CLI prints an array of the documents: none, or one empty document,
 *   reads as `null`, as `yq` prints for an empty file.
 *
 * @param text - the YAML text.
 * @returns the parsed data.
 */
function parseYaml(text: string): unknown {
  const documents: unknown = JSON.parse(
    execFileSync(
      "pnpm",
      ["--silent", "dlx", YAML_CLI, "--json", "--merge", "--strict"],
      { encoding: "utf8", input: text, maxBuffer: MAX_BUFFER }
    )
  );

  if (!Array.isArray(documents) || documents.length > 1) {
    throw new Error("A YAML file the analysis reads isn't one document.");
  }

  return documents[0] ?? null;
}

/**
 * Removes the files an earlier run left uncommitted, such as a changeset from
 * a run that stopped on an artifact error, so this branch never commits
 * another's and the snapshot never counts them.
 */
function removeStaleChangesets(): void {
  const untracked = splitNul(
    git([
      "ls-files",
      "--others",
      "--exclude-standard",
      "-z",
      "--",
      CHANGESET_FOLDER,
    ])
  );

  for (const file of untracked.filter((entry) => WRITTEN_FILE.test(entry))) {
    rmSync(file, { force: true });
  }
}

/**
 * Snapshots the working tree as a tree object, through an index of its own
 * seeded from `HEAD`, so neither the real index nor any ref moves.
 *
 * - Seeding from `HEAD` keeps a tracked file that `.gitignore` matches, which
 *   `git add -A` alone would leave out.
 *
 * @returns the tree's id.
 */
function snapshotWorkingTree(): string {
  const folder = mkdtempSync(path.join(tmpdir(), "write-changeset-"));

  const options = {
    encoding: "utf8",
    env: { ...process.env, GIT_INDEX_FILE: path.join(folder, "index") },
    maxBuffer: MAX_BUFFER,
  } as const;

  try {
    execFileSync("git", ["read-tree", "HEAD"], options);
    execFileSync("git", ["add", "--all"], options);

    return execFileSync("git", ["write-tree"], options).trim();
  } finally {
    rmSync(folder, { force: true, recursive: true });
  }
}

/**
 * Works out the changeset the branch needs and writes it.
 *
 * @param args - the branch's name, then each updated dependency's name.
 * @returns the path written, or `undefined` when none is needed.
 */
function write(args: readonly string[]): string | undefined {
  const [branch = "", ...names] = args;

  if (branch === "") {
    throw new Error(
      "usage: write-changeset.ts <branch> [<dependency>...], as " +
        "`{{{branchName}}} {{{depName}}}`."
    );
  }

  checkTools();
  removeStaleChangesets();

  const base = git(["rev-parse", "HEAD"]).trim();
  const tree = snapshotWorkingTree();

  const change = analyzeRenovateChange({
    ...readRevisions({ after: tree, before: base }),
    changedFiles: splitNul(
      git(["diff", "--name-only", "--no-renames", "-z", base, tree])
    ),
    packFiles,
    parseYaml,
  });

  if (!change.hasOtherChanges && change.shippedPackages.length === 0) {
    return undefined;
  }

  const file = nameChangeset({ base, branch });

  if (existsSync(file)) {
    throw new Error(`${file} already exists in the base branch.`);
  }

  const text = formatChangeset({
    dependencies: [...new Set(names)].toSorted(),
    packages: change.shippedPackages,
  });

  /*
   * The text goes to a name Renovate's `fileFilters` don't match first, so a
   * write that fails partway leaves nothing for it to commit.
   */
  const partial = `${CHANGESET_FOLDER}/.${path.basename(file)}.partial`;

  try {
    writeFileSync(partial, text);
    renameSync(partial, file);
  } finally {
    rmSync(partial, { force: true });
  }

  return file;
}
