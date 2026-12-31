import type { PieceReport } from "./inspect.ts";

import { type Repo, type Settings, toSettings } from "./repo.ts";
import { readScript } from "./script.ts";
import { hasReason, toReason } from "./skips.ts";

/** A kit tool the repo's `check` script runs, once the repo uses its piece. */
export type Gate = {
  /** The command to add when no script of the repo's runs it. */
  command: string;

  /**
   * Says whether a command is the gate.
   *
   * @param words - The command's words.
   * @returns Whether it is.
   */
  isRunBy: (words: string[]) => boolean;

  /** The gate's name in the report and the skip list. */
  name: string;

  /** The piece that brings it, by the name the report prints. */
  piece: string;

  /** What the script must run, as the report prints it. */
  runs: string;
};

/** What the command says about one gate. */
export type GateReport = {
  /** The gate's name, such as `check/lint`. */
  name: string;

  /** What to do about it, none when there's nothing to do. */
  next: string[];

  /** Why it's in this state, or `null` when it's in place. */
  reason: null | string;

  /** Whether the `check` script runs it. */
  state: GateState;
};

/** Whether a repo's `check` script runs a gate. */
export type GateState = "in-place" | "not-applicable" | "skipped" | "to-fix";

/** The script that runs every gate. */
const CHECK = "check";

/** The flags that turn coverage on. */
const COVERAGE_ON = [
  "--coverage",
  "--coverage.enabled",
  "--coverage.enabled=true",
  "--coverage=true",
];

/** The flags that turn coverage off again. */
const COVERAGE_OFF = [
  "--coverage.enabled=false",
  "--coverage=false",
  "--no-coverage",
];

/** A script name `pnpm <name>` takes as it is, with no quotes. */
const CALLABLE = /^\w[\w:.-]*$/u;

/** Every gate, in the order the report prints them. */
export const GATES: readonly Gate[] = [
  {
    command: "eslint .",
    isRunBy: ([program]) => program === "eslint",
    name: "check/lint",
    piece: "@jjloneman/jj-kit-eslint-config",
    runs: "eslint",
  },
  {
    command: "tsc",
    isRunBy: ([program]) => program === "tsc",
    name: "check/typecheck",
    piece: "@jjloneman/jj-kit-tsconfig",
    runs: "tsc",
  },
  {
    command: "vitest run --coverage",
    isRunBy: ([program, ...args]) => program === "vitest" && hasCoverage(args),
    name: "check/coverage",
    piece: "@jjloneman/jj-kit-vitest-config",
    runs: "vitest --coverage",
  },
  {
    command: "prettier --write .",
    isRunBy: ([program]) => program === "prettier",
    name: "check/format",
    piece: "@jjloneman/jj-kit-prettier-config",
    runs: "prettier",
  },
  {
    command: "jj-kit-agents-conventions",
    isRunBy: ([program]) => program === "jj-kit-agents-conventions",
    name: "check/agents-conventions",
    piece: "@jjloneman/jj-kit-agents-conventions",
    runs: "jj-kit-agents-conventions",
  },
  {
    command: "jj-kit-agents-size",
    isRunBy: ([program]) => program === "jj-kit-agents-size",
    name: "check/agents-size",
    piece: "@jjloneman/jj-kit-agents-size",
    runs: "jj-kit-agents-size",
  },
  {
    command: "jj-kit-readme-badges README.md",
    isRunBy: ([program]) => program === "jj-kit-readme-badges",
    name: "check/badges",
    piece: "@jjloneman/jj-kit-readme-badges",
    runs: "jj-kit-readme-badges",
  },
  {
    command: "jj-kit-zsh-lint",
    isRunBy: ([program]) => program === "jj-kit-zsh-lint",
    name: "check/zsh-lint",
    piece: "@jjloneman/jj-kit-zsh-lint",
    runs: "jj-kit-zsh-lint",
  },
];

/**
 * Judges whether the repo's `check` script runs each gate.
 *
 * - A gate applies only where the repo uses its piece: a piece it lacks is
 *   already reported as missing or skipped.
 *
 * @returns One report for each gate.
 */
