import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { DEFAULT_COMBINED_BUDGET_BYTES } from "./nested.ts";
import { runAgentsSize } from "./run-agents-size.ts";

/** What one run returned and wrote. */
type Run = {
  /** The exit code. */
  code: number;

  /** Each line written to stderr. */
  stderr: string[];

  /** Each line written to stdout. */
  stdout: string[];
};

/** What a test's root budget check says when the root passes. */
const ROOT_PASSES = /^AGENTS\.md is \d+ bytes, \d+ under its budget\.$/u;

/**
 * The test process's environment without git's own variables, so a hook's
 * `GIT_DIR` or `GIT_INDEX_FILE` can't point git away from the scratch repo.
 * - It also drops `GITHUB_ACTIONS`, which CI sets and which would turn each
 *   failure into an annotation, except in the test that sets it itself.
 */
const GIT_ENV: NodeJS.ProcessEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !name.startsWith("GIT_") && name !== "GITHUB_ACTIONS"
  )
);

let folder: string;

/**
 * Words a chain's failure as the command does.
 *
 * @returns the message, without the command's prefix.
 */
function chainFailure({
  budget,
  file,
  total,
}: {
  /** The combined budget. */
  budget: number;

  /** The chain's lowest file, as named. */
  file: string;

  /** The chain's size in bytes. */
  total: number;
}): string {
  return (
    `${file} and the AGENTS.md files above it are ${total} bytes combined,` +
    ` at or over their ${budget}-byte combined budget, where Codex stops` +
    " reading: keep each rule to one line, and move procedures and" +
    " reasoning to other docs."
  );
}

/**
 * Runs git in the scratch folder.
 *
 * @param args - the arguments after `git`.
 */
function git(...args: string[]): void {
  execFileSync(
    "git",
    ["-c", "user.email=test@example.com", "-c", "user.name=Test", ...args],
    { cwd: folder, env: GIT_ENV, stdio: "ignore" }
  );
}

/**
 * Runs the command with `--nested` in the scratch folder.
 *
 * @returns its exit code and output.
 */
function run({
  argv = [],
  env = GIT_ENV,
}: {
  /** The command's arguments after `--nested`. */
  argv?: string[];

  /** The command's environment. */
  env?: NodeJS.ProcessEnv;
} = {}): Run {
  const stderr: string[] = [];
  const stdout: string[] = [];

  const code = runAgentsSize({
    argv: ["--nested", ...argv],
    cwd: folder,
    env,
    stderr: (line) => stderr.push(line),
    stdout: (line) => stdout.push(line),
  });

  return { code, stderr, stdout };
}

/**
 * Writes a file of a given size into the scratch folder, making its folders.
 */
function writeBytes({
  name,
  size,
}: {
  /** Its path, relative to the scratch folder. */
  name: string;

  /** Its size in bytes. */
  size: number;
}): void {
  mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
  writeFileSync(path.join(folder, name), "a".repeat(size));
}

