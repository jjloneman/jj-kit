/*
 * Runs the commit-msg command as a real git hook, from the source, through
 * jj-kit's own `.githooks/commit-msg`.
 *
 * - Its exemptions depend on what git writes and when it runs the hook, so
 *   git makes each commit here.
 */

import { accessSync, constants } from "node:fs";
import path from "node:path";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  type MockInstance,
  test,
  vi,
} from "vitest";

import { createRepo, type Repo } from "../test/repo.ts";
import { runCommitMsg } from "./run-commit-msg.ts";

/** The folder of jj-kit's own hooks, which find the source beside them. */
const JJ_KIT_HOOKS: string = path.resolve(
  import.meta.dirname,
  "../../../.githooks"
);

/** A message that passes. */
const GOOD = "feat(api): ✨ add a route";

let repo: Repo;

/** Removes the repo. */
function closeRepo(): void {
  repo.remove();
}

/**
 * Reads the last commit's subject.
 *
 * @returns the subject.
 */
function lastSubject(): string {
  return repo.git("log", "--max-count=1", "--format=%s").trimEnd();
}

/**
 * Makes two branches that change one line, so joining them conflicts, and
 * turns on the hook.
 *
 * - `other`'s commit has a message the hook would refuse.
 */
function makeConflict(): void {
  stage("base\n");
  repo.git("commit", "--quiet", "--message=Base");
  repo.git("switch", "--quiet", "--create", "other");
  stage("other\n");
  repo.git("commit", "--quiet", "--message=Other side");
  repo.git("switch", "--quiet", "main");
  stage("main\n");
  repo.git("commit", "--quiet", "--message=Main side");
  useHook();
}

/** Creates a repo whose commits open no editor. */
function openRepo(): void {
  repo = createRepo(false);
  repo.git("config", "core.editor", "true");
}

/**
 * Stages a new version of a file.
 *
 * @param text - the file's new text.
 */
function stage(text: string): void {
  repo.write({ filePath: "a.txt", text });
  repo.git("add", "a.txt");
}

/** Turns on jj-kit's commit-msg hook alone, without its pre-commit one. */
function useHook(): void {
  repo.write({
    filePath: ".git/kit-hooks/commit-msg",
    isExecutable: true,
    text: `#!/bin/sh\nexec "${JJ_KIT_HOOKS}/commit-msg" "$@"\n`,
  });

  repo.git("config", "core.hooksPath", ".git/kit-hooks");
}

describe("jj-kit-commit-msg as a git hook", () => {
  beforeEach(openRepo);
  afterEach(closeRepo);

  test("is executable, or git would skip it", () => {
    // Given - jj-kit's own hook
    const hook = path.join(JJ_KIT_HOOKS, "commit-msg");

    // When/Then - it can be run
    expect(() => {
      accessSync(hook, constants.X_OK);
    }).not.toThrow();
  });

  test("commits a message that follows the convention", () => {
    // Given - a staged change
    useHook();
    stage("one\n");

    // When - committing it with a body and a trailer
    repo.git("commit", "--quiet", `--message=${GOOD}\n\n- one\n\nRefs: #12`);

    // Then - the commit is made
    expect(lastSubject()).toBe(GOOD);
  });

  test("stops a commit and says what to write", () => {
    // Given - a staged change
    useHook();
    stage("one\n");

    // When/Then - git refuses the message, with each problem
    expect(() =>
      repo.git("commit", "--quiet", "--message=feat(api): 🧰 add a route")
    ).toThrow("jj-kit-commit-msg: - feat takes ✨, not 🧰");

    expect(repo.read(".git/COMMIT_EDITMSG")).toContain("🧰 add a route");
  });

  test("reads a message from an editor, with a diff under it", () => {
    // Given - an editor that writes the message above what git put there
    useHook();
    stage("one\n");

    repo.write({
      filePath: ".git/editor.sh",
      isExecutable: true,
      text: `#!/bin/sh\nprintf '%s\\n' '${GOOD}' | cat - "$1" > "$1.new"\nmv "$1.new" "$1"\n`,
    });

    repo.git("config", "core.editor", `${repo.root}/.git/editor.sh`);

    // When - committing with the diff shown
    repo.git("commit", "--quiet", "--verbose");

    // Then - the diff and git's comments aren't read as a body
    expect(repo.git("log", "--max-count=1", "--format=%B").trim()).toBe(GOOD);
  });

  test("commits a refused message again without its diff", () => {
    // Given - a message refused with the diff shown
    useHook();
    stage("one\n");

    repo.write({
      filePath: ".git/editor.sh",
      isExecutable: true,
      text: `#!/bin/sh\nprintf 'Add a route\\n' | cat - "$1" > "$1.new"\nmv "$1.new" "$1"\n`,
    });

    repo.git("config", "core.editor", `${repo.root}/.git/editor.sh`);
    expect(() => repo.git("commit", "--verbose")).toThrow("can't be committed");

    // When - fixing it with the options the hook names
    repo.write({
      filePath: ".git/editor.sh",
      isExecutable: true,
      text: `#!/bin/sh\nsed 's/^Add a route$/${GOOD}/' "$1" > "$1.new"\nmv "$1.new" "$1"\n`,
    });

    repo.git(
      "commit",
      "--quiet",
      "-v",
      "-e",
      "-F",
      `${repo.root}/.git/COMMIT_EDITMSG`
    );

    // Then - the commit holds the message alone
    expect(repo.git("log", "--max-count=1", "--format=%B").trim()).toBe(GOOD);
  });

  test("lets a fixup through", () => {
    // Given - a staged change
    useHook();
    stage("one\n");

    // When - committing it as a fixup
    repo.git("commit", "--quiet", "--fixup=HEAD");

    // Then - the commit is made
    expect(lastSubject()).toBe("fixup! init");
  });

  test("lets a merge through, and an amended one", () => {
    // Given - two branches that conflict
    makeConflict();

    // When - merging one with a message of the user's, then amending it
    repo.git(
      "merge",
      "--quiet",
      "--strategy=ours",
      "--message=Join them",
      "other"
    );

    const merged = lastSubject();

    repo.git("reset", "--quiet", "--hard", "HEAD^");
    repo.git("merge", "--quiet", "--strategy=ours", "--no-edit", "other");
    repo.git("commit", "--quiet", "--amend", "--no-edit");

    // Then - both are made
    expect(merged).toBe("Join them");
    expect(lastSubject()).toBe("Merge branch 'other'");
  });

  test("lets a merge through a setting it can't read", () => {
    // Given - two branches, and a setting of the wrong shape
    makeConflict();

    repo.write({
      filePath: "package.json",
      text: '{ "jj-kit": { "commits": { "scopes": "api" } } }',
    });

    // When - merging one with a message of the user's
    repo.git(
      "merge",
      "--quiet",
      "--strategy=ours",
      "--message=Join them",
      "other"
    );

    // Then - the merge is made
    expect(lastSubject()).toBe("Join them");
  });

  test("lets a cherry-pick finish after a conflict", () => {
    // Given - a cherry-pick stopped by a conflict
    makeConflict();
    expect(() => repo.git("cherry-pick", "other")).toThrow("Command failed");
    stage("both\n");

    // When - finishing it
    repo.git("cherry-pick", "--continue");

    // Then - it keeps the older commit's message
    expect(lastSubject()).toBe("Other side");
  });

  test("lets a revert finish after a conflict", () => {
    // Given - a revert stopped by a conflict, its message rewritten
    makeConflict();
    stage("later\n");
    repo.git("commit", "--quiet", `--message=${GOOD}`);
    expect(() => repo.git("revert", "HEAD^")).toThrow("Command failed");
    stage("reverted\n");

    // When - finishing it
    repo.git("commit", "--quiet", "--message=Undo the main side");

    // Then - the commit is made
    expect(lastSubject()).toBe("Undo the main side");
  });
});

