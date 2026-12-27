/*
 * Runs the `prepare` line the README gives in real clones, and holds its
 * other copies to it.
 *
 * - The Claude desktop app turns `extensions.worktreeConfig` on and sets a
 *   worktree's own `core.hooksPath` to the main checkout's `.githooks`, as a
 *   full path; the tests set a worktree up the same way.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { createRepo, type Repo } from "../test/repo.ts";

/** The repo's root, three folders above this one. */
const ROOT = path.resolve(import.meta.dirname, "../../..");

/** A Markdown file's `package.json` example that sets `prepare`. */
const PREPARE_EXAMPLE = /```json\n(?<json>[^`]*"prepare"[^`]*)```/u;

/**
 * Reads `prepare` from a Markdown file's `package.json` example.
 *
 * @param file - the file's path from the repo's root.
 * @returns the script, or `undefined` when there's no example.
 */
function readExample(file: string): string | undefined {
  const example = PREPARE_EXAMPLE.exec(readRepoFile(file))?.groups?.json;

  return readPrepare(example ?? "{}");
}

/**
 * Reads `prepare` from a `package.json`'s text.
 *
 * @param json - the text.
 * @returns the script, or `undefined` when there's none.
 */
function readPrepare(json: string): string | undefined {
  const { scripts } = JSON.parse(json) as { scripts?: { prepare?: string } };

  return scripts?.prepare;
}

/**
 * Reads a file from the repo's root.
 *
 * @param file - the file's path from there.
 * @returns its text.
 */
function readRepoFile(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

/** The line the README tells a repo to put in `prepare`. */
const PREPARE = readExample("packages/git-hooks/README.md") ?? "exit 1";

describe("the prepare line", () => {
  let folder: string;
  let repo: Repo;
  let worktree: string;

  beforeEach(() => {
    repo = createRepo(false);
    folder = realpathSync(mkdtempSync(path.join(tmpdir(), "jj-kit-prepare-")));
    worktree = path.join(folder, "worktree");
    repo.git("worktree", "add", "--quiet", "-b", "linked", worktree);
  });

  afterEach(() => {
    repo.remove();
    rmSync(folder, { force: true, recursive: true });
  });

  /**
   * Runs the line in a shell, as pnpm does, throwing when it fails.
   *
   * @param cwd - the folder to run it in.
   */
  function prepare(cwd: string): void {
    execFileSync("sh", ["-c", PREPARE], { cwd, env: repo.env, stdio: "pipe" });
  }

  /**
   * Finds the hooks folder git uses in a checkout.
   *
   * @param checkout - the checkout's path.
   * @returns the folder's absolute path.
   */
  function hooksFolder(checkout: string): string {
    return path.resolve(
      checkout,
      repo.git("-C", checkout, "rev-parse", "--git-path", "hooks").trim()
    );
  }

  /** Points the worktree at the main checkout's hooks, as the app does. */
  function pointAtMainCheckout(): void {
    const mainHooks = path.join(repo.root, ".githooks");

    repo.git("config", "extensions.worktreeConfig", "true");

    repo.git(
      "-C",
      worktree,
      "config",
      "--worktree",
      "core.hooksPath",
      mainHooks
    );
  }

  test("points a worktree the desktop app made at its own hooks", () => {
    // Given - a worktree whose own config names the main checkout's hooks
    pointAtMainCheckout();

    // When - its install runs the line
    prepare(worktree);

    // Then - each checkout uses its own hooks
    expect({
      main: hooksFolder(repo.root),
      worktree: hooksFolder(worktree),
    }).toEqual({
      main: path.join(repo.root, ".githooks"),
      worktree: path.join(worktree, ".githooks"),
    });
  });

  test("sets the worktree's own value while the clone's config is locked", () => {
    // Given - the app's worktree, and another install writing the shared config
    pointAtMainCheckout();
    repo.write({ filePath: ".git/config.lock", text: "" });

    // When - the line runs in the worktree
    prepare(worktree);

    // Then - the worktree uses its own hooks
    expect(hooksFolder(worktree)).toBe(path.join(worktree, ".githooks"));
  });

  test("covers every checkout without turning worktree config on", () => {
    // Given - a clone with a linked worktree, and worktree config off

    // When - the line runs in the linked worktree alone
    prepare(worktree);

    // Then - both use their own hooks, and worktree config is still off
    expect({
      isWorktreeConfigSet: repo
        .git("config", "--local", "--list")
        .includes("extensions.worktreeconfig"),
      main: hooksFolder(repo.root),
      worktree: hooksFolder(worktree),
    }).toEqual({
      isWorktreeConfigSet: false,
      main: path.join(repo.root, ".githooks"),
      worktree: path.join(worktree, ".githooks"),
    });
  });

  test("keeps a bare clone's worktree working", () => {
    // Given - a bare clone with a linked worktree
    const bare = path.join(folder, "bare.git");
    const linked = path.join(folder, "bare-worktree");

    repo.git("clone", "--quiet", "--bare", repo.root, bare);
    repo.git("-C", bare, "worktree", "add", "--quiet", linked, "main");

    // When - the line runs in it
    prepare(linked);

    // Then - git still sees a work tree there, with its own hooks
    expect({
      hooks: hooksFolder(linked),
      status: repo.git("-C", linked, "status", "--short"),
    }).toEqual({ hooks: path.join(linked, ".githooks"), status: "" });
  });

  test("doesn't fail an install outside a git repo", () => {
    // Given - a folder in no git repo

    // When - the line runs there

    // Then - it exits 0
    expect(() => {
      prepare(folder);
    }).not.toThrow();
  });

  test("is the same in consuming.md and jj-kit's own package.json", () => {
    // Given - the two other files that hold the line

    // When - reading it from each
    const lines = {
      consuming: readExample("docs/references/consuming.md"),
      own: readPrepare(readRepoFile("package.json")),
    };

    // Then - they match the README's
    expect(lines).toEqual({ consuming: PREPARE, own: PREPARE });
  });
});