describe("runAgentsSize --nested", () => {
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "agents-size-nested-"));
    git("init", "-q");
  });

  afterEach(() => {
    rmSync(folder, { force: true, recursive: true });
  });

  test("passes a repo with no nested files, naming the top", () => {
    // Given - a repo whose only AGENTS.md is at its top
    writeBytes({ name: "AGENTS.md", size: 100 });

    // When - it runs
    const result = run();

    // Then - it passes both checks, the chain being the top file alone
    expect(result).toStrictEqual({
      code: 0,
      stderr: [],
      stdout: [
        "AGENTS.md is 100 bytes, 24476 under its budget.",
        "The largest chain of AGENTS.md files, down to AGENTS.md, is 100" +
          " bytes, 32668 under its combined budget.",
      ],
    });
  });

  test("passes nested files under the combined budget, naming the largest", () => {
    // Given - three files in one chain, 180 bytes, and a smaller sibling
    writeBytes({ name: "AGENTS.md", size: 100 });
    writeBytes({ name: "a/AGENTS.md", size: 50 });
    writeBytes({ name: "a/b/AGENTS.md", size: 30 });
    writeBytes({ name: "c/AGENTS.md", size: 10 });

    // When - it runs with a 200-byte combined budget
    const result = run({ argv: ["--combined-budget", "200"] });

    // Then - it passes, naming the deepest chain
    expect(result).toStrictEqual({
      code: 0,
      stderr: [],
      stdout: [
        expect.stringMatching(ROOT_PASSES),
        "The largest chain of AGENTS.md files, down to a/b/AGENTS.md, is 180" +
          " bytes, 20 under its combined budget.",
      ],
    });
  });

  test("fails a chain that reaches the default combined budget", () => {
    // Given - a top file and a nested one that add up to exactly 32 KiB
    writeBytes({ name: "AGENTS.md", size: DEFAULT_COMBINED_BUDGET_BYTES / 2 });

    writeBytes({
      name: "a/AGENTS.md",
      size: DEFAULT_COMBINED_BUDGET_BYTES / 2,
    });

    // When - it runs with the default budgets
    const result = run();

    // Then - the nested file fails, while the top passes on its own
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        `jj-kit-agents-size: ${chainFailure({
          budget: DEFAULT_COMBINED_BUDGET_BYTES,
          file: "a/AGENTS.md",
          total: DEFAULT_COMBINED_BUDGET_BYTES,
        })}`,
      ],
      stdout: [expect.stringMatching(ROOT_PASSES)],
    });
  });

  test("adds up a chain across folders that hold no file", () => {
    // Given - a top file and one three folders down, with none between
    writeBytes({ name: "AGENTS.md", size: 100 });
    writeBytes({ name: "a/b/c/AGENTS.md", size: 100 });

    // When - it runs with a 200-byte combined budget
    const result = run({ argv: ["--combined-budget", "200"] });

    // Then - the deep file fails with both files' bytes
    expect(result.stderr).toStrictEqual([
      `jj-kit-agents-size: ${chainFailure({
        budget: 200,
        file: "a/b/c/AGENTS.md",
        total: 200,
      })}`,
    ]);
  });

  test("fails only the shallowest file of a chain that's over", () => {
    // Given - a large file with a small one below it, and a large sibling
    writeBytes({ name: "AGENTS.md", size: 10 });
    writeBytes({ name: "a/AGENTS.md", size: 200 });
    writeBytes({ name: "a/b/AGENTS.md", size: 5 });
    writeBytes({ name: "c/AGENTS.md", size: 195 });

    // When - it runs with a 200-byte combined budget
    const result = run({ argv: ["--combined-budget", "200"] });

    // Then - each shallowest file over the budget fails once, in path order
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        `jj-kit-agents-size: ${chainFailure({
          budget: 200,
          file: "a/AGENTS.md",
          total: 210,
        })}`,
        `jj-kit-agents-size: ${chainFailure({
          budget: 200,
          file: "c/AGENTS.md",
          total: 205,
        })}`,
      ],
      stdout: [expect.stringMatching(ROOT_PASSES)],
    });
  });

  test("holds the top file alone to the combined budget", () => {
    // Given - a top file under its own budget but over the combined one
    writeBytes({ name: "AGENTS.md", size: 150 });
    writeBytes({ name: "a/AGENTS.md", size: 1 });

    // When - it runs with a combined budget below the file's own
    const result = run({
      argv: ["--budget", "1000", "--combined-budget", "100"],
    });

    // Then - only the top fails, since every chain below it holds it
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        "jj-kit-agents-size: AGENTS.md is 150 bytes, at or over its 100-byte" +
          " combined budget, where Codex stops reading: keep each rule to one" +
          " line, and move procedures and reasoning to other docs.",
      ],
      stdout: ["AGENTS.md is 150 bytes, 850 under its budget."],
    });
  });

  test("fails a top file over both budgets once", () => {
    // Given - a top file over its own budget and the combined one
    writeBytes({ name: "AGENTS.md", size: 300 });

    // When - it runs with budgets below its size
    const result = run({
      argv: ["--budget", "100", "--combined-budget", "200"],
    });

    // Then - it fails on its own budget alone
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        "jj-kit-agents-size: AGENTS.md is 300 bytes, at or over its 100-byte" +
          " budget: keep each rule to one line, and move procedures and" +
          " reasoning to other docs.",
      ],
      stdout: [],
    });
  });

  test("still checks the nested files when the top fails its own budget", () => {
    // Given - a top file over its own budget, and a nested chain over too
    writeBytes({ name: "AGENTS.md", size: 150 });
    writeBytes({ name: "a/AGENTS.md", size: 100 });

    // When - it runs with a combined budget above the top file
    const result = run({
      argv: ["--budget", "100", "--combined-budget", "200"],
    });

    // Then - both fail
    expect(result.code).toBe(1);
    expect(result.stderr).toHaveLength(2);

    expect(result.stderr[1]).toBe(
      `jj-kit-agents-size: ${chainFailure({
        budget: 200,
        file: "a/AGENTS.md",
        total: 250,
      })}`
    );
  });

  test("skips ignored files, nested repos and deleted files", () => {
    // Given - large files that are ignored, in a nested repo, or deleted
    writeBytes({ name: "AGENTS.md", size: 10 });
    writeFileSync(path.join(folder, ".gitignore"), "ignored/\n");
    writeBytes({ name: "ignored/AGENTS.md", size: 500 });
    writeBytes({ name: "inner/AGENTS.md", size: 500 });

    execFileSync("git", ["init", "-q"], {
      cwd: path.join(folder, "inner"),
      env: GIT_ENV,
    });

    writeBytes({ name: "gone/AGENTS.md", size: 500 });
    writeBytes({ name: "folder/AGENTS.md/kept.txt", size: 500 });
    git("add", "gone/AGENTS.md");
    git("commit", "-qm", "add a file to delete");
    rmSync(path.join(folder, "gone"), { recursive: true });

    // When - it runs with a 100-byte combined budget
    const result = run({ argv: ["--combined-budget", "100"] });

    // Then - it passes, the top file being the only chain
    expect(result).toStrictEqual({
      code: 0,
      stderr: [],
      stdout: [
        expect.stringMatching(ROOT_PASSES),
        "The largest chain of AGENTS.md files, down to AGENTS.md, is 10" +
          " bytes, 90 under its combined budget.",
      ],
    });
  });

  test("skips a tracked file replaced by a folder", () => {
    // Given - a committed nested file, then a folder in its place
    writeBytes({ name: "AGENTS.md", size: 10 });
    writeBytes({ name: "a/AGENTS.md", size: 500 });
    git("add", "a/AGENTS.md");
    git("commit", "-qm", "add a nested file");
    rmSync(path.join(folder, "a", "AGENTS.md"));
    mkdirSync(path.join(folder, "a", "AGENTS.md"));

    // When - it runs with a 100-byte combined budget
    const result = run({ argv: ["--combined-budget", "100"] });

    // Then - it passes
    expect(result.code).toBe(0);
  });

  test.skipIf(process.getuid?.() === 0)(
    "fails a nested file it can't read",
    () => {
      // Given - a nested AGENTS.md no one may read
      writeBytes({ name: "AGENTS.md", size: 10 });
      writeBytes({ name: "a/AGENTS.md", size: 5 });
      chmodSync(path.join(folder, "a", "AGENTS.md"), 0o000);

      // When - it runs
      const result = run();

      // Then - it fails closed, naming the nested file
      expect(result.code).toBe(1);

      expect(result.stderr).toStrictEqual([
        expect.stringMatching(
          /^jj-kit-agents-size: a\/AGENTS\.md can't be read: EACCES/u
        ),
      ]);
    }
  );

  test("names nested files below the folder of an absolute top path", () => {
    // Given - a nested chain over the budget, and the top named absolutely
    const top = path.join(folder, "AGENTS.md");

    writeBytes({ name: "AGENTS.md", size: 100 });
    writeBytes({ name: "a/AGENTS.md", size: 100 });

    // When - it runs on the absolute path
    const result = run({ argv: ["--combined-budget", "200", top] });

    // Then - the failure names the nested file absolutely too
    expect(result.stderr).toStrictEqual([
      `jj-kit-agents-size: ${chainFailure({
        budget: 200,
        file: path.join(folder, "a", "AGENTS.md"),
        total: 200,
      })}`,
    ]);
  });

  test("annotates a chain's failure on the nested file under GitHub Actions", () => {
    // Given - a nested chain over the budget
    writeBytes({ name: "AGENTS.md", size: 100 });
    writeBytes({ name: "a/AGENTS.md", size: 100 });

    // When - it runs under GitHub Actions
    const result = run({
      argv: ["--combined-budget", "200"],
      env: { ...GIT_ENV, GITHUB_ACTIONS: "true" },
    });

    // Then - the annotation names the nested file
    expect(result.stdout[1]).toBe(
      `::error file=a/AGENTS.md::${chainFailure({
        budget: 200,
        file: "a/AGENTS.md",
        total: 200,
      })}`
    );
  });

  test.each([
    { description: "", env: GIT_ENV },
    {
      description: ", even with GIT_DIR set",
      env: { ...GIT_ENV, GIT_DIR: ".git" },
    },
    {
      description: ", even with a relative GIT_WORK_TREE",
      env: { ...GIT_ENV, GIT_DIR: ".git", GIT_WORK_TREE: "." },
    },
  ])("fails a top file below its repo's top$description", ({ env }) => {
    // Given - the top file given in a subfolder of the repo
    writeBytes({ name: "sub/AGENTS.md", size: 10 });

    // When - it runs on it
    const result = run({ argv: ["sub/AGENTS.md"], env });

    // Then - it fails, since the files above it would go uncounted
    expect(result.stderr).toStrictEqual([
      "jj-kit-agents-size: sub/AGENTS.md isn't at its repo's top (it's in" +
        " sub/), so --nested can't count the AGENTS.md files above it.",
    ]);
  });

  test.each([
    { description: "absolute", isRelative: false },
    { description: "relative to the working folder", isRelative: true },
  ])(
    "lists a bare repo's work tree given by $description GIT_DIR and GIT_WORK_TREE",
    ({ isRelative }) => {
      // Given - a bare repo whose work tree holds a chain over the budget
      const bare = path.join(folder, "dots.git");

      execFileSync("git", ["init", "-q", "--bare", bare], { env: GIT_ENV });
      writeBytes({ name: "home/AGENTS.md", size: 100 });
      writeBytes({ name: "home/a/AGENTS.md", size: 100 });

      // When - it runs with git pointed at them by its variables
      const result = run({
        argv: ["--combined-budget", "200", "home/AGENTS.md"],
        env: {
          ...GIT_ENV,
          GIT_DIR: isRelative ? "dots.git" : bare,
          GIT_WORK_TREE: isRelative ? "home" : path.join(folder, "home"),
        },
      });

      // Then - it finds the nested file in the work tree
      expect(result.stderr).toStrictEqual([
        `jj-kit-agents-size: ${chainFailure({
          budget: 200,
          file: "home/a/AGENTS.md",
          total: 200,
        })}`,
      ]);
    }
  );

  test("lists nested files with GIT_LITERAL_PATHSPECS set", () => {
    // Given - a nested chain over the budget
    writeBytes({ name: "AGENTS.md", size: 100 });
    writeBytes({ name: "a/AGENTS.md", size: 100 });

    // When - it runs with git told to read pathspecs literally
    const result = run({
      argv: ["--combined-budget", "200"],
      env: { ...GIT_ENV, GIT_LITERAL_PATHSPECS: "1" },
    });

    // Then - it still finds the nested file and fails its chain
    expect(result.stderr).toStrictEqual([
      `jj-kit-agents-size: ${chainFailure({
        budget: 200,
        file: "a/AGENTS.md",
        total: 200,
      })}`,
    ]);
  });

  test("fails outside a git repo with git's message", () => {
    // Given - an AGENTS.md in a folder with no repo
    rmSync(path.join(folder, ".git"), { recursive: true });
    writeBytes({ name: "AGENTS.md", size: 10 });

    // When - it runs, with no repo above the scratch folder either
    const result = run({
      env: { ...GIT_ENV, GIT_CEILING_DIRECTORIES: tmpdir() },
    });

    // Then - the top passes, and the listing fails with git's reason
    expect(result.code).toBe(1);
    expect(result.stdout).toStrictEqual([expect.stringMatching(ROOT_PASSES)]);

    expect(result.stderr).toStrictEqual([
      expect.stringContaining(
        "jj-kit-agents-size: --nested can't list the AGENTS.md files below" +
          " AGENTS.md: fatal: not a git repository"
      ),
    ]);
  });

  test("fails when git isn't on PATH", () => {
    // Given - an AGENTS.md, and a PATH holding no git
    writeBytes({ name: "AGENTS.md", size: 10 });

    // When - it runs with that PATH
    const result = run({ env: { PATH: folder } });

    // Then - it says git isn't on PATH
    expect(result.stderr).toStrictEqual([
      "jj-kit-agents-size: --nested can't list the AGENTS.md files below" +
        " AGENTS.md: git isn't on PATH",
    ]);
  });
});
