/*
 * Scratch repos for the tests, under the OS temp folder, from fabricated
 * files, and a fabricated list of the kit's releases.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { ReleasedVersions, TagsResult } from "../src/tags.ts";

import { inspect, type PieceReport, type Report } from "../src/inspect.ts";
import { loadRepo } from "../src/repo.ts";

/** How many hex digits a git commit's SHA-1 has. */
const SHA_LENGTH = 40;

/** The commit every fabricated piece's 0.1.0 is tagged at. */
export const OLD_SHA: string = "a".repeat(SHA_LENGTH);

/** The commit every fabricated piece's 0.2.0 is tagged at. */
export const NEW_SHA: string = "b".repeat(SHA_LENGTH);

/** The pieces the tests release, each at 0.1.0 and then 0.2.0. */
const RELEASED_NAMES = [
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
    ]),
  ])
);

/** Every scratch repo made so far. */
const MADE: string[] = [];

/**
 * Makes a scratch repo, with a `.git` folder.
 *
 * @param files - Its files' text, by path from its root.
 * @returns The root's absolute path.
 */
export function makeRepo(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "jj-kit-doctor-"));

  MADE.push(dir);
  mkdirSync(path.join(dir, ".git"));

  for (const [file, text] of Object.entries(files)) {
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
  isPrivate = false,
  tags = { released: RELEASED },
}: {
  /** The repo's files. */
  files: Record<string, string>;

  /** Whether it's private. */
  isPrivate?: boolean;

  /** The kit's releases. */
  tags?: TagsResult;
}): Report {
  return inspect({ isPrivate, repo: loadRepo(makeRepo(files)), tags });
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
