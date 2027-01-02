import {
  constants,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { EVERYTHING, makeTemp, RUN } from "../test/fixture.ts";
import { runOrThrow } from "./command.ts";
import { inspectFolder, writeRepo } from "./folder.ts";

/** The folder each test may use, made anew for each. */
let temp: ReturnType<typeof makeTemp>;

/**
 * Runs git in the test's folder.
 *
 * @param args - Its arguments.
 * @returns What it printed.
 */
function git(...args: string[]): string {
  return runOrThrow({ args, command: "git", cwd: temp.cwd, run: RUN });
}

/**
 * Looks at the test's folder.
 *
 * @returns What an earlier run saved there, or nothing.
 */
function inspect(): ReturnType<typeof inspectFolder> {
  return inspectFolder({ dir: temp.cwd, run: RUN });
}

describe("folder", () => {
  beforeEach(() => {
    temp = makeTemp();
  });

  afterEach(() => {
    temp.remove();
  });

  describe("inspectFolder", () => {
    test("takes a folder that isn't there", () => {
      // When/Then - there's nothing to refuse
      expect(
        inspectFolder({ dir: path.join(temp.cwd, "demo"), run: RUN })
      ).toBeUndefined();
    });

    test("takes an empty folder with a fresh repo and Finder's file", () => {
      // Given - a repo with no commit
      git("init", "--quiet");
      writeFileSync(path.join(temp.cwd, ".DS_Store"), "");

      // When/Then - it counts as empty
      expect(inspect()).toBeUndefined();
    });

    test("refuses a folder that holds anything else", () => {
      // Given - someone's file
      writeFileSync(path.join(temp.cwd, "notes.md"), "mine");

      // When/Then - the message says what helps an existing repo
      expect(inspect).toThrow(/isn't empty.*jj-kit-doctor/u);
    });

    test("refuses a repo that has commits, though its folder looks empty", () => {
      // Given - a repo whose one commit holds no file
      git("init", "--quiet");
      git("commit", "--allow-empty", "--message", "first");

      // When/Then - its history isn't built on
      expect(inspect).toThrow("already has commits");
    });

    test("refuses a file", () => {
      // Given - a file where the folder would go
      const dir = path.join(temp.cwd, "demo");

      writeFileSync(dir, "");

      // When/Then - it isn't read as a folder
      expect(() => inspectFolder({ dir, run: RUN })).toThrow("is a file");
    });

    test("refuses another repo's worktree", () => {
      // Given - the file a worktree has in place of a repo's folder
      writeFileSync(path.join(temp.cwd, ".git"), "gitdir: /elsewhere");

      // When/Then - its branch isn't touched
      expect(inspect).toThrow("is a worktree of another repo");
    });

    test("refuses a saved run it can't read", () => {
      // Given - one cut short
      mkdirSync(path.join(temp.cwd, ".git"));
      writeFileSync(path.join(temp.cwd, ".git/jj-kit-create.json"), "{");

      // When/Then - it doesn't guess
      expect(inspect).toThrow("can't be read");
    });
  });

  describe("writeRepo", () => {
    test("writes each file, on main, and saves the run", () => {
      // Given - a repo already on another branch
      git("init", "--quiet", "--initial-branch", "other");

      // When - two files are written
      writeRepo({
        answers: EVERYTHING,
        dir: temp.cwd,
        files: [
          { path: "a/b.txt", text: "b\n" },
          { isExecutable: true, path: "hook", text: "#!/bin/sh\n" },
        ],
        packageName: "demo",
        run: RUN,
      });

      // Then - they're there, only the second can be run, and git sees no more
      expect(readFileSync(path.join(temp.cwd, "a/b.txt"), "utf8")).toBe("b\n");

      expect(
        ["a/b.txt", "hook"].map(
          (file) =>
            (statSync(path.join(temp.cwd, file)).mode & constants.S_IXUSR) > 0
        )
      ).toEqual([false, true]);

      expect(git("symbolic-ref", "HEAD")).toBe("refs/heads/main");

      expect(git("status", "--porcelain", "--untracked-files=all")).toBe(
        "?? a/b.txt\n?? hook"
      );

      expect(inspect()).toEqual({
        answers: EVERYTHING,
        files: ["a/b.txt", "hook"],
        isWritten: true,
        packageName: "demo",
      });
    });
  });
});
