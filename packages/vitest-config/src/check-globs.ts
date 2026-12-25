import path from "node:path";
import picomatch from "picomatch";
import { globSync, isDynamicPattern } from "tinyglobby";

/** The root's config files, which Vitest never measures. */
const CONFIG_FILES = "{vite,vitest}.config.{cjs,cts,js,mjs,mts,ts}";

/** Dependencies' files, which Vitest never measures. */
const NODE_MODULES = "**/node_modules/**";

/** What to check: the globs, all relative to `root`. */
export type Globs = {
  /** Why each file or glob is left out of coverage, by that file or glob. */
  exclude: Readonly<Record<string, string>>;

  /** The folder every glob is relative to. */
  root: string;

  /** The globs coverage measures. */
  sources: readonly string[];

  /** The test files' globs, which Vitest leaves out of coverage. */
  tests: readonly string[];
};

/**
 * Finds what would make the coverage gate miss files without a word.
 *
 * - It matches as Vitest's coverage does: `tinyglobby` finds the files, then
 *   `picomatch` must match each one's path from the root too. The two read some
 *   globs differently, such as one that ends with a slash.
 *
 * @returns One line for each problem, or none.
 */
export function findProblems({
  exclude,
  root,
  sources,
  tests,
}: Globs): string[] {
  if (sources.length === 0) {
    return ["`sources` is empty, so nothing would be measured"];
  }

  const inside = sources.filter((source) => !isOutside(source));
  const candidates = findSources({ root, sources: inside, tests });
  const isExcluded = toMatcher(Object.keys(exclude));

  const badSources = sources.flatMap((source) => {
    if (isOutside(source)) {
      return [
        `\`sources\` has "${source}", which isn't a path inside \`root\``,
      ];
    }

    const files = findSources({ root, sources: [source], tests });

    return [...files].every(isExcluded)
      ? [
          `\`sources\` has "${source}", which matches no file to measure` +
            (source.startsWith("!") ? "; leave files out with `exclude`" : ""),
        ]
      : [];
  });

  const badExcludes = Object.entries(exclude).flatMap(([pattern, reason]) => [
    ...(reason.trim() === ""
      ? [`\`exclude\` gives no reason for "${pattern}"`]
      : []),
    ...findExcludeProblems({
      candidates,
      pattern,
      root,
      sources: inside,
      tests,
    }),
  ]);

  return [...badSources, ...badExcludes];
}

/**
 * Finds what's wrong with how one `exclude` entry matches.
 *
 * - Vitest reads an entry twice: `tinyglobby` skips the untested files it
 *   matches, where a folder's name skips all it holds, and `picomatch` drops
 *   the tested ones, where it matches only the folder itself. So a bare folder
 *   hides just its untested files.
 *
 * @returns The problem's line, or none.
 */
function findExcludeProblems({
  candidates,
  pattern,
  root,
  sources,
  tests,
}: {
  /** The files `sources` matches that Vitest could measure. */
  candidates: ReadonlySet<string>;

  /** The entry's file or glob. */
  pattern: string;

  /** The folder every glob is relative to. */
  root: string;

  /** The globs coverage measures. */
  sources: readonly string[];

  /** The test files' globs. */
  tests: readonly string[];
}): string[] {
  const kept = findSources({ ignore: [pattern], root, sources, tests });
  const skipped = candidates.difference(kept);
  const dropped = new Set([...candidates].filter(toMatcher([pattern])));

  if (!skipped.isSubsetOf(dropped)) {
    return [
      `\`exclude\` has "${pattern}", which leaves out only untested files; ` +
        'write a folder as "<path>/**"',
    ];
  }

  return dropped.size === 0
    ? [`\`exclude\` has "${pattern}", which matches no file in \`sources\``]
    : [];
}

/**
 * Finds the files `sources` matches that Vitest could measure, which leaves out
 * tests, config files and dependencies.
 *
 * @returns The files' paths from the root.
 */
function findSources({
  ignore = [],
  root,
  sources,
  tests,
}: {
  /** Globs to skip. */
  ignore?: readonly string[];

  /** The folder every glob is relative to. */
  root: string;

  /** The globs coverage measures. */
  sources: readonly string[];

  /** The test files' globs. */
  tests: readonly string[];
}): Set<string> {
  const patterns = sources.map(toPattern);
  const isSource = picomatch(patterns, { dot: true });
  const isUnmeasured = toMatcher([...tests, CONFIG_FILES]);

  const files = globSync(patterns, {
    absolute: true,
    cwd: root,
    dot: true,
    ignore: [NODE_MODULES, ...ignore],
    onlyFiles: true,
  }).map((file) => path.relative(root, file).replaceAll(path.sep, "/"));

  return new Set(files.filter((file) => isSource(file) && !isUnmeasured(file)));
}

/**
 * Says whether a source glob starts outside the root, where Vitest measures
 * nothing.
 *
 * - It's asked before any glob runs, since a blank one becomes `/**`, which
 *   would walk the whole disk.
 *
 * @param source - The glob.
 * @returns Whether it does.
 */
function isOutside(source: string): boolean {
  const pattern = path.posix.normalize(toPattern(source));

  return pattern.startsWith("../") || path.isAbsolute(pattern);
}

/**
 * Compiles globs as Vitest does the ones it leaves out of coverage.
 *
 * - A glob that starts with `!` is dropped, as Vitest drops a test glob's, and
 *   so is a blank one, which `picomatch` throws on.
 *
 * @param patterns - The globs.
 * @returns A function that says whether a path from the root matches any.
 */
function toMatcher(patterns: readonly string[]): (file: string) => boolean {
  const isMatch = picomatch(
    patterns.filter((pattern) => pattern !== "" && !pattern.startsWith("!")),
    { dot: true }
  );

  return (file) => isMatch(file);
}

/**
 * Reads a plain path as a folder, as Vitest does.
 *
 * @param source - The path or glob.
 * @returns The glob.
 */
function toPattern(source: string): string {
  return isDynamicPattern(source) ? source : `${source.replace(/\/$/u, "")}/**`;
}
