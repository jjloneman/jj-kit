import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { DoctorError, messageOf } from "./errors.ts";
import { firstLine, runGit } from "./git.ts";
import { IGNORE_RULES, type IgnoreRule } from "./ignore-rules.ts";
import { DEPENDENCY_FIELDS, readText, type Repo, toSettings } from "./repo.ts";
import { hasReason, toReason } from "./skips.ts";

/** What git says about one ignore rule in a repo. */
export type IgnoreFact = {
  /** What to do about it, in order, none when there's nothing to do. */
  next: string[];

  /** Why it's in this state, or `null` when the state says it all. */
  reason: null | string;

  /** The rule. */
  rule: IgnoreRule;

  /** What git says, before the skip list is read. */
  state: Exclude<IgnoreState, "skipped" | "unknown">;

  /** The files that match it and are tracked anyway. */
  tracked: string[];
};

/** What the command says about one ignore rule. */
export type IgnoreReport = {
  /** The rule, as `.gitignore` takes it. */
  name: string;

  /** What to do about it, in order, from the repo's root. */
  next: string[];

  /** Why it's in this state, or `null` when the state says it all. */
  reason: null | string;

  /** Whether the repo keeps the rule. */
  state: IgnoreState;

  /** The files that match it and are tracked anyway. */
  tracked: string[];
};

/** What git says about every ignore rule, or why it says nothing. */
export type IgnoresResult =
  | {
      /** Whether git should have answered, so that `--check` fails. */
      isFailure: boolean;

      /** Why the rules are unknown. */
      unknown: string;
    }
  | { facts: IgnoreFact[] };

/** Whether a repo keeps an ignore rule. */
export type IgnoreState =
  "in-place" | "not-applicable" | "skipped" | "to-fix" | "unknown";

/** A line to add, in the steps or only to ask git what it would change. */
type AddedLine = {
  /** The folder it ignores, ending in `/`, or null for any other line. */
  folder: null | string;

  /** The line. */
  line: string;

  /** The line it goes right below, or `TOP`. */
  spot: Decision;
};

/** The line of an ignore file that decides a path. */
type Decision = {
  /** The file, from the root. */
  file: string;

  /** The line's number. */
  line: string;

  /** The line's pattern, empty when no line matches the path. */
  pattern: string;
};

/** Asks git something about the repo. */
type Git = (options: {
  /** The arguments after the config. */
  args: string[];

  /** The exit codes that count as an answer. */
  codes?: number[];

  /** What git reads from standard input. */
  input?: string;
}) => string;

/** The two ways to ask about a repo. */
type Gits = {
  /** Asks about what the repo tracks. */
  index: Git;

  /** Asks about the rules every clone has, from a copy of them. */
  rules: Git;

  /** The folder that holds the copy. */
  scratch: string;
};

/** A rule that applies, and where it's looked for. */
type Search = {
  /** The paths to ask git about. */
  paths: string[];

  /** Where the file or folder can be, as patterns from the root. */
  places: string[];

  /** The rule. */
  rule: IgnoreRule;
};

/**
 * The file git reads before every `.gitignore`, whose lines all win over it.
 */
const EXCLUDE_FILE = ".git/info/exclude";

/** The file whose rules every clone has. */
const IGNORE_FILE = ".gitignore";

/** Where a line goes to come before all of the root's. */
const TOP: Decision = { file: IGNORE_FILE, line: "0", pattern: "" };

/** A name no rule is for, to ask about any file in a folder. */
const ANY_FILE = "jj-kit-doctor";

/** The line that lets in every folder, though not the files in it. */
const EVERY_FOLDER = "!*/";

/** The last part of a line for every file: `*`, `**` or `*.*`. */
const EVERY_FILE = /(?:^!?|\/)\*+(?:\.\*+)?$/u;

/** A folder no repo has, to ask about a file in a nested one. */
const NESTED = "jj-kit-doctor/nested";

/**
 * The config each question is asked with, over the machine's own.
 *
 * - An empty `core.excludesFile` turns off the machine's ignore list, its
 *   default place included, since other clones don't have it.
 *
 * - `core.ignoreCase` is set on a Mac, where `.ds_store` would then count and
 *   fail in CI.
 */
const CONFIG = ["-c", "core.excludesFile=", "-c", "core.ignoreCase=false"];

/** `git check-ignore`'s exit codes when it answers: some ignored, or none. */
const CHECK_IGNORE_CODES = [0, 1];

/** `git config`'s exit codes when it answers: some settings, or none. */
const CONFIG_CODES = [0, 1];

/** How many fields `git check-ignore -v -z` prints for each path. */
const DECISION_FIELDS = 4;

/** A path the shell takes as it is, with no quotes. */
const PLAIN_PATH = /^[\w./@-]+$/u;

