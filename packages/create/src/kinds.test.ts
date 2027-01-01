/*
 * Makes each kind of repo for real, offline, and runs its own checks: what the
 * command is for, and the one test that reads its files as their tools do.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { parse } from "yaml";

import {
  create,
  KINDS,
  makeRepo,
  makeTemp,
  RUN,
  runOffline,
} from "../test/fixture.ts";
import { type GithubState, standInForGithub } from "../test/github.ts";
import { type RunCommand, runOrThrow } from "./command.ts";
import { buildFiles } from "./files/build-files.ts";

/** A workflow's steps, as far as this test reads them. */
type Workflow = {
  /** Its jobs, by key. */
  jobs: Record<
    string,
    {
      /** What it runs. */
      steps?: { run?: string }[];
    }
  >;
};

/** What the first check writes: the badge row and the shared conventions. */
const GENERATED = ["AGENTS.md", "README.md"];

/** The folder each test runs in, made anew for each. */
let temp: ReturnType<typeof makeTemp>;

/**
 * Runs a command in the new repo, which must succeed.
 *
 * @param line - The command, with no quotes in it.
 * @returns What it printed.
 */
function runInRepo(line: string): string {
  const [command = "", ...args] = line.split(" ");

  return runOrThrow({
    args,
    command,
    cwd: path.join(temp.cwd, "demo"),
    run: RUN,
  });
}

describe("a new repo", () => {
  beforeEach(() => {
    temp = makeTemp();
  });

  afterEach(() => {
    temp.remove();
  });

  test.each(KINDS)(
    "passes its own check with $description",
    async ({ answers, description }) => {
      // Given - what its commands print, kept for a failure's message
      let printed = "";

      const state: GithubState = { login: "jjloneman", protocol: "https" };
      const onGithub = standInForGithub({ run: runOffline, state });

      const run: RunCommand = (options) => {
        const result = onGithub({ ...options, isShown: false });

        printed += result.stdout + result.stderr;

        return result;
      };

      // When - it's made, installed, checked, committed and pushed
      const { code } = await create({
        argv: ["demo", ...description.split(" "), "--github"],
        cwd: temp.cwd,
        run,
      });

      // Then - the check passed, and changed only what it generates
      expect({ code, printed }).toEqual({ code: 0, printed });

      const changed = buildFiles(makeRepo(answers))
        .filter(
          (file) =>
            readFileSync(path.join(temp.cwd, "demo", file.path), "utf8") !==
            file.text
        )
        .map((file) => file.path);

      expect(changed.filter((file) => !GENERATED.includes(file))).toEqual([]);

      // And - the doctor finds nothing applicable missing
      const visibility = answers.isPublic ? "" : " --private";

      expect(
        runInRepo(`pnpm exec jj-kit-doctor --check${visibility}`)
      ).toContain("demo: 0 outdated, 0 missing, ");

      // And - what it pushed passes the lint CI runs, which fixes nothing
      const { jobs } = parse(
        readFileSync(
          path.join(temp.cwd, "demo/.github/workflows/ci.yml"),
          "utf8"
        )
      ) as Workflow;

      const commands = (jobs.lint?.steps ?? []).flatMap(({ run }) => run ?? []);

      expect(state.repo?.commits).toHaveLength(1);
      expect(commands).toContain("pnpm format:check");

      for (const command of commands) {
        runInRepo(command);
      }

      expect(runInRepo("git status --porcelain")).toBe("");

      // And - its hooks are on
      expect(() =>
        runInRepo("git commit --allow-empty --message nope")
      ).toThrow(/commit-msg/u);
    }
  );
});
