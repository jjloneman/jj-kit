/*
 * Runs the pre-commit command as a real git hook, from the source, the way
 * jj-kit's own `.githooks/pre-commit` does.
 *
 * - These cover what only git itself sets up: the temporary index behind
 *   `git commit -a` and `git commit -- <path>`.
 */
import { mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import type { Repo } from "../test/repo.ts";

import { createRepo } from "../test/repo.ts";

/** The command's source, which Node runs under type stripping. */
const PRE_COMMIT: string = path.resolve(import.meta.dirname, "pre-commit.ts");

/** jj-kit's own pre-commit hook, which finds the source beside it. */
const JJ_KIT_HOOK: string = path.resolve(
  import.meta.dirname,
  "../../../.githooks/pre-commit"
);

/** A file both tools fix. */
const MESSY = "let  x = 1\nalert(x)\n";

/** {@link MESSY} after both tools. */
const CLEAN = "const x = 1;\nalert(x);\n";

let repo: Repo;

beforeEach(() => {
  repo = createRepo();

  repo.write({
    filePath: ".githooks/pre-commit",
    isExecutable: true,
    text: `#!/bin/sh\nexec node "${PRE_COMMIT}"\n`,
  });

  repo.git("config", "core.hooksPath", ".githooks");
  repo.write({ filePath: "a.js", text: "" });
  repo.git("add", ".");
  repo.git("commit", "--quiet", "--no-verify", "--message=base");
});

afterEach(() => {
  repo.remove();
});

describe("jj-kit-pre-commit as a git hook", () => {
  test.each([
    { args: ["--all"], description: "git commit -a" },
    { args: ["--", "a.js"], description: "git commit -- <path>" },
    { args: ["--include", "--", "a.js"], description: "git commit -i <path>" },
  ])("commits the fix under $description", ({ args }) => {
    // Given - a messy change, unstaged
    repo.write({ filePath: "a.js", text: MESSY });

    // When - it's committed through the hook
    repo.git("commit", "--quiet", "--message=change", ...args);

    // Then - the commit holds the fix
    expect(repo.git("show", "HEAD:a.js")).toBe(CLEAN);
  });

  test("commits only the staged hunk of a partially staged file", () => {
    // Given - a messy staged copy, with an unstaged line after it
    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");
    repo.write({ filePath: "a.js", text: `${MESSY}// unstaged\n` });

    // When - it's committed through the hook
    repo.git("commit", "--quiet", "--message=change");

    // Then - the commit holds the fixed staged copy, and the disk keeps the
    // unstaged line
    expect({
      committed: repo.git("show", "HEAD:a.js"),
      disk: repo.read("a.js"),
    }).toEqual({ committed: CLEAN, disk: `${MESSY}// unstaged\n` });
  });

  test("finds the source from a copy of jj-kit's hook in .git/hooks", () => {
    // Given - jj-kit's own pre-commit hook linked into `.git/hooks`, and the
    // package's source where jj-kit keeps it
    repo.git("config", "--unset", "core.hooksPath");

    // `git init` makes `.git/hooks` only when its templates are installed.
    for (const folder of [
      ["packages", "git-hooks"],
      [".git", "hooks"],
    ]) {
      mkdirSync(path.join(repo.root, ...folder), { recursive: true });
    }

    symlinkSync(
      import.meta.dirname,
      path.join(repo.root, "packages", "git-hooks", "src")
    );

    symlinkSync(
      JJ_KIT_HOOK,
      path.join(repo.root, ".git", "hooks", "pre-commit")
    );

    repo.write({ filePath: "a.js", text: MESSY });
    repo.git("add", "a.js");

    // When - it's committed through the hook
    repo.git("commit", "--quiet", "--message=change");

    // Then - the commit holds the fix
    expect(repo.git("show", "HEAD:a.js")).toBe(CLEAN);
  });

  test("stops the commit on a lint error", () => {
    // Given - a staged `debugger`
    repo.write({ filePath: "a.js", text: "debugger;\n" });
    repo.git("add", "a.js");

    // When - it's committed through the hook
    // Then - git refuses it
    expect(() => repo.git("commit", "--quiet", "--message=change")).toThrow(
      "Command failed"
    );
  });
});
