import type { TagsResult } from "@jjloneman/jj-kit-doctor";

import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Answers } from "../src/answers.ts";
import type { NewRepo } from "../src/files/repo.ts";

import {
  type CommandResult,
  makeRunCommand,
  type RunCommand,
} from "../src/command.ts";
import { LOCKFILE } from "../src/folder.ts";
import { listPieces, pickVersions } from "../src/kit-versions.ts";
import { type CreateOptions, runCreate } from "../src/run-create.ts";
import { ENV, installOffline } from "./install.ts";

/** The answers that take the most of the kit. */
export const EVERYTHING: Answers = {
  hasCode: true,
  isPublic: true,
  isPublished: true,
};

/** Each kind of repo, with its flags. */
export const KINDS: {
  /** What the flags mean. */
  answers: Answers;

  /** The flags, which name the row. */
  description: string;
}[] = [
  { answers: EVERYTHING, description: "--public --code --npm" },

  {
    answers: { hasCode: true, isPublic: true, isPublished: false },
    description: "--public --code --no-npm",
  },

  {
    answers: { hasCode: false, isPublic: true, isPublished: false },
    description: "--public --no-code --no-npm",
  },

  {
    answers: { hasCode: true, isPublic: false, isPublished: true },
    description: "--private --code --npm",
  },

  {
    answers: { hasCode: true, isPublic: false, isPublished: false },
    description: "--private --code --no-npm",
  },

  {
    answers: { hasCode: false, isPublic: false, isPublished: false },
    description: "--private --no-code --no-npm",
  },
];

/** A made-up commit, which every made-up release names. */
export const SHA: string = "0123456789".repeat(4);

/** Every piece's releases, two each, so the newer one has to be picked. */
export const TAGS: Extract<TagsResult, { released: unknown }> = {
  released: new Map(
    listPieces(EVERYTHING).map((name) => [
      name,
      new Map([
        ["0.10.0", SHA],
        ["0.9.0", "f".repeat(40)],
      ]),
    ])
  ),
};

/** What a run printed, and how it ended. */
export type Outcome = {
  /** Its exit code. */
  code: number;

  /** What it printed to standard error. */
  stderr: string;

  /** What it printed to standard output. */
  stdout: string;
};

/** Runs commands for real, in the tests' own environment. */
export const RUN: RunCommand = makeRunCommand(ENV);

/**
 * Runs the command with captured output and made-up releases.
 *
 * @param options - Its arguments and folder, and anything else that differs.
 * @returns What it printed, and its exit code.
 */
export async function create(
  options: Partial<CreateOptions> & Pick<CreateOptions, "argv" | "cwd">
): Promise<Outcome> {
  const outcome: Outcome = { code: -1, stderr: "", stdout: "" };

  outcome.code = await runCreate({
    ask: undefined,
    readTags: () => TAGS,
    run: skipPnpm(RUN),
    stderr: (text) => {
      outcome.stderr += text;
    },
    stdout: (text) => {
      outcome.stdout += text;
    },
    year: 2027,
    ...options,
  });

  return outcome;
}

/**
 * Describes a new repo named `demo`.
 *
 * @param answers - What kind it is.
 * @returns The repo.
 */
export function makeRepo(answers: Answers): NewRepo {
  return {
    answers,
    kit: pickVersions({ answers, released: TAGS.released }),
    packageName: "demo",
    repoName: "demo",
    year: 2027,
  };
}

/**
 * Makes a temp folder.
 *
 * @returns Its real path, and the function that removes it.
 */
export function makeTemp(): {
  /** The folder. */
  cwd: string;

  /** Removes it. */
  remove: () => void;
} {
  const cwd = realpathSync(mkdtempSync(path.join(tmpdir(), "jj-kit-create-")));

  return {
    cwd,
    remove: () => {
      rmSync(cwd, { force: true, recursive: true });
    },
  };
}

/**
 * Runs `pnpm install` offline, and everything else for real.
 *
 * @param options - The command.
 * @returns What it printed.
 */
export function runOffline(options: Parameters<RunCommand>[0]): CommandResult {
  if (options.command === "pnpm" && options.args[0] === "install") {
    installOffline(options.cwd);
    writeLockfile(options.cwd);

    return RUN({ ...options, args: ["prepare"] });
  }

  return RUN(options);
}

/**
 * Lets every `pnpm` command pass without running it, but for the lockfile an
 * install leaves.
 *
 * @param run - Runs everything else.
 * @returns The function that runs commands.
 */
export function skipPnpm(run: RunCommand): RunCommand {
  return (options) => {
    if (options.command !== "pnpm") {
      return run(options);
    }

    if (options.args[0] === "install") {
      writeLockfile(options.cwd);
    }

    return { status: 0, stderr: "", stdout: "" };
  };
}

/**
 * Writes a lockfile that locks nothing.
 *
 * @param dir - The repo.
 */
function writeLockfile(dir: string): void {
  writeFileSync(path.join(dir, LOCKFILE), 'lockfileVersion: "9.0"\n');
}
