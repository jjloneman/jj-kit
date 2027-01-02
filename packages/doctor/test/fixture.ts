/*
 * Scratch repos for the tests, under the OS temp folder, from fabricated
 * files, and a fabricated list of the kit's releases.
 */

import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { IgnoresResult } from "../src/ignores.ts";
import type { ReleasedVersions, TagsResult } from "../src/tags.ts";

import { IGNORE_RULES } from "../src/ignore-rules.ts";
import { inspect, type PieceReport, type Report } from "../src/inspect.ts";
import { loadRepo } from "../src/repo.ts";
import { PROCESS_TIMEOUT_MS } from "./timeouts.ts";

/** How many hex digits a git commit's SHA-1 has. */
const SHA_LENGTH = 40;

/** The commit every fabricated piece's 0.1.0 is tagged at. */
export const OLD_SHA: string = "a".repeat(SHA_LENGTH);

/** The commit every fabricated piece's 0.2.0 is tagged at. */
export const NEW_SHA: string = "b".repeat(SHA_LENGTH);

/**
 * A release of the doctor newer than any it will reach.
 *
 * - The tests run the doctor at its real version, so a fabricated one within
 *   its reach, such as 0.2.0, fails the version PR that releases it.
 */
export const NEWER_DOCTOR = "999.0.0";

/** The pieces the tests release at 0.1.0 and 0.2.0, the doctor once more. */
const RELEASED_NAMES = [
  "@jjloneman/create-jj-kit",
  "@jjloneman/jj-kit-agents-conventions",
  "@jjloneman/jj-kit-agents-size",
  "@jjloneman/jj-kit-changesets-changelog",
  "@jjloneman/jj-kit-doctor",
  "@jjloneman/jj-kit-eslint-config",
  "@jjloneman/jj-kit-eslint-plugin",
  "@jjloneman/jj-kit-git-hooks",
  "@jjloneman/jj-kit-prettier-config",
  "@jjloneman/jj-kit-readme-badges",
  "@jjloneman/jj-kit-tsconfig",
  "@jjloneman/jj-kit-vitest-config",
  "@jjloneman/jj-kit-zsh-lint",
  "owner-approval",
  "pack-release",
  "pr-title",
  "require-changeset",
  "scorecard",
  "setup",
  "version-or-release",
];

/** The fabricated releases. */
export const RELEASED: ReleasedVersions = new Map(
  RELEASED_NAMES.map((name) => [
    name,
    new Map([
      ["0.1.0", OLD_SHA],
      ["0.2.0", NEW_SHA],
      ...(name === "@jjloneman/jj-kit-doctor"
        ? ([[NEWER_DOCTOR, NEW_SHA]] as const)
        : []),
    ]),
  ])
);

/** What git says of a repo when a test isn't about the ignore rules. */
const NO_IGNORES: IgnoresResult = { facts: [] };

/** The environment git runs in: this one's, with none of its variables. */
export const ENV: NodeJS.ProcessEnv = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))
  ),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

/** A `.gitignore` with every default rule. */
export const FULL_IGNORE: string = [
  ...IGNORE_RULES.map(({ name }) => name),
  "",
].join("\n");

/** Every scratch repo made so far. */
const MADE: string[] = [];

/**
 * Runs git in a scratch repo.
 *
 * @returns What it printed.
 */
export function git({
  args,
  cwd,
}: {
  /** The arguments after `git`. */
  args: string[];

  /** The repo. */
  cwd: string;
}): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: ENV,
    killSignal: "SIGKILL",
    timeout: PROCESS_TIMEOUT_MS,
  });
}

/**
 * Makes a scratch git repo, with every default ignore rule unless its files
 * hold a `.gitignore`.
 *
 * @param files - Its files' text, by path from its root.
 * @returns The root's absolute path.
 */
export function makeRepo(files: Record<string, string>): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), "jj-kit-doctor-")));

  MADE.push(dir);
  git({ args: ["init", "--quiet", "--template="], cwd: dir });

  for (const [file, text] of Object.entries({
    ".gitignore": FULL_IGNORE,
    ...files,
  })) {
    const target = path.join(dir, file);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }

  return dir;
}

/**
 * Picks one piece out of a report.
 *
 * @returns The piece's report.
 * @throws When the report has no such piece.
 */
export function pick({
  name,
  report,
}: {
  /** The piece's name. */
  name: string;

  /** The report. */
  report: Report;
}): PieceReport {
  const found = report.pieces.find((piece) => piece.name === name);

  if (found === undefined) {
    throw new Error(`no piece named ${name}`);
  }

  return found;
}

/** Removes every scratch repo made so far. */
export function removeRepos(): void {
  for (const dir of MADE.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
}

/**
 * Reports on a scratch repo.
 *
 * @returns The report.
 */
export function reportOn({
  files,
  ignores = NO_IGNORES,
  isPrivate = false,
  tags = { released: RELEASED },
}: {
  /** The repo's files. */
  files: Record<string, string>;

  /** What git says about the ignore rules. */
  ignores?: IgnoresResult;

  /** Whether it's private. */
  isPrivate?: boolean;

  /** The kit's releases. */
  tags?: TagsResult;
}): Report {
  return inspect({
    ignores,
    isPrivate,
    repo: loadRepo(makeRepo(files)),
    tags,
  });
}

/**
 * Builds a workflow whose steps run the given actions.
 *
 * @param uses - Each step's `uses:` value and comment, on lines 6 and on.
 * @returns The workflow's YAML.
 */
export function workflow(...uses: string[]): string {
  return [
    "on: push",
    "jobs:",
    "  a:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    ...uses.map((value) => `      - uses: ${value}`),
    "",
  ].join("\n");
}