/** What git reads in a path as more than itself, unless told otherwise. */
const PATHSPEC_MAGIC = /[*?[\\]|^:/u;

/**
 * What a pattern reads as more than itself, or drops, as a space at its end.
 */
const PATTERN_CHARACTERS = /[*?[\\\]]| $/gu;

/**
 * Asks git whether a repo keeps each default ignore rule.
 *
 * - Only the repo's own `.gitignore` files count, never `.git/info/exclude` or
 *   the machine's list, which other clones don't have.
 *
 * @returns What git says, or why it says nothing.
 */
export function readIgnores({
  env,
  repo,
}: {
  /** The command's environment, whose `PATH` finds git. */
  env: NodeJS.ProcessEnv;

  /** The repo. */
  repo: Repo;
}): IgnoresResult {
  if (!existsSync(path.join(repo.dir, ".git"))) {
    return { isFailure: false, unknown: "this isn't a git repo" };
  }

  try {
    return {
      facts: withScratch((scratch) => {
        const index = toGit({ dir: repo.dir, env });
        const rules = toGit({ dir: scratch, env });

        rules({ args: ["init", "--quiet", "--template="] });
        copyIgnoreFiles({ index, repo, scratch });
        mkdirSync(path.join(scratch, path.dirname(EXCLUDE_FILE)));

        return readFacts({ gits: { index, rules, scratch }, repo });
      }),
    };
  } catch (error: unknown) {
    if (!(error instanceof DoctorError)) {
      throw error;
    }

    return { isFailure: true, unknown: error.message };
  }
}

/**
 * Turns what git says into the report, by the repo's skip list.
 *
 * @returns One report for each rule.
 */
export function reportIgnores({
  ignores,
  skips,
}: {
  /** What git says. */
  ignores: IgnoresResult;

  /** Each listed name's reason as written. */
  skips: ReadonlyMap<string, unknown>;
}): IgnoreReport[] {
  if ("unknown" in ignores) {
    return IGNORE_RULES.map(({ name }) => ({
      name,
      next: [],
      reason: ignores.unknown,
      state: "unknown",
      tracked: [],
    }));
  }

  return ignores.facts.map(({ rule: { name }, ...fact }) => {
    const skipped = skips.get(name);

    return fact.state === "to-fix" && hasReason(skipped)
      ? {
          ...fact,
          name,
          next: [],
          reason: toReason(skipped),
          state: "skipped",
        }
      : { ...fact, name };
  });
}

/**
 * Copies the `.gitignore` files every clone has.
 *
 * - Git also reads the clone's own `.git/info/exclude`, and a `.gitignore` that
 *   is itself ignored and untracked, such as one holding `*` that a tool writes
 *   into its own folder. Either can hide the line that decides a path, or
 *   stand in for one that's missing.
 *
 * - The root's is always copied, since it's the one to commit.
 *
 * - One that's a symbolic link is left out, since git doesn't follow it.
 */
function copyIgnoreFiles({
  index,
  repo: { dir, problems },
  scratch,
}: {
  /** Asks about what the repo tracks. */
  index: Git;

  /** The repo. */
  repo: Repo;

  /** The folder to copy them to. */
  scratch: string;
}): void {
  const files = index({
    args: [
      "ls-files",
      "--cached",
      "--exclude-standard",
      "--others",
      "-z",
      "--",
      `:(glob)**/${IGNORE_FILE}`,
    ],
  }).split("\0");

  for (const file of new Set([IGNORE_FILE, ...files])) {
    const source = path.join(dir, file);

    // `lstatSync` throws when the file's folder is a plain file here.
    const text =
      existsSync(source) && lstatSync(source).isFile()
        ? readText({ dir, file, problems })
        : undefined;

    if (text !== undefined) {
      const target = path.join(scratch, file);

      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
  }
}

/**
 * Asks git which line decides each path.
 *
 * @returns The line, by path.
 */
function decide({
  added = [],
  gits,
  paths,
  removed = [],
}: {
  /** Lines to add first, which move the numbers of those below them. */
  added?: AddedLine[];

  /** Asks git. */
  gits: Gits;

  /** The paths, from the root. */
  paths: string[];

  /** Lines to leave out. */
  removed?: Decision[];
}): Map<string, Decision> {
  if (paths.length === 0) {
    return new Map();
  }

  const top = added.filter(({ spot }) => spot === TOP);
  const below = added.filter(({ spot }) => spot !== TOP);

  writeFileSync(
    path.join(gits.scratch, EXCLUDE_FILE),
    top.map(({ line }) => line).join("\n")
  );

  const texts = new Map(
    [...removed, ...below.map(({ spot }) => spot)].map(({ file }) => [
      file,
      readFileSync(path.join(gits.scratch, file), "utf8"),
    ])
  );

  const gone = new Set(removed.map((decision) => toPlace(decision)));

  for (const [file, text] of texts) {
    const lines = text.split("\n").flatMap((line, index) => {
      const place = toPlace({ file, line: String(index + 1), pattern: line });

      return [
        // A blank line matches nothing, and leaves the others their numbers.
        gone.has(place) ? "" : line,
        ...below
          .filter(({ spot }) => toPlace(spot) === place)
          .map((other) => other.line),
      ];
    });

    writeFileSync(path.join(gits.scratch, file), lines.join("\n"));
  }

  const fields = gits
    .rules({
      args: [
        "check-ignore",
        "--no-index",
        "--non-matching",
        "--stdin",
        "--verbose",
        "-z",
      ],
      codes: CHECK_IGNORE_CODES,

      // The `./` keeps git from reading a leading `:` as its own syntax.
      input: paths.map((name) => `./${name}\0`).join(""),
    })
    .split("\0");

  for (const [file, text] of texts) {
    writeFileSync(path.join(gits.scratch, file), text);
  }

  return new Map(
    paths.map((name, index) => {
      const start = index * DECISION_FIELDS;

      const [file = "", line = "", pattern = ""] = fields.slice(
        start,
        start + DECISION_FIELDS
      );

      return [name, { file, line, pattern }];
    })
  );
}

/**
 * Lists the rule's own lines the steps add.
 *
 * - Below a line that stays, one matches only what the rule is missing for.
 *
 * - Elsewhere the rule's name does, unless the repo tracks files it matches in
 *   other places, which one line for each place leaves alone.
 *
 * - With a file to keep, a folder's line ignores what's in it, since git lets
 *   nothing back in under an ignored folder.
 *
 * @returns The lines, by the paths' order.
 */
function findAdded({
  hasKept,
  hasOthers,
  search: { paths, places, rule },
  spots,
}: {
  /** Whether the repo keeps a file the rule matches. */
  hasKept: boolean;

  /** Whether it tracks files the rule's name matches in other places. */
  hasOthers: boolean;

  /** The rule, and where it's looked for. */
  search: Search;

  /** The line each path's goes below. */
  spots: ReadonlyMap<string, Decision>;
}): AddedLine[] {
  return paths.flatMap((name, index) => {
    const spot = spots.get(name);

    if (spot === undefined) {
      return [];
    }

    // A rule for files anywhere has one place for its two paths.
    const place = places[index] ?? rule.name;
    const folder = rule.name.endsWith("/") ? toFolder(place) : null;

    if (rule.scope === "anywhere") {
      return [{ folder, line: rule.name, spot }];
    }

    if (spot !== TOP) {
      const line = toLine({
        file: spot.file,
        name: folder === null ? name : folder.slice(0, -1),
      });

      const end = hasKept ? "/*" : "/";

      return [{ folder, line: folder === null ? line : `${line}${end}`, spot }];
    }

    if (folder !== null && hasKept) {
      return [{ folder, line: `${place}*`, spot }];
    }

    return [{ folder, line: hasOthers ? place : rule.name, spot }];
  });
}

/**
 * Finds the tracked files a repo keeps on purpose though a rule matches them:
 * each one a `!` line lets back in, or would once the rule is in place.
 *
 * - A line that lets in what the rule should ignore proves nothing about one
 *   file, wherever it stands among the others.
 *
 * @returns Each file, with the path to ask git about.
 */
function findKept({
  folders,
  gits,
  matches,
  misses,
  supposed,
  undone,
}: {
  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** Asks git. */
  gits: Gits;

  /** Every tracked file that matches the rule. */
  matches: string[];

  /** The paths the rule should ignore and doesn't. */
  misses: string[];

  /** The lines that put the rule in place, none when it is. */
  supposed: AddedLine[];

  /** The lines that undo the rule. */
  undone: Decision[];
}): { file: string; name: string }[] {
  const undoing = new Set(
    listMatching({
      gits,
      paths: [
        ...misses,
        ...folders
          .filter((folder) => misses.some((name) => name.startsWith(folder)))
          .map((folder) => folder.slice(0, -1)),
      ],
    }).map((decision) => toPlace(decision))
  );

  // A repo tracked at a rule's folder is asked about by a file inside it.
  const asked = matches.map((file) => ({
    file,
    name: folders.includes(`${file}/`) ? `${file}/${NESTED}` : file,
  }));

  const paths = asked.map(({ name }) => name);

  const named = new Set(
    [...decide({ gits, paths })]
      .filter(
        ([, decision]) =>
          decision.pattern.startsWith("!") && !undoing.has(toPlace(decision))
      )
      .map(([name]) => name)
  );

  const free = new Set(
    [...decide({ added: supposed, gits, paths, removed: undone })]
      .filter(([, decision]) => !isIgnored(decision))
      .map(([name]) => name)
  );

  return asked.filter(({ name }) => free.has(name) || named.has(name));
}

/**
 * Finds the last of the rule's lines that comes after another line.
 *
 * @returns The line it goes right below, or nothing when none does.
 */
function findLast({
  added,
  before,
  folder,
}: {
  /** The rule's lines. */
  added: AddedLine[];

  /** The other line, or nothing when any of them counts. */
  before: Decision | undefined;

  /** The folder it ignores, or null when it ignores files. */
  folder: null | string;
}): Decision | undefined {
  let last: Decision | undefined;

  for (const { folder: ignored, spot } of added) {
    // One right below a line comes after that line itself.
    const isLater =
      before === undefined || !isAfter({ line: before, other: spot });

    if (
      ignored === folder &&
      isLater &&
      (last === undefined || isAfter({ line: spot, other: last }))
    ) {
      last = spot;
    }
  }

  return last;
}

/**
 * Finds the lines that keep each file at risk let in, by where they go.
 *
 * - A folder on the way down to one is let in where the line that let it in
 *   stood, or right after the rule's own line when only that ignores it. After
 *   that spot nothing ignores it, or it would be ignored today.
 *
 * - Inside a folder the rule names, what's left of each such folder is then
 *   ignored again, so a file let in by an earlier line needs one of its own.
 *
 * @returns The rule's lines and those, by the place of the line they replace or
 *   go below, or of `TOP`.
 */
function findLines({
  added,
  atRisk,
  folders,
  gits,
  removed,
}: {
  /** Each line of the rule's that the steps add. */
  added: AddedLine[];

  /** The files to keep let in. */
  atRisk: string[];

  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** Asks git. */
  gits: Gits;

  /** The lines the steps remove. */
  removed: Decision[];
}): Map<string, Set<string>> {
  const gone = new Set(removed.map((decision) => toPlace(decision)));
  const lines = new Map<string, Set<string>>();

  /**
   * Adds lines at a spot, after those already there.
   */
  function add({
    more,
    spot,
  }: {
    /** The lines. */
    more: string[];

    /** The line they replace or go below. */
    spot: Decision;
  }): void {
    const place = toPlace(spot);

    lines.set(place, new Set([...(lines.get(place) ?? []), ...more]));
  }

  for (const { line, spot } of added) {
    add({ more: [line], spot });
  }

  // Git reads a line that ends in `/` by whether the folder is there.
  for (const file of atRisk) {
    mkdirSync(path.join(gits.scratch, path.dirname(file)), { recursive: true });
  }

  const decisions = decide({
    gits,
    paths: [...new Set(atRisk.flatMap((file) => listParts(file)))],
  });

  for (const file of atRisk) {
    // Each folder on the way down to the file, from the root, then the file.
    const parts = [...decisions].filter(([name]) =>
      `${file}/`.startsWith(`${name}/`)
    );

    let spot: Decision | undefined;

    for (const [part, decision] of parts) {
      // An earlier line loses to those already put at this spot.
      if (spot === undefined || isAfter({ line: decision, other: spot })) {
        spot = gone.has(toPlace(decision)) ? decision : undefined;
      }

      // The rule's own line for a file ignores this one from there on.
      if (part === file) {
        spot = findLast({ added, before: decision, folder: null }) ?? spot;
      }

      if (spot !== undefined) {
        const name = toLine({ file: spot.file, name: part });

        const isInside = folders.some((folder) =>
          `${part}/`.startsWith(folder)
        );

        if (part !== file && isInside) {
          add({ more: [`!${name}/`, `${name}/*`], spot });
        } else {
          add({ more: [part === file ? `!${name}` : `!${name}/`], spot });
          spot = undefined;
        }
      }

      // And its line for this folder, everything in it.
      spot = findLast({ added, before: spot, folder: `${part}/` }) ?? spot;
    }
  }

  return lines;
}

/**
 * Finds the paths a rule should ignore and doesn't.
 *
 * - A folder's own line counts for what's in it when it's the later one, since
 *   git asks about the folder first. The path's still counts too, since it lets
 *   in the folder's files.
 *
 * @returns The lines that let each in, the last one last, none when no line
 *   decides it.
 * @throws {@link DoctorError} When git can't answer.
 */
function findMisses({
  folders,
  gits,
  paths,
  removed = [],
}: {
  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** Asks git. */
  gits: Gits;

  /** The paths, from the root. */
  paths: string[];

  /** Lines to leave out. */
  removed?: Decision[];
}): Map<string, Decision[]> {
  // Git reads a line that ends in `/` by whether the folder is there.
  for (const folder of folders) {
    mkdirSync(path.join(gits.scratch, folder), { recursive: true });
  }

  const over = decide({
    gits,
    paths: folders.map((folder) => folder.slice(0, -1)),
    removed,
  });

  return new Map(
    [...decide({ gits, paths, removed })]
      .filter(([, decision]) => !isIgnored(decision))
      .map(([name, decision]) => {
        const folder = over.get(path.posix.dirname(name));

        return [
          name,
          [
            decision,
            ...(folder !== undefined &&
            isAfter({ line: folder, other: decision })
              ? [folder]
              : []),
          ].filter(({ pattern }) => pattern !== ""),
        ];
      })
  );
}

/**
 * Finds the repo's own folders that let in a file a rule is for anywhere,
 * though not on purpose, once the rule holds elsewhere.
 *
 * - An allowlist ignores a folder it doesn't know, so only the ones the repo
 *   tracks files in show whether the rule is there.
 *
 * - A folder does so on purpose when a `!` line names the file, or when the
 *   last line to ignore the file there was one for it, such as `*.log` before
 *   `!fixtures/**`, and not one for any file, such as `*`.
 *
 * @returns The line that lets it in, by folder, a folder before those in it, or
 *   `TOP` when no line does.
 * @throws {@link DoctorError} When git can't answer.
 */
function findOpen({
  gits,
  rule,
}: {
  /** Asks git. */
  gits: Gits;

  /** The rule. */
  rule: IgnoreRule;
}): Map<string, Decision> {
  const everyday = rule.everyday ?? rule.sample;
  const tracked = listTracked({ index: gits.index });

  const inside = new Set(
    tracked.flatMap((file) => listParts(path.posix.dirname(file)))
  );

  inside.delete(".");

  const letIn = [
    ...decide({
      gits,
      paths: [...inside].map((folder) => `${folder}/${everyday}`),
    }),
  ].filter(([, decision]) => !isIgnored(decision));

  const names = letIn.map(([name]) => name);

  const over = new Set(
    names.flatMap((name) => listParts(path.posix.dirname(name)))
  );

  const misses = findMisses({
    folders: [...over].map((folder) => `${folder}/`),
    gits,
    paths: names,
  });

  // As the rule's own file is named, so `.*` and `*.*` are for any file too.
  const anyFile = rule.sample.startsWith(".")
    ? `.${ANY_FILE}`
    : `${ANY_FILE}.any`;

  const others = names.map((name) => `${path.posix.dirname(name)}/${anyFile}`);

  // What ignores each once no `!` line lets it, or a folder over it, in.
  const undoing = listMatching({
    gits,
    paths: [...over, ...names, ...others],
  }).filter((decision) => !isIgnored(decision));

  const matching = new Set(
    listMatching({ gits, paths: names, removed: undoing }).map((decision) =>
      toPlace(decision)
    )
  );

  const forOthers = listMatching({ gits, paths: others, removed: undoing });

  // One that misses the file itself, such as `*-*`, is for neither.
  const forAny = forOthers.filter((decision) =>
    matching.has(toPlace(decision))
  );

  const ownLines = decide({ gits, paths: names, removed: forAny });

  const undone = new Set(
    [...ownLines].filter(([, own]) => !isIgnored(own)).map(([name]) => name)
  );

  // Git stops at a folder it ignores, so each line for any file is asked alone.
  for (const place of new Set(forAny.map((decision) => toPlace(decision)))) {
    const alone = decide({
      gits,
      paths: others,
      removed: forOthers.filter((decision) => toPlace(decision) !== place),
    });

    for (const [other, decision] of alone) {
      const name = `${path.posix.dirname(other)}/${everyday}`;
      const own = ownLines.get(name);

      if (
        own !== undefined &&
        isIgnored(decision) &&
        !isAfter({ line: own, other: decision })
      ) {
        undone.add(name);
      }
    }
  }

  const lines = listMatching({ gits, paths: [...over, ...names] });

  const lastLines = new Map<string, Decision>();

  for (const line of lines) {
    const other = lastLines.get(line.file);

    if (other === undefined || isAfter({ line, other })) {
      lastLines.set(line.file, line);
    }
  }

  // What decides each once no `!` line but one that names the file does.
  const byName = decide({
    // Git stops at a folder it ignores, so each file ends by letting all in.
    added: [...lastLines.values()].map((spot) => ({
      folder: null,
      line: EVERY_FOLDER,
      spot,
    })),
    gits,
    paths: names,
    removed: lines.filter(
      (decision) =>
        !isIgnored(decision) && !isExact({ decision, folders: [], rule })
    ),
  });

  const named = new Set(
    [...byName]
      .filter(([, { pattern }]) => pattern.startsWith("!"))
      .map(([name]) => name)
  );

  const open = new Map<string, Decision>();
  const overLines = new Map<string, Decision>();

  for (const [folder, decision] of decide({ gits, paths: [...over] })) {
    const name = `${folder}/${everyday}`;
    const decisions = misses.get(name);

    const line = decision.pattern.startsWith("!")
      ? decision
      : (overLines.get(path.posix.dirname(folder)) ?? TOP);

    overLines.set(folder, line);

    if (decisions !== undefined && undone.has(name) && !named.has(name)) {
      open.set(folder, decisions.at(-1) ?? line);
    }
  }

  return open;
}

/**
 * Says where a rule is looked for in a repo.
 *
 * @returns The places, or why the rule doesn't apply.
 */
function findPlaces({
  repo,
  rule: { name, needs, sample, scope },
  submodules,
}: {
  /** The repo. */
  repo: Repo;

  /** The rule. */
  rule: IgnoreRule;

  /** The submodules' paths. */
  submodules: string[];
}): { paths: string[]; places: string[] } | string {
  // A workspace can reach another repo, whose own rules aren't this one's.
  const others = ["..", ...submodules].map((folder) => `${folder}/`);

  const manifests = [...repo.manifests].filter(
    ([file]) => !others.some((folder) => file.startsWith(folder))
  );

  const folders = manifests.flatMap(([file, manifest]) =>
    needs?.tools === undefined ||
    needs.tools.some((tool) =>
      DEPENDENCY_FIELDS.some((field) =>
        Object.hasOwn(toSettings(manifest[field]), tool)
      )
    )
      ? [path.posix.dirname(file)]
      : []
  );

  if (needs !== undefined && folders.length === 0) {
    return needs.reason;
  }

  return {
    anywhere: { paths: [sample, `${NESTED}/${sample}`], places: [name] },
    packages: {
      paths: folders.map((folder) => path.posix.join(folder, sample)),
      places: folders.map((folder) =>
        path.posix.join("/", toPattern(folder), name)
      ),
    },
    root: { paths: [sample], places: [`/${name}`] },
  }[scope];
}

/**
 * Finds what the steps do about each line that undoes a rule.
 *
 * - One that names only the rule's own file or folder is removed, and so is one
 *   behind it.
 *
 * - One that lets in more than that stays, and the rule's own line goes right
 *   below it, so nothing else it lets in changes.
 *
 * @returns The lines to remove, and the line each path's goes below, which is
 *   `TOP` when no line decides it.
 * @throws {@link DoctorError} When git can't answer.
 */
function findSpots({
  folders,
  gits,
  misses,
  others,
  removed = [],
  rule,
}: {
  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** Asks git. */
  gits: Gits;

  /** The lines that let in each path the rule should ignore. */
  misses: ReadonlyMap<string, Decision[]>;

  /** The lines that decide a tracked file the rule doesn't match. */
  others: ReadonlySet<string>;

  /** The lines to remove found so far. */
  removed?: Decision[];

  /** The rule. */
  rule: IgnoreRule;
}): { removed: Decision[]; spots: Map<string, Decision> } {
  const exact = [...misses.values()]
    .flat()
    .filter(
      (decision) =>
        isExact({ decision, folders, rule }) && !others.has(toPlace(decision))
    );

  if (exact.length === 0) {
    return {
      removed,
      spots: new Map(
        [...misses].map(([name, decisions]) => [name, decisions.at(-1) ?? TOP])
      ),
    };
  }

  const all = [...removed, ...exact];
  const paths = [...misses.keys()];

  return findSpots({
    folders,
    gits,
    misses: findMisses({ folders, gits, paths, removed: all }),
    others,
    removed: all,
    rule,
  });
}

/**
 * Finds every line that undoes a rule, those behind another one included.
 *
 * - A folder's own counts only once none is left for what's in it, since an
 *   earlier rule may ignore that without it.
 *
 * @returns Those lines, and the paths no line decides once they're gone.
 * @throws {@link DoctorError} When git can't answer.
 */
function findUndone({
  folders,
  gits,
  misses,
  undone = [],
}: {
  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** Asks git. */
  gits: Gits;

  /** The lines that let in each path the rule should ignore. */
  misses: ReadonlyMap<string, Decision[]>;

  /** The lines found so far. */
  undone?: Decision[];
}): { left: string[]; undone: Decision[] } {
  const found = [...misses.values()].flatMap((lines) => lines.slice(0, 1));

  if (found.length === 0) {
    return { left: [...misses.keys()], undone };
  }

  const all = [...undone, ...found];
  const paths = [...misses.keys()];

  return findUndone({
    folders,
    gits,
    misses: findMisses({ folders, gits, paths, removed: all }),
    undone: all,
  });
}

/**
 * Says whether a line wins over another that matches the same path.
 *
 * - The later line of a file wins, and a deeper folder's file over one above,
 *   whose path is shorter, since both are on the way down to the path.
 *
 * @returns Whether it does.
 */
function isAfter({
  line,
  other,
}: {
  /** The line, whose file is empty when no line matches. */
  line: Decision;

  /** The other line. */
  other: Decision;
}): boolean {
  return line.file === other.file
    ? Number(line.line) > Number(other.line)
    : line.file.length > other.file.length;
}

/**
 * Says whether a `!` line names only a rule's own file or folder.
 *
 * - It goes by the name, wherever it is, such as `!settings.json` or
 *   `!dist/**`.
 *
 * - Every line of an ignore file inside the rule's folder does.
 *
 * @returns Whether it does.
 */
function isExact({
  decision: { file, pattern },
  folders,
  rule: { name },
}: {
  /** The line. */
  decision: Decision;

  /** The folders the rule names, each ending in `/`. */
  folders: string[];

  /** The rule. */
  rule: IgnoreRule;
}): boolean {
  if (folders.some((folder) => file.startsWith(folder))) {
    return true;
  }

  const base = path.posix.basename(name);

  const parts = pattern
    .slice(1)
    .split("/")
    .filter((part) => part !== "");

  // A folder's line can go on into it.
  const named = name.endsWith("/") ? parts : parts.slice(-1);

  return named.some((part) => path.posix.matchesGlob(part, base));
}

/**
 * Says whether a decision makes every clone ignore the path.
 *
 * @param decision - The decision.
 * @returns Whether it does.
 */
function isIgnored({ pattern }: Decision): boolean {
  return pattern !== "" && !pattern.startsWith("!");
}

/**
 * Lists every line that matches any of some paths, whichever one wins.
 *
 * @returns The lines, by leaving out each that decides one until none does.
 * @throws {@link DoctorError} When git can't answer.
 */
function listMatching({
  gits,
  paths,
  removed = [],
}: {
  /** Asks git. */
  gits: Gits;

  /** The paths, from the root. */
  paths: string[];

  /** The lines found so far. */
  removed?: Decision[];
}): Decision[] {
  const found = [...decide({ gits, paths, removed }).values()].filter(
    ({ pattern }) => pattern !== ""
  );

  return found.length === 0
    ? removed
    : listMatching({ gits, paths, removed: [...removed, ...found] });
}

/**
 * Lists the steps for folders that let a rule's file in.
 *
 * - They give no line to add, since only the repo's owner knows which of the
 *   files its own lines let in are wanted.
 *
 * @returns One step for each line that does, with its topmost folders.
 */
function listOpenSteps({
  open,
  rule: { name },
}: {
  /** The line that lets it in, by folder, or `TOP` when no line does. */
  open: ReadonlyMap<string, Decision>;

  /** The rule. */
  rule: IgnoreRule;
}): string[] {
  const steps = new Map<string, string[]>();

  for (const [folder, line] of open) {
    const above = open.get(path.posix.dirname(folder));

    if (above === undefined || toPlace(above) !== toPlace(line)) {
      const end =
        line === TOP
          ? ""
          : `, which line ${line.line} of ${line.file} lets back in: ` +
            line.pattern;

      steps.set(end, [...(steps.get(end) ?? []), `${folder}/`]);
    }
  }

  return [...steps].map(
    ([end, folders]) => `ignore ${name} in ${folders.join(", ")} too${end}`
  );
}

/**
 * Lists each folder on the way down to a path from the root, then the path.
 *
 * @param name - The path.
 * @returns The paths, in that order.
 */
function listParts(name: string): string[] {
  const parts = name.split("/");

  return parts.map((_part, index) => parts.slice(0, index + 1).join("/"));
}

/**
 * Lists the steps that put a rule in place.
 *
 * - With a file to keep, each line no other one decides goes at the top, where
 *   every line already in the file still wins.
 *
 * - The lines to change go last one first, so each number still holds for this
 *   rule's steps. Another rule's can move them, so the step says the number is
 *   today's, and gives the line itself.
 *
 * @returns The steps, in order.
 */
function listSteps({
  isAtTop,
  lines,
  removed,
  rule: { isPersonal = false, name },
  spots,
  targets,
}: {
  /** Whether the lines at `TOP` go there, in order, rather than at the end. */
  isAtTop: boolean;

  /** The lines to add, by the place they go. */
  lines: ReadonlyMap<string, ReadonlySet<string>>;

  /** The lines to remove. */
  removed: Decision[];

  /** The rule. */
  rule: IgnoreRule;

  /** The lines the rule's own go below, `TOP` included. */
  spots: Decision[];

  /** The tracked files and folders to stop tracking. */
  targets: string[];
}): string[] {
  const gone = new Set(removed.map((decision) => toPlace(decision)));

  const changes = new Map(
    [...removed, ...spots.filter((spot) => spot !== TOP)]
      .toSorted((left, right) => Number(right.line) - Number(left.line))
      .map((decision) => [toPlace(decision), decision])
  );

  const quoted = targets.map((target) => quote(target)).join(" ");

  const command = targets.some((target) => PATHSPEC_MAGIC.test(target))
    ? "git --literal-pathspecs rm"
    : "git rm";

  return [
    ...[...changes].flatMap(([place, { file, line, pattern }]) => {
      const isGone = gone.has(place);

      return [
        `${isGone ? "remove this line from" : "keep this line of"} ${file}, ` +
          `now line ${line}: ${pattern}`,
        ...[...(lines.get(place) ?? [])].map((added, index) =>
          isGone && index === 0
            ? `put this line in its place: ${added}`
            : `put this line right below that: ${added}`
        ),
      ];
    }),
    ...[...(lines.get(toPlace(TOP)) ?? [])].map((line, index) =>
      isAtTop
        ? `add this as line ${String(index + 1)} of ${IGNORE_FILE}: ${line}`
        : `add this line to ${IGNORE_FILE}: ${line}`
    ),
    ...(isPersonal && targets.length > 0
      ? [
          `back up ${targets.join(", ")} first: moving between commits across ` +
            `this change can delete it, and so can pulling it in another clone`,
        ]
      : []),
    ...(targets.length > 0
      ? [`${command} ${name.endsWith("/") ? "-r " : ""}--cached -- ${quoted}`]
      : []),
  ];
}

/**
 * Lists what to stop tracking: each file, or its whole folder when the rule
 * names one and nothing in it is tracked on purpose.
 *
 * @returns Each file or folder once.
 */
function listTargets({
  matches,
  places,
  tracked,
}: {
  /** Every tracked file that matches the rule. */
  matches: string[];

  /** The places the rule was looked for, a folder's ending in `/`. */
  places: string[];

  /** Those of them to stop tracking. */
  tracked: string[];
}): string[] {
  const folders = places
    .filter((place) => place.endsWith("/"))
    .map((place) => toFolder(place))
    .filter((folder) =>
      matches.every(
        (file) => !file.startsWith(folder) || tracked.includes(file)
      )
    );

  return [
    ...new Set(
      tracked.map(
        (file) =>
          folders.find((folder) => file.startsWith(folder))?.slice(0, -1) ??
          file
      )
    ),
  ];
}

/**
 * Lists the tracked files an ignore pattern matches, or all of them.
 *
 * @returns Their paths, from the root.
 * @throws {@link DoctorError} When git can't answer.
 */
function listTracked({
  index,
  patterns = null,
}: {
  /** Asks about what the repo tracks. */
  index: Git;

  /** The patterns, or null for every file. */
  patterns?: null | string[];
}): string[] {
  const only =
    patterns === null
      ? []
      : ["--ignored", ...patterns.map((pattern) => `--exclude=${pattern}`)];

  // Git lists a file in a merge conflict once for each side.
  return [
    ...new Set(
      index({ args: ["ls-files", "--cached", "-z", ...only] }).split("\0")
    ),
  ].filter((file) => file !== "");
}

/**
 * Writes a path as one word of a shell command.
 *
 * @param name - The path.
 * @returns The path, in single quotes when it needs them.
 */
function quote(name: string): string {
  return PLAIN_PATH.test(name)
    ? name
    : `'${name.replaceAll("'", String.raw`'\''`)}'`;
}

/**
 * Asks git about every rule.
 *
 * @returns One fact for each rule, in the table's order.
 * @throws {@link DoctorError} When git can't answer.
 */
function readFacts({
  gits,
  repo,
}: {
  /** Asks git. */
  gits: Gits;

  /** The repo. */
  repo: Repo;
}): IgnoreFact[] {
  const submodules = readSubmodules(gits.index);

  return IGNORE_RULES.map((rule): IgnoreFact => {
    const found = findPlaces({ repo, rule, submodules });

    if (typeof found === "string") {
      return {
        next: [],
        reason: found,
        rule,
        state: "not-applicable",
        tracked: [],
      };
    }

    return readRule({ gits, search: { ...found, rule }, submodules });
  });
}

/**
 * Asks git about one rule that applies.
 *
 * @returns The fact.
 * @throws {@link DoctorError} When git can't answer.
 */
function readRule({
  gits,
  search,
  submodules,
}: {
  /** Asks git. */
  gits: Gits;

  /** The rule, and where it's looked for. */
  search: Search;

  /** The submodules' paths. */
  submodules: string[];
}): IgnoreFact {
  const { index } = gits;
  const { paths, places, rule } = search;

  const folders = places.filter((place) => place.endsWith("/")).map(toFolder);
  const misses = findMisses({ folders, gits, paths });

  const matches = listTracked({ index, patterns: places });
  const isInPlace = misses.size === 0;
  const { left, undone } = findUndone({ folders, gits, misses });

  const letIn = findKept({
    folders,
    gits,
    matches,
    misses: [...misses.keys()],
    supposed: findAdded({
      hasKept: true,
      hasOthers: false,
      search,
      spots: new Map(left.map((name) => [name, TOP])),
    }),
    undone,
  });

  const open =
    isInPlace && rule.scope === "anywhere"
      ? findOpen({ gits, rule })
      : new Map<string, Decision>();

  // One there is kept only by a line that isn't for every file.
  const unnamed = new Set(
    [...decide({ gits, paths: matches })]
      .filter(
        ([file, decision]) =>
          open.has(path.posix.dirname(file)) &&
          (decision.pattern === "" || EVERY_FILE.test(decision.pattern))
      )
      .map(([file]) => file)
  );

  const files = letIn
    .map(({ file }) => file)
    .filter((file) => !unnamed.has(file));

  // A tracked `.gitignore` over a file let in may hold the line that does it.
  const kept = new Set([
    ...files,
    ...matches.filter(
      (file) =>
        path.posix.basename(file) === IGNORE_FILE &&
        files.some((other) => other.startsWith(`${path.posix.dirname(file)}/`))
    ),
  ]);

  // A submodule is kept on purpose too.
  const tracked = matches.filter(
    (file) => !kept.has(file) && !submodules.includes(file)
  );

  if (isInPlace && open.size === 0 && tracked.length === 0) {
    return { next: [], reason: null, rule, state: "in-place", tracked };
  }

  const matching = new Set(matches);

  const others = listTracked({ index }).filter((file) => !matching.has(file));

  const namesakes = listTracked({ index, patterns: [rule.name] }).filter(
    (file) => !matching.has(file)
  );

  // A line that lets a folder in, and no file, shows only on the folder.
  for (const file of namesakes) {
    mkdirSync(path.join(gits.scratch, path.dirname(file)), { recursive: true });
  }

  const othersPaths = new Set([
    ...others,
    ...namesakes.flatMap((file) => listParts(file)),
  ]);

  const { removed, spots } = findSpots({
    folders,
    gits,
    misses,
    others: new Set(
      [...decide({ gits, paths: [...othersPaths] }).values()].map((decision) =>
        toPlace(decision)
      )
    ),
    rule,
  });

  const added = findAdded({
    hasKept: kept.size > 0,
    hasOthers: namesakes.length > 0,
    search,
    spots,
  });

  // A line for one file can undo what lets in another, so it's all or none.
  const isAtRisk = [
    ...decide({ added, gits, paths: letIn.map(({ name }) => name), removed }),
  ].some(([, decision]) => isIgnored(decision));

  return {
    next: [
      ...listOpenSteps({ open, rule }),
      ...listSteps({
        isAtTop: kept.size > 0,
        lines: findLines({
          added,
          atRisk: isAtRisk ? files : [],
          folders,
          gits,
          removed,
        }),
        removed,
        rule,
        spots: [...spots.values()],
        targets: listTargets({ matches, places, tracked }),
      }),
    ],
    reason: [
      ...(isInPlace ? [] : ["not ignored"]),
      ...(open.size > 0 ? ["not ignored in every folder"] : []),
      ...(tracked.length > 0 ? ["tracked"] : []),
    ].join(", and "),
    rule,
    state: "to-fix",
    tracked,
  };
}

/**
 * Lists the submodules the repo declares.
 *
 * @param git - Asks git.
 * @returns Their paths, from the root.
 */
function readSubmodules(git: Git): string[] {
  const text = git({
    args: [
      "config",
      "--file",
      ".gitmodules",
      "--null",
      "--get-regexp",
      String.raw`^submodule\..*\.path$`,
    ],
    codes: CONFIG_CODES,
  });

  return text.split("\0").map((entry) => entry.slice(entry.indexOf("\n") + 1));
}

/**
 * Turns the place of a rule for a folder into the folder it names.
 *
 * @param place - The place, a pattern from the root.
 * @returns The folder's path from the root, ending in `/`.
 */
function toFolder(place: string): string {
  return place.slice(1).replaceAll(/\\(?<character>.)/gu, "$1");
}

/**
 * Sets git up to answer about one repo.
 *
 * - It keeps the machine's config, since git trusts a folder another user owns
 *   only through it, but drops the variables a git hook sets, such as
 *   `GIT_DIR` and `GIT_INDEX_FILE`, which can point at another repo.
 *
 * @returns The function that asks.
 */
function toGit({
  dir,
  env,
}: {
  /** The repo's root. */
  dir: string;

  /** The command's environment. */
  env: NodeJS.ProcessEnv;
}): Git {
  const inherited = Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !name.startsWith("GIT_") || name.startsWith("GIT_CONFIG_")
    )
  );

  return ({ args, codes = [0], input }) => {
    const result = runGit({
      args: [...CONFIG, ...args],
      cwd: dir,
      env: {
        ...inherited,

        // A broken `.git` must not hand the question to a repo around this one.
        GIT_CEILING_DIRECTORIES: path.dirname(dir),
        LC_ALL: "C",
      },
      ...(input === undefined ? {} : { input }),
    });

    if ("error" in result) {
      throw new DoctorError(result.error);
    }

    if (result.status === null || !codes.includes(result.status)) {
      throw new DoctorError(
        `git couldn't answer (${firstLine(result.stderr)})`
      );
    }

    return result.stdout;
  };
}

