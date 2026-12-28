import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createRepo, type Repo } from "../test/repo.ts";
import { createStagedTree } from "./staged-tree.ts";

let repo: Repo;

describe("createStagedTree", () => {
  beforeEach(() => {
    repo = createRepo();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    repo.remove();
  });

  test("holds the staged copies, and leaves the repo as it was", () => {
    // Given - a file staged, changed again on disk, and one untracked
    repo.write({ filePath: "a.md", text: "staged\n" });
    repo.git("add", "a.md");
    repo.write({ filePath: "a.md", text: "unstaged\n" });
    repo.write({ filePath: "b.md", text: "untracked\n" });

    const before = repo.git("status", "--porcelain");

    // When - the tree is made, read and removed
    const tree = createStagedTree({ env: repo.env, root: repo.root });
    const text = readFileSync(path.join(tree.root, "a.md"), "utf8");
    const hasUntracked = existsSync(path.join(tree.root, "b.md"));

    tree.remove();

    // Then - it held the index, and the repo hasn't changed
    expect({
      after: repo.git("status", "--porcelain"),
      hasUntracked,
      isLeft: existsSync(tree.root),
      text,
    }).toEqual({
      after: before,
      hasUntracked: false,
      isLeft: false,
      text: "staged\n",
    });
  });

  test("holds a file outside a sparse checkout", () => {
    // Given - a tracked file with the skip-worktree bit, gone from disk
    repo.write({ filePath: "a.md", text: "text\n" });
    repo.git("add", "a.md");
    repo.git("update-index", "--skip-worktree", "a.md");
    rmSync(path.join(repo.root, "a.md"));

    // When - the tree is made
    const tree = createStagedTree({ env: repo.env, root: repo.root });
    const text = readFileSync(path.join(tree.root, "a.md"), "utf8");

    tree.remove();

    // Then - the file is there
    expect(text).toBe("text\n");
  });

  test("turns the file monitor off after the settings already passed", () => {
    // Given - an environment that already passes one setting
    const env = {
      ...repo.env,
      GIT_CONFIG_COUNT: "1",
      GIT_CONFIG_KEY_0: "core.fsmonitor",
      GIT_CONFIG_VALUE_0: "true",
    };

    // When - git reads both settings in the tree
    const tree = createStagedTree({ env, root: repo.root });

    const values = execFileSync(
      "git",
      ["config", "--get-all", "core.fsmonitor"],
      { cwd: tree.root, encoding: "utf8", env: tree.env }
    );

    tree.remove();

    // Then - the tree's comes last, which is the one git uses
    expect(values).toBe("true\nfalse\n");
  });

  test("removes the folder when git can't check the index out", () => {
    // Given - a broken index, and a temp folder of the test's own
    repo.write({ filePath: "broken", text: "not an index" });
    repo.write({ filePath: "temp/.keep", text: "" });

    const temp = path.join(repo.root, "temp");

    vi.stubEnv("TMPDIR", temp);

    // When - the tree is made
    const create = (): unknown =>
      createStagedTree({
        env: { ...repo.env, GIT_INDEX_FILE: path.join(repo.root, "broken") },
        root: repo.root,
      });

    // Then - it throws, with nothing left behind
    expect(create).toThrow("ls-files");
    expect(readdirSync(temp)).toEqual([".keep"]);
  });
});
