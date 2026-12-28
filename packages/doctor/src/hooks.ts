import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

import type { GateState } from "./gates.ts";

import {
  type Dependency,
  findFiles,
  readText,
  type Repo,
  toSettings,
} from "./repo.ts";
import { hasReason, toReason } from "./skips.ts";
import { compareVersions, lowEnd } from "./version.ts";

/** A git hook file a repo keeps for one of the hooks package's commands. */
export type Hook = {
  /** The command the file runs. */
  command: string;

  /** The file's path from the root. */
  file: string;

  /** Whether the file passes git's arguments on to the command. */
  hasArgs: boolean;

  /** The first version of the package with the command, if not its first. */
  minimum?: string;

  /** The hook's name in the report and the skip list. */
  name: string;

  /** The `package.json` script the command runs, without which it fails. */
  script?: string;
};

/** What the command says about one hook. */
export type HookReport = {
  /** The hook's name, such as `hooks/commit-msg`. */
  name: string;

  /** What to do about it, in order, none when there's nothing to do. */
  next: string[];

  /** Why it's in this state, or `null` when it's in place. */
  reason: null | string;

  /** Whether the repo has a file git runs for it. */
  state: GateState;
};

/** What keeps git from running a hook file, and the steps that mend it. */
type Fault = {
  /** Whether the steps write the file anew, for the kit's command. */
  isRewritten: boolean;

  /** The steps, in order. */
  next: string[];

  /** What's wrong, after the file's name. */
  reason: string;
};

/** What the root's install lacks for a hook's command, and how to add it. */
type Need = {
  /** The step that adds it. */
  next: string;

  /** What the command needs. */
  what: string;
};

/** The package that ships the hooks' commands. */
export const HOOKS_PACKAGE = "@jjloneman/jj-kit-git-hooks";

/** Every hook, in the order git runs them, from a commit to its push. */
export const HOOKS: readonly Hook[] = [
  {
    command: "jj-kit-pre-commit",
    file: ".githooks/pre-commit",
    hasArgs: false,
    name: "hooks/pre-commit",
  },
  {
    command: "jj-kit-commit-msg",
    file: ".githooks/commit-msg",
    hasArgs: true,
    minimum: "0.5.0",
    name: "hooks/commit-msg",
  },
  {
    command: "jj-kit-pre-push",
    file: ".githooks/pre-push",
    hasArgs: true,
    name: "hooks/pre-push",
    script: "typecheck",
  },
];

/**
 * Judges whether the repo has a file git can run for each hook.
 *
 * - A hook applies only where the repo uses the package: one it lacks is
 *   already reported as missing or skipped.
 *
 * - A hand-written hook counts, since it may run the command through a script
 *   of its own; the package's row names it as one the kit may replace.
 *
 * @returns One report for each hook.
 */
export function reportHooks({
  repo,
  skips,
}: {
  /** The repo. */
  repo: Repo;

  /** Each listed name's reason as written. */
  skips: ReadonlyMap<string, unknown>;
}): HookReport[] {
  const scripts = toSettings(repo.manifests.get("package.json")?.scripts);

  const installs = repo.dependencies.get(HOOKS_PACKAGE);

  return HOOKS.map((hook): HookReport => {
    const { command, file, name, script } = hook;
    const skipped = skips.get(name);

    if (installs === undefined) {
      return {
        name,
        next: [],
        reason: `the repo doesn't use ${HOOKS_PACKAGE}`,
        state: "not-applicable",
      };
    }

    if (script !== undefined && !Object.hasOwn(scripts, script)) {
      return {
        name,
        next: [],
        reason: `no ${script} script for ${command} to run`,
        state: "not-applicable",
      };
    }

    const fault = findFault({ hook, repo });

    const need = findNeed({
      hook,
      installs: installs.filter(({ isRoot }) => isRoot),
      isNew: fault?.isRewritten === true,
      repo,
    });

    if (fault === undefined && need === undefined) {
      return { name, next: [], reason: null, state: "in-place" };
    }

    if (hasReason(skipped)) {
      return { name, next: [], reason: toReason(skipped), state: "skipped" };
    }

    const reasons = [
      fault === undefined
        ? `${file} runs ${command}`
        : `${file} ${fault.reason}`,
      ...(need === undefined ? [] : [`${command} needs ${need.what}`]),
    ];

    return {
      name,
      next: [
        ...(need === undefined ? [] : [need.next]),
        ...(fault?.next ?? []),
      ],
      reason: reasons.join(", and "),
      state: "to-fix",
    };
  });
}