describe("runCommitMsg", () => {
  beforeEach(openRepo);
  afterEach(closeRepo);

  let stderr: MockInstance<typeof process.stderr.write>;

  beforeEach(() => {
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * Checks a message in the scratch repo.
   *
   * @param text - the message file's text.
   * @returns the exit code.
   */
  function check(text: string): number {
    repo.write({ filePath: ".git/COMMIT_EDITMSG", text });

    return runCommitMsg({
      argv: [".git/COMMIT_EDITMSG"],
      cwd: repo.root,
      env: repo.env,
    });
  }

  test("prints each problem, then how to edit the message", () => {
    // Given - a message with two problems

    // When - checking it
    const code = check("feat: 🧰 add a route\n");

    // Then - it fails, with a line for each
    expect(code).toBe(1);

    expect(stderr.mock.calls.map(([line]) => line)).toEqual([
      'jj-kit-commit-msg: "feat: 🧰 add a route" can\'t be committed:\n',
      "jj-kit-commit-msg: - feat takes ✨, not 🧰\n",
      "jj-kit-commit-msg: - add a scope after the type, such as feat(api)\n",
      "jj-kit-commit-msg: your message is saved; to edit it, run the same " +
        `git command with -v -e -F "${repo.root}/.git/COMMIT_EDITMSG" in ` +
        "place of any -m\n",
    ]);
  });

  test("checks the body too", () => {
    // Given - a good subject over prose

    // When - checking it
    const code = check(`${GOOD}\n\nThis adds it.\n`);

    // Then - it fails
    expect(code).toBe(1);
  });

  test("reads the repo's own settings", () => {
    // Given - a repo that lists one scope
    repo.write({
      filePath: "package.json",
      text: '{ "jj-kit": { "commits": { "scopes": ["web"] } } }',
    });

    // When - checking another scope
    const code = check(GOOD);

    // Then - it fails
    expect(code).toBe(1);
  });

  test("drops comments by the repo's own comment character", () => {
    // Given - a repo whose comments start with a semicolon
    repo.git("config", "core.commentChar", ";");

    // When - checking a message with such a comment
    const code = check(`${GOOD}\n; a comment\n`);

    // Then - it passes
    expect(code).toBe(0);
  });

  test("leaves an empty message to git", () => {
    // Given - a message of comments alone

    // When - checking it
    const code = check("\n# a comment\n");

    // Then - it passes, and git stops the commit itself
    expect(code).toBe(0);
  });

  test("fails on a setting it can't read", () => {
    // Given - a broken package.json
    repo.write({ filePath: "package.json", text: "{" });

    // When - checking a good message
    const code = check(GOOD);

    // Then - it fails, naming the file
    expect(code).toBe(1);

    expect(stderr).toHaveBeenCalledWith(
      expect.stringContaining("package.json")
    );
  });

  test.each([
    { argv: [], description: "none" },
    { argv: [""], description: "an empty name" },
    { argv: ["a", "b"], description: "two" },
  ])("asks for one file when given $description", ({ argv }) => {
    // Given - the wrong arguments

    // When - running the command
    const code = runCommitMsg({ argv, cwd: repo.root, env: repo.env });

    // Then - it prints its usage
    expect(code).toBe(2);

    expect(stderr).toHaveBeenCalledWith(
      "jj-kit-commit-msg: usage: jj-kit-commit-msg <message file>\n"
    );
  });
});
