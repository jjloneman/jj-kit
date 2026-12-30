import { statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { describeError } from "./errors.ts";
import {
  type EslintMessage,
  reportFailure,
  reportFormattedFailure,
  reportProblems,
  runEslint,
} from "./eslint.ts";
import { fixStagedCopy } from "./fix-staged-copy.ts";
import {
  fixRecords,
  hasUnstagedNeighbor,
  INDEX_NAME,
  readBundles,
  type RecordFixes,
} from "./okf.ts";
import {
  chunkPaths,
  findRoot,
  git,
  log,
  PRE_COMMIT_COMMAND,
  runCommand,
  zipLines,
} from "./process.ts";
import {
  type IndexFlag,
  isRegularFile,
  listChanged,
  listStagedFiles,
  listTrackedFiles,
  type SortedFiles,
  type StagedFile,
} from "./staged.ts";
import { resolveToolBin, type ToolName } from "./tools.ts";

/** What `runPreCommit` needs from the hook. */
export type PreCommitOptions = {
  /** The arguments after the command's name, such as `["--no-eslint"]`. */
  argv: readonly string[];

  /** The folder git ran the hook in, anywhere inside the repo. */
  cwd: string;

  /** The hook's environment, which carries git's `GIT_INDEX_FILE`. */
  env: NodeJS.ProcessEnv;
};

/** The index bits a rewrite clears, which `writeIndex` sets back. */
const INDEX_FLAGS: readonly IndexFlag[] = [
  "--assume-unchanged",
  "--skip-worktree",
];

/** How to call the command, printed when its arguments don't parse. */
const USAGE =
  "usage: jj-kit-pre-commit [--no-eslint] [--no-okf | --okf <file>]";

/** What to do about each tool when it isn't installed, after the error. */
const MISSING_HINTS: Readonly<Record<ToolName, string>> = {
  "@jjloneman/okf-tools":
    "; install it, name okf's file with --okf <file>, or pass --no-okf",
  eslint: "; install it, or pass --no-eslint",
  prettier: "",
};

/** What a commit with no records for okf to fix gets. */
const NO_RECORD_FIXES: RecordFixes = {
  addedIndexes: [],
  isClean: true,
  texts: new Map(),
};

/** A partially staged file whose staged copy the tools changed. */
type FixedFile = {
  /** The fixed copy, as the working tree holds it. */
  fixed: Buffer;

  /** The fixed blob's SHA, already written to the object store. */
  fixedSha: string;
} & StagedFile;

/** One index entry, as `git update-index --index-info` takes it. */
type IndexEntry = Pick<StagedFile, "mode" | "path" | "sha">;

/**
 * Runs `okf check --fix`, ESLint `--fix` and Prettier `--write` over what's
 * staged, and puts their fixes into the commit without sweeping in unstaged
 * work.
 *
 * @returns the exit code: `0` to commit, `1` when a check failed and `2`
 *   for bad arguments.
 */
export function runPreCommit({ argv, cwd, env }: PreCommitOptions): number {
  let isEslintOff: boolean;
  let isOkfOff: boolean;
  let okfFile: string | undefined;

  try {
    // Each `--no-` flag is declared by its own name, since `allowNegative`
    // negates only boolean options, and `--okf` takes a string.
    ({
      values: { "no-eslint": isEslintOff, "no-okf": isOkfOff, okf: okfFile },
    } = parseArgs({
      args: [...argv],
      options: {
        "no-eslint": { default: false, type: "boolean" },
        "no-okf": { default: false, type: "boolean" },
        okf: { type: "string" },
      },
    }));

    if (isOkfOff && okfFile !== undefined) {
      throw new Error("--okf and --no-okf can't go together");
    }
  } catch (error) {
    log({ command: PRE_COMMIT_COMMAND, message: describeError(error) });
    log({ command: PRE_COMMIT_COMMAND, message: USAGE });

    return 2;
  }

  try {
    return preCommit({
      env,
      okfFile,
      root: findRoot({ cwd, env }),
      shouldFixRecords: !isOkfOff,
      shouldLint: !isEslintOff,
    });
  } catch (error) {
    log({ command: PRE_COMMIT_COMMAND, message: describeError(error) });

    return 1;
  }
}

/**
 * Adds the indexes okf changed to the staged files, and fixes an index
 * through its staged copy alone while a Markdown file beside or below it has
 * unstaged changes, since the index on disk may already describe those.
 *
 * @returns the files by how each is checked, and the indexes kept off the
 *   disk for that reason.
 */
function addIndexes({
  env,
  records,
  root,
  staged,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** What okf made of the commit's records. */
  records: RecordFixes;

  /** The repo root. */
  root: string;

  /** The staged files. */
  staged: SortedFiles;
}): { heldBack: ReadonlySet<string> } & SortedFiles {
  const added = listTrackedFiles({ env, paths: records.addedIndexes, root });

  const heldBack = new Set(
    [...records.texts.keys()].filter(
      (filePath) =>
        path.posix.basename(filePath) === INDEX_NAME &&
        hasUnstagedNeighbor({ env, indexPath: filePath, root })
    )
  );

  /**
   * Tells whether a file is held back.
   *
   * @returns whether it is.
   */
  function isHeldBack({ path: filePath }: StagedFile): boolean {
    return heldBack.has(filePath);
  }

  const full = [...staged.full, ...added.full];
  const partial = [...staged.partial, ...added.partial];

  return {
    full: full.filter((file) => !isHeldBack(file)),
    heldBack,
    offDisk: [...staged.offDisk, ...added.offDisk],
    partial: [
      ...partial.map((file) =>
        isHeldBack(file) ? { ...file, isDiskInSync: false } : file
      ),
      ...full.filter(isHeldBack),
    ],
  };
}

/**
 * Runs ESLint and Prettier over the fully staged files on disk, each in as
 * few runs as the command line allows, and puts every file back byte for
 * byte when a check fails.
 *
 * - Both run once more over the files ESLint linted and Prettier then
 *   changed, since ESLint pads a statement only once Prettier has wrapped it,
 *   and Prettier tidies what that fix adds.
 *
 * - Every path follows `--`, so a name such as `-dash.js` or `[id].js` is
 *   read literally.
 *
 * @returns whether both passed.
 */
function fixOnDisk({
  env,
  eslint,
  paths,
  prettier,
  root,
  snapshot,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command, or `undefined` when it doesn't run. */
  eslint: string | undefined;

  /** The files to fix, from the repo root. */
  paths: readonly string[];

  /** Prettier's command. */
  prettier: string;

  /** The repo root. */
  root: string;

  /** Each file's exact blob from before the run, to put back on a failure. */
  snapshot: ReadonlyMap<string, string>;
}): boolean {
  if (eslint === undefined) {
    const isFormatted = formatOnDisk({
      chunks: chunkPaths({ paths }),
      env,
      prettier,
      root,
    });

    if (!isFormatted) {
      restoreFiles({ env, root, snapshot });
    }

    return isFormatted;
  }

  const problems = new Map<string, readonly EslintMessage[]>();
  let remaining = paths;

  for (const isRepeat of [false, true]) {
    const chunks = chunkPaths({ paths: remaining });

    const { flagged, isPassing, linted } = lintOnDisk({
      chunks,
      env,
      eslint,
      root,
    });

    if (!isPassing) {
      restoreFiles({ env, root, snapshot });

      if (isRepeat) {
        for (const [filePath, messages] of flagged) {
          reportFormattedFailure({ filePath, messages });
        }
      } else {
        reportUnfixed({ env, eslint, flagged, root });
      }

      return false;
    }

    // A file linted again has its problems replaced, so none shows twice.
    for (const [filePath, messages] of linted) {
      problems.set(filePath, messages);
    }

    // Nothing runs after the second round, so only the first needs hashes.
    const before = isRepeat
      ? new Map<string, string>()
      : hashOnDisk({ env, paths: remaining, root });

    if (!formatOnDisk({ chunks, env, prettier, root })) {
      restoreFiles({ env, root, snapshot });

      return false;
    }

    const after = hashOnDisk({ env, paths: [...before.keys()], root });

    // Only what Prettier changed can give ESLint something new to fix.
    remaining = [...after.keys()].filter(
      (filePath) =>
        linted.has(filePath) && after.get(filePath) !== before.get(filePath)
    );

    if (remaining.length === 0) {
      break;
    }
  }

  for (const [filePath, messages] of problems) {
    reportProblems({ filePath, messages });
  }

  return true;
}

/**
 * Checks each partially staged file's staged copy, writing each fixed copy
 * to the object store but not yet to the index.
 *
 * @returns the files the tools changed, or `undefined` when any failed.
 */
function fixPartial({
  env,
  eslint,
  files,
  okfTexts,
  prettier,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command, or `undefined` when it doesn't run. */
  eslint: string | undefined;

  /** The partially staged files. */
  files: readonly StagedFile[];

  /** Each file's text after okf's fixes, by path, for those it changed. */
  okfTexts: ReadonlyMap<string, Buffer>;

  /** Prettier's command. */
  prettier: string;

  /** The repo root. */
  root: string;
}): FixedFile[] | undefined {
  const fixedFiles: FixedFile[] = [];
  let isClean = true;

  for (const file of files) {
    const { fixed, isClean: isFileClean } = fixStagedCopy({
      env,
      eslint,
      file,
      okfText: okfTexts.get(file.path),
      prettier,
      root,
    });

    isClean &&= isFileClean;

    if (fixed !== undefined) {
      const fixedSha = git({
        args: ["hash-object", "-w", "--stdin", `--path=${file.path}`],
        cwd: root,
        env,
        input: fixed,
      })
        .toString("utf8")
        .trim();

      // A change the clean filter undoes, such as line endings under
      // `eol=crlf`, leaves the same blob.
      if (fixedSha !== file.sha) {
        fixedFiles.push({ ...file, fixed, fixedSha });
      }
    }
  }

  return isClean ? fixedFiles : undefined;
}

/**
 * Fixes the staged records, in a repo that keeps some.
 *
 * - A repo that keeps none isn't an error, but one that does and has no okf
 *   is, or its records would be committed unchecked without a word.
 *
 * @returns okf's fixes, or none when there's nothing for it to do.
 * @throws when there are records to check and no okf to check them with.
 */
function fixStagedRecords({
  env,
  okfFile,
  root,
  staged,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The file `--okf` names, if any. */
  okfFile: string | undefined;

  /** The repo root. */
  root: string;

  /** The staged files. */
  staged: SortedFiles;
}): RecordFixes {
  const paths = [...staged.full, ...staged.offDisk, ...staged.partial]
    .map(({ path: filePath }) => filePath)
    .filter((filePath) => filePath.endsWith(".md"));

  if (paths.length === 0) {
    return NO_RECORD_FIXES;
  }

  const bundles = readBundles({ env, root });

  if (bundles === undefined) {
    return NO_RECORD_FIXES;
  }

  const okf =
    okfFile === undefined
      ? requireTool({ name: "@jjloneman/okf-tools", root })
      : resolveOkfFile({ okfFile, root });

  return fixRecords({ bundles, env, okf, paths, root });
}

/**
 * Runs `prettier --write` over each chunk.
 *
 * - Each tool decides what it owns from its own config, so the hook hands it
 *   every file.
 *
 * - `--ignore-unknown` keeps Prettier quiet about files it can't format, and
 *   `--no-error-on-unmatched-pattern` about a run it drops every path of, as
 *   it does any path under a `node_modules` or `.git` folder.
 *
 * @returns whether every chunk passed.
 */
function formatOnDisk({
  chunks,
  env,
  prettier,
  root,
}: {
  /** The files, split into command lines. */
  chunks: readonly (readonly string[])[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** Prettier's command. */
  prettier: string;

  /** The repo root. */
  root: string;
}): boolean {
  // Every chunk runs, so a failure in one doesn't hide another's.
  const statuses = chunks.map(
    (chunk) =>
      runCommand({
        args: [
          prettier,
          "--ignore-unknown",
          "--log-level=warn",
          "--no-error-on-unmatched-pattern",
          "--write",
          "--",
          ...chunk,
        ],
        command: process.execPath,
        cwd: root,
        env,
        isStdoutInherited: true,
      }).status
  );

  return statuses.every((status) => status === 0);
}

/**
 * Hashes the files still on disk, to tell later which ones a tool changed.
 *
 * @returns each file's blob SHA, by path, without writing the blob.
 */
function hashOnDisk({
  env,
  paths,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The files, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): Map<string, string> {
  return snapshotFiles({
    env,
    isWritten: false,
    paths: paths.filter((filePath) => isRegularFile(path.join(root, filePath))),
    root,
  });
}

/**
 * Runs `eslint --fix` over each chunk, reading its results to learn which
 * files it linted and what problems they have left.
 *
 * @returns whether every chunk passed; the problems left in each file it
 *   linted; and the files to show after a failure: those with problems, and
 *   every file of a chunk ESLint couldn't lint, with none.
 */
function lintOnDisk({
  chunks,
  env,
  eslint,
  root,
}: {
  /** The files, split into command lines. */
  chunks: readonly (readonly string[])[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command. */
  eslint: string;

  /** The repo root. */
  root: string;
}): {
  flagged: ReadonlyMap<string, readonly EslintMessage[]>;
  isPassing: boolean;
  linted: ReadonlyMap<string, readonly EslintMessage[]>;
} {
  const flagged = new Map<string, readonly EslintMessage[]>();
  const linted = new Map<string, readonly EslintMessage[]>();
  let isPassing = true;

  // Every chunk runs, so a failure in one doesn't hide another's.
  for (const chunk of chunks) {
    const { results, status } = runEslint({
      args: ["--fix", "--", ...chunk],
      env,
      eslint,
      root,
    });

    isPassing &&= status === 0;

    // ESLint exits 2, with no results, when it can't lint at all.
    if (status > 1) {
      for (const filePath of chunk) {
        flagged.set(filePath, []);
      }
    }

    for (const { filePath, messages } of results) {
      const relativePath = path.relative(root, filePath);

      linted.set(relativePath, messages);

      if (messages.length > 0) {
        flagged.set(relativePath, messages);
      }
    }
  }

  return { flagged, isPassing, linted };
}

/**
 * Checks and fixes the staged files, then stages the fixes.
 *
 * @returns the exit code.
 */
function preCommit({
  env,
  okfFile,
  root,
  shouldFixRecords,
  shouldLint,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The file `--okf` names, if any. */
  okfFile: string | undefined;

  /** The repo root. */
  root: string;

  /** Whether okf runs, in a repo that keeps OKF records. */
  shouldFixRecords: boolean;

  /** Whether ESLint runs, as well as Prettier. */
  shouldLint: boolean;
}): number {
  const { unreadable, ...staged } = listStagedFiles({ env, root });

  for (const { path: filePath } of unreadable) {
    log({
      command: PRE_COMMIT_COMMAND,
      message: `skipped ${filePath}, whose name isn't valid UTF-8, so it's committed unchecked`,
    });
  }

  if (Object.values(staged).every(({ length }) => length === 0)) {
    return 0;
  }

  const eslint = shouldLint ? requireTool({ name: "eslint", root }) : undefined;
  const prettier = requireTool({ name: "prettier", root });

  // okf runs first, since it writes a wrapped `description` on one line,
  // which Prettier then wraps again.
  const records = shouldFixRecords
    ? fixStagedRecords({ env, okfFile, root, staged })
    : NO_RECORD_FIXES;

  const { full, heldBack, offDisk, partial } = addIndexes({
    env,
    records,
    root,
    staged,
  });

  // The partial checks write nothing the user sees, so they run first, and
  // both run, so a failure in one doesn't hide the other's.
  const fixedInIndex = fixPartial({
    env,
    eslint,
    files: partial,
    okfTexts: records.texts,
    prettier,
    root,
  });

  // ESLint's typed lint needs the file on disk, so a file with none, such as
  // one deleted since or one outside a sparse checkout, gets Prettier alone.
  if (eslint !== undefined) {
    for (const { path: filePath } of offDisk) {
      log({
        command: PRE_COMMIT_COMMAND,
        message: `checked ${filePath} with Prettier alone, since it has no copy on disk for ESLint`,
      });
    }
  }

  const fixedOffDisk = fixPartial({
    env,
    eslint: undefined,
    files: offDisk,
    okfTexts: records.texts,
    prettier,
    root,
  });

  if (
    !records.isClean ||
    fixedInIndex === undefined ||
    fixedOffDisk === undefined
  ) {
    return 1;
  }

  const fixedFiles = [...fixedInIndex, ...fixedOffDisk];
  const fullPaths = full.map(({ path: filePath }) => filePath);

  // A fixed file whose disk copy matched its staged blob gets the fix on
  // disk too, so it's snapshotted with the fully staged files.
  const snapshot = snapshotFiles({
    env,
    paths: [
      ...fullPaths,
      ...fixedFiles
        .filter(({ isDiskInSync }) => isDiskInSync)
        .map(({ path: filePath }) => filePath),
    ],
    root,
  });

  let rewritten: string[];

  /*
   * A tool that crashes, or a git call that fails after the tools ran, puts
   * every file back as it was, on disk and in the index.
   *
   * - Each fully staged file matched the index before the run, so nothing
   *   of the user's is lost, and no fixed copy is left to look like an
   *   unstaged change.
   */
  try {
    for (const filePath of fullPaths) {
      const text = records.texts.get(filePath);

      if (text !== undefined) {
        writeFileSync(path.join(root, filePath), text);
      }
    }

    if (
      full.length > 0 &&
      !fixOnDisk({ env, eslint, paths: fullPaths, prettier, root, snapshot })
    ) {
      return 1;
    }

    rewritten = stageRewritten({ env, paths: fullPaths, root });
    writeIndex({ env, files: fixedFiles, root });
  } catch (error) {
    restoreAfterError({ env, files: [...full, ...fixedFiles], root, snapshot });

    throw error;
  }

  for (const { path: filePath } of fixedFiles.filter(
    ({ isDiskInSync }) => !isDiskInSync
  )) {
    log({
      command: PRE_COMMIT_COMMAND,
      message: heldBack.has(filePath)
        ? `fixed the staged copy of ${filePath} alone, since a Markdown file beside or below it has unstaged changes`
        : `fixed the staged copy of ${filePath}; its unstaged changes are left as they were, unfixed`,
    });
  }

  const fixedPaths = new Set([
    ...fixedFiles.map(({ path: filePath }) => filePath),
    ...rewritten,
  ]);

  for (const filePath of records.addedIndexes) {
    if (fixedPaths.has(filePath)) {
      log({
        command: PRE_COMMIT_COMMAND,
        message: `added ${filePath} to the commit, since it was out of date`,
      });
    }
  }

  /*
   * Checked only after a fix, since a deliberate `--amend` of the message
   * alone stages nothing either.
   *
   * - Under `--amend`, HEAD is the commit being amended, so the message says
   *   what it compared with.
   */
  if (
    fixedPaths.size > 0 &&
    runCommand({
      args: ["diff", "--cached", "--quiet"],
      command: "git",
      cwd: root,
      env,
    }).status === 0
  ) {
    log({
      command: PRE_COMMIT_COMMAND,
      message: "the fixes undid every change staged since HEAD",
    });
  }

  return 0;
}

/**
 * Shows what ESLint's first run couldn't fix, once the files are put back.
 *
 * - ESLint reports its errors at positions in the text it fixed, so it runs
 *   again without `--fix` over the files it had problems with, and that run's
 *   problems are shown, unless only the fixed text has an error.
 */
function reportUnfixed({
  env,
  eslint,
  flagged,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** ESLint's command. */
  eslint: string;

  /** The files to show, each with the problems its fixed text has. */
  flagged: ReadonlyMap<string, readonly EslintMessage[]>;

  /** The repo root. */
  root: string;
}): void {
  const unfixed = new Map(
    chunkPaths({ paths: [...flagged.keys()] })
      .flatMap(
        (chunk) =>
          runEslint({ args: ["--", ...chunk], env, eslint, root }).results
      )
      .map(({ filePath, messages }) => [
        path.relative(root, filePath),
        messages,
      ])
  );

  // A file ESLint can't lint has no result, after its own error.
  for (const [filePath, fixed] of flagged) {
    reportFailure({ filePath, fixed, unfixed: unfixed.get(filePath) ?? [] });
  }
}

/**
 * Finds a tool the run needs in the repo's install.
 *
 * @returns its command's path.
 * @throws when the repo doesn't install it, with what to do instead, or when
 *   its manifest can't be read or parsed.
 */
function requireTool({
  name,
  root,
}: {
  /** The tool's package name. */
  name: ToolName;

  /** The repo root. */
  root: string;
}): string {
  const bin = resolveToolBin({ name, root });

  if (bin === undefined) {
    throw new Error(
      `${name} isn't installed in ${path.join(root, "node_modules")}${MISSING_HINTS[name]}`
    );
  }

  return bin;
}

/**
 * Finds the file `--okf` names, for a repo that can't install okf-tools, such
 * as okf-tools itself.
 *
 * - It's the copy on disk, as the tools' own configs are, not the commit's,
 *   since the temp copy of the commit has no `node_modules` or built files.
 *
 * @returns its absolute path.
 * @throws when it isn't a file.
 */
function resolveOkfFile({
  okfFile,
  root,
}: {
  /** The path `--okf` names. */
  okfFile: string;

  /** The repo root, which a relative path starts from. */
  root: string;
}): string {
  const okf = path.resolve(root, okfFile);

  if (statSync(okf, { throwIfNoEntry: false })?.isFile() !== true) {
    throw new Error(`--okf names "${okfFile}", but ${okf} isn't a file`);
  }

  return okf;
}

/**
 * Puts the files and their index entries back after an error, each step on
 * its own, so one that fails, as on a held index lock, neither stops the
 * other nor hides the error that started it.
 */
function restoreAfterError({
  env,
  files,
  root,
  snapshot,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** Every file whose entry the run may have rewritten, as staged before it. */
  files: readonly StagedFile[];

  /** The repo root. */
  root: string;

  /** Each file's exact blob from before the run. */
  snapshot: ReadonlyMap<string, string>;
}): void {
  const steps: [string, () => void][] = [
    [
      "the files on disk",
      () => {
        restoreFiles({ env, root, snapshot });
      },
    ],
    [
      "the index",
      () => {
        writeIndexEntries({ entries: files, env, root });
        setIndexFlags({ env, files, root });
      },
    ],
  ];

  for (const [what, step] of steps) {
    try {
      step();
    } catch (error) {
      log({
        command: PRE_COMMIT_COMMAND,
        message: `couldn't put back ${what}: ${describeError(error)}`,
      });
    }
  }
}

/**
 * Puts back each snapshotted file whose bytes changed, skipping one that's
 * no longer on disk.
 */
function restoreFiles({
  env,
  root,
  snapshot,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;

  /** Each file's exact blob from before the run, by path. */
  snapshot: ReadonlyMap<string, string>;
}): void {
  const kept = [...snapshot].filter(([filePath]) =>
    isRegularFile(path.join(root, filePath))
  );

  const current = snapshotFiles({
    env,
    isWritten: false,
    paths: kept.map(([filePath]) => filePath),
    root,
  });

  for (const [filePath, before] of kept) {
    if (current.get(filePath) !== before) {
      writeFileSync(
        path.join(root, filePath),
        git({ args: ["cat-file", "blob", before], cwd: root, env })
      );
    }
  }
}

/** Sets back the assume-unchanged and skip-worktree bits a rewrite clears. */
function setIndexFlags({
  env,
  files,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The files, with the bits each had. */
  files: readonly StagedFile[];

  /** The repo root. */
  root: string;
}): void {
  // One flag per call, since `update-index` applies only the first of
  // several, but every path with that flag at once.
  for (const flag of INDEX_FLAGS) {
    const paths = files
      .filter(({ flags }) => flags.includes(flag))
      .map(({ path: filePath }) => filePath);

    for (const chunk of chunkPaths({ paths })) {
      git({ args: ["update-index", flag, "--", ...chunk], cwd: root, env });
    }
  }
}

/**
 * Hashes each file's exact bytes, with no `.gitattributes` filter, so a
 * restore gives back the same line endings and contents.
 *
 * - git streams each file, so one of any size works, unlike reading it into
 *   memory.
 *
 * @returns each file's blob SHA, by path.
 */
function snapshotFiles({
  env,
  isWritten = true,
  paths,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** Whether the blobs are written to the object store, to restore later. */
  isWritten?: boolean;

  /** The files, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): Map<string, string> {
  const shas = new Map<string, string>();

  for (const chunk of chunkPaths({ paths })) {
    const output = git({
      args: [
        "hash-object",
        ...(isWritten ? ["-w"] : []),
        "--no-filters",
        "--",
        ...chunk,
      ],
      cwd: root,
      env,
    });

    for (const [filePath, sha] of zipLines({ keys: chunk, output })) {
      shas.set(filePath, sha);
    }
  }

  return shas;
}

/**
 * Re-stages the fully staged files a tool rewrote, leaving any file that
 * vanished during the run staged as it was rather than staging its removal.
 *
 * @returns the paths it re-staged.
 */
function stageRewritten({
  env,
  paths,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The fully staged files, from the repo root. */
  paths: readonly string[];

  /** The repo root. */
  root: string;
}): string[] {
  const rewritten: string[] = [];

  for (const filePath of listChanged({ env, paths, root })) {
    if (isRegularFile(path.join(root, filePath))) {
      rewritten.push(filePath);
    } else {
      log({
        command: PRE_COMMIT_COMMAND,
        message: `${filePath} vanished from disk during the run, so it's left staged as it was`,
      });
    }
  }

  // `--sparse` lets it re-stage a file outside a sparse checkout's cone, but
  // only git 2.34 and later know the flag, so it's passed only when needed.
  const isSparse =
    runCommand({
      args: ["config", "--bool", "--get", "core.sparseCheckout"],
      command: "git",
      cwd: root,
      env,
    })
      .stdout.toString("utf8")
      .trim() === "true";

  for (const chunk of chunkPaths({ paths: rewritten })) {
    git({
      args: ["add", ...(isSparse ? ["--sparse"] : []), "--", ...chunk],
      cwd: root,
      env,
    });
  }

  return rewritten;
}

/**
 * Writes the fixed staged copies into the index, then sets back the
 * assume-unchanged and skip-worktree bits the rewrite clears.
 */
function writeIndex({
  env,
  files,
  root,
}: {
  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The fixed files. */
  files: readonly FixedFile[];

  /** The repo root. */
  root: string;
}): void {
  writeIndexEntries({
    entries: files.map(({ fixedSha, mode, path: filePath }) => ({
      mode,
      path: filePath,
      sha: fixedSha,
    })),
    env,
    root,
  });

  // A file whose disk copy matched its staged blob gets the fix on disk
  // too, so the two still match.
  for (const { fixed, isDiskInSync, path: filePath } of files) {
    if (isDiskInSync) {
      writeFileSync(path.join(root, filePath), fixed);
    }
  }

  setIndexFlags({ env, files, root });
}

/** Writes index entries in one `update-index`, a no-op for none. */
function writeIndexEntries({
  entries,
  env,
  root,
}: {
  /** The entries to write. */
  entries: readonly IndexEntry[];

  /** The hook's environment. */
  env: NodeJS.ProcessEnv;

  /** The repo root. */
  root: string;
}): void {
  git({
    args: ["update-index", "-z", "--index-info"],
    cwd: root,
    env,
    input: entries
      .map(({ mode, path: filePath, sha }) => `${mode} ${sha}\t${filePath}\0`)
      .join(""),
  });
}