/**
 * Finds what keeps git from running a hook's file.
 *
 * @returns The fault, or nothing when git runs the file.
 */
function findFault({
  hook,
  repo,
}: {
  /** The hook. */
  hook: Hook;

  /** The repo. */
  repo: Repo;
}): Fault | undefined {
  const { file } = hook;
  const { dir } = repo;
  const create = writeStep({ hook, repo });

  // A glob lists a link that leads nowhere too, which reads as no file at all.
  if (findFiles({ dir, patterns: [file] }).length === 0) {
    return { isRewritten: true, next: [create], reason: "is missing" };
  }

  const target = path.join(dir, file);

  if (!isFile(target)) {
    return {
      isRewritten: true,
      next: [`move ${file} out of the way`, create],
      reason: "isn't a file, or links to none",
    };
  }

  return isRunnable(target)
    ? undefined
    : {
        isRewritten: false,
        next: [`chmod +x ${file}`],
        reason: "isn't executable, so git skips it",
      };
}

/**
 * Finds what the root's install lacks for a hook's command, without which the
 * hook would stop git.
 *
 * - Only the root's own `package.json` counts, since git runs a hook there and
 *   `pnpm exec` finds no member's command.
 *
 * - A file the repo already has is asked for a newer version only when it names
 *   the command, and never for the package itself, since it may run the command
 *   from a member's folder.
 *
 * @returns The need, or nothing when the command would run.
 */
function findNeed({
  hook: { command, file, minimum },
  installs,
  isNew,
  repo: { dir },
}: {
  /** The hook. */
  hook: Hook;

  /** Where the root's `package.json` has the package, none when it doesn't. */
  installs: Dependency[];

  /** Whether the hook's steps write its file anew. */
  isNew: boolean;

  /** The repo. */
  repo: Repo;
}): Need | undefined {
  const wanted =
    minimum === undefined
      ? HOOKS_PACKAGE
      : `${HOOKS_PACKAGE} ${minimum} or later`;

  if (isNew && installs.length === 0) {
    return {
      next: `add ${wanted} to package.json, then install it`,
      what: `${wanted} in the root package.json`,
    };
  }

  const older = installs.find(({ spec }) => {
    const version = lowEnd(spec);

    return (
      minimum !== undefined &&
      version !== null &&
      compareVersions({ left: version, right: minimum }) < 0
    );
  });

  // The package's row already says when a file can't be read.
  const isRun =
    isNew || readText({ dir, file, problems: [] })?.includes(command) === true;

  return older === undefined || !isRun
    ? undefined
    : {
        next:
          `set ${HOOKS_PACKAGE} to ${String(minimum)} or later in ` +
          `${older.file}, then install it`,
        what: wanted,
      };
}

/**
 * Says whether a path is a file, through any link.
 *
 * @param target - The absolute path.
 * @returns Whether it is, so not for a folder, or a link that leads nowhere or
 *   back to itself.
 */
function isFile(target: string): boolean {
  try {
    return statSync(target).isFile();
  } catch {
    return false;
  }
}

/**
 * Says whether the current user may run a file, as git asks before a hook.
 *
 * @param target - The file's absolute path.
 * @returns Whether they may.
 */
function isRunnable(target: string): boolean {
  try {
    accessSync(target, constants.X_OK);

    return true;
  } catch {
    return false;
  }
}

/**
 * Writes the shell command that makes a hook's file.
 *
 * @returns The command, to run from the repo's root.
 */
function writeStep({
  hook: { command, file, hasArgs },
  repo,
}: {
  /** The hook. */
  hook: Hook;

  /** The repo. */
  repo: Repo;
}): string {
  const isWithoutEslint =
    command === "jj-kit-pre-commit" &&
    repo.dependencies.get("eslint")?.some(({ isRoot }) => isRoot) !== true;

  const line = [
    `exec pnpm exec ${command}`,
    ...(isWithoutEslint ? ["--no-eslint"] : []),
    ...(hasArgs ? ['"$@"'] : []),
  ].join(" ");

  return (
    `mkdir -p ${path.posix.dirname(file)} && ` +
    String.raw`printf '#!/bin/sh\n${line}\n' > ${file} && ` +
    `chmod +x ${file}`
  );
}