export function reportGates({
  pieces,
  repo,
  skips,
}: {
  /** Every piece's report. */
  pieces: PieceReport[];

  /** The repo. */
  repo: Repo;

  /** Each listed name's reason as written. */
  skips: ReadonlyMap<string, unknown>;
}): GateReport[] {
  const scripts = toSettings(repo.manifests.get("package.json")?.scripts);
  const hasCheck = Object.hasOwn(scripts, CHECK);
  const { commands, unread } = readScript({ name: CHECK, scripts });

  const used = pieces
    .filter(({ state }) => state === "in-use" || state === "outdated")
    .map(({ name }) => name);

  return GATES.map((gate): GateReport => {
    const { isRunBy, name, piece, runs } = gate;
    const skipped = skips.get(name);

    if (!used.includes(piece)) {
      return {
        name,
        next: [],
        reason: `the repo doesn't use ${piece}`,
        state: "not-applicable",
      };
    }

    if (commands.some((words) => isRunBy(words))) {
      return { name, next: [], reason: null, state: "in-place" };
    }

    if (hasReason(skipped)) {
      return { name, next: [], reason: toReason(skipped), state: "skipped" };
    }

    const step = findStep({ gate, scripts });

    if (!hasCheck) {
      return {
        name,
        next: [
          `add a ${CHECK} script to the root package.json, running ${step}`,
        ],
        reason: `there's no ${CHECK} script to run ${runs}`,
        state: "to-fix",
      };
    }

    const blind =
      unread.length === 0
        ? ""
        : `, and part of it can't be followed: ${[...new Set(unread)].join(", ")}`;

    // A script that can't be read stays so, whatever is added to its end.
    const next = unread.includes(CHECK)
      ? `write package.json's ${CHECK} script as plain commands joined by &&, ` +
        `with no cd or other shell command, ${step} among them`
      : `add && ${step} to package.json's ${CHECK} script`;

    return {
      name,
      next: [next],
      reason: `the ${CHECK} script isn't seen to run ${runs}${blind}`,
      state: "to-fix",
    };
  });
}

/**
 * Finds what to add to the `check` script for a gate.
 *
 * - It leaves out a script that watches, which would never end, and one with a
 *   part this can't follow, which could.
 *
 * - It writes `pnpm run`, since `pnpm ci`, for one, runs pnpm's own command.
 *
 * @returns The repo's script that runs the gate and the least beside it, as
 *   `pnpm run <script>`, or with none the gate's own command.
 */
function findStep({
  gate: { command, isRunBy },
  scripts,
}: {
  /** The gate. */
  gate: Gate;

  /** The repo's scripts. */
  scripts: Settings;
}): string {
  const [best] = Object.keys(scripts)
    .filter((name) => CALLABLE.test(name))
    .map((name) => ({ name, reading: readScript({ name, scripts }) }))
    .filter(
      ({ reading }) =>
        reading.unread.length === 0 &&
        reading.commands.some((words) => isRunBy(words)) &&
        !reading.commands.some((words) => isWatching(words)) &&
        !reading.scripts.includes(CHECK)
    )
    .sort(
      (left, right) =>
        left.reading.commands.length - right.reading.commands.length ||
        left.name.localeCompare(right.name)
    );

  return best === undefined ? command : `pnpm run ${best.name}`;
}

/**
 * Says whether Vitest's arguments turn coverage on.
 *
 * - Vitest reads no flag after `--`, and takes a value after a space too, as
 *   `--coverage false`.
 *
 * @param args - The arguments.
 * @returns Whether they do, and none turns it off.
 */
function hasCoverage(args: string[]): boolean {
  const end = args.indexOf("--");
  const flags = end === -1 ? args : args.slice(0, end);

  return (
    flags.some((flag) => COVERAGE_ON.includes(flag)) &&
    !flags.some(
      (flag, index) =>
        COVERAGE_OFF.includes(flag) ||
        (COVERAGE_ON.includes(flag) && flags[index + 1] === "false")
    )
  );
}

/**
 * Says whether a command may wait for changes instead of ending.
 *
 * - Prettier's `-w` writes instead.
 *
 * - Vitest watches in a terminal unless it's told to run once.
 *
 * @param words - The command's words.
 * @returns Whether it may.
 */
function isWatching(words: string[]): boolean {
  return (
    words.some((word) => word.startsWith("--watch")) ||
    (words.includes("-w") && words[0] !== "prettier") ||
    (words[0] === "vitest" &&
      !words.includes("run") &&
      !words.includes("--run"))
  );
}