/**
 * Writes a path as a line of an ignore file that matches only itself.
 *
 * @returns The line, from that file's folder.
 */
function toLine({
  file,
  name,
}: {
  /** The ignore file. */
  file: string;

  /** The path, from the root. */
  name: string;
}): string {
  return `/${toPattern(path.posix.relative(path.posix.dirname(file), name))}`;
}

/**
 * Writes a path as a pattern that matches only itself.
 *
 * @param name - The path.
 * @returns The pattern.
 */
function toPattern(name: string): string {
  return name.replaceAll(PATTERN_CHARACTERS, String.raw`\$&`);
}

/**
 * Names the line a decision comes from.
 *
 * @param decision - The decision.
 * @returns The file and line.
 */
function toPlace({ file, line }: Decision): string {
  return `${file}:${line}`;
}

/**
 * Lends a new temporary folder, and removes it afterward.
 *
 * @param use - What to do with its absolute path, since git runs elsewhere.
 * @returns What `use` returns.
 * @throws {@link DoctorError} When there's nowhere to make it.
 */
function withScratch<T>(use: (scratch: string) => T): T {
  let scratch: string;

  try {
    scratch = path.resolve(mkdtempSync(path.join(tmpdir(), "jj-kit-doctor-")));
  } catch (error: unknown) {
    throw new DoctorError(
      `a temporary folder can't be made (${messageOf(error)})`
    );
  }

  try {
    return use(scratch);
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
}
