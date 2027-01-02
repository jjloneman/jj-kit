import { existsSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { create, makeTemp, RUN, skipPnpm } from "../test/fixture.ts";
import {
  type GithubState,
  makeStoredRepo,
  standInForGithub,
} from "../test/github.ts";
import { type RunCommand, runOrThrow } from "./command.ts";
import { LABELS } from "./labels.ts";

/**
 * The arguments of a run that sets up a public repo with the least to write.
 */
const ARGV = ["demo", "--public", "--no-code", "--github"];

/** The folder each test runs in, made anew for each. */
let temp: ReturnType<typeof makeTemp>;

/**
 * Describes where a run ended, leaving out what differs between two runs.
 *
 * @param state - What GitHub holds.
 * @returns The repo here and on GitHub.
 */
function describeEnd({ repo }: GithubState): object {
  return {
    ...repo,
    commits: repo?.commits.length,
    isPushed: repo?.commits.at(-1) === git("rev-parse", "HEAD"),
    origin: git("remote", "get-url", "origin"),
    status: git("status", "--porcelain"),
    subject: git("log", "--format=%s"),
  };
}

/**
 * Runs git in the new repo.
 *
 * @param args - Its arguments.
 * @returns What it printed.
 */
function git(...args: string[]): string {
  return runOrThrow({
    args,
    command: "git",
    cwd: path.join(temp.cwd, "demo"),
    run: RUN,
  });
}

/**
 * Describes what GitHub holds before the command runs.
 *
 * @param values - What differs from an account with no such repo.
 * @returns The state.
 */
function makeState(values: Partial<GithubState> = {}): GithubState {
  return { login: "jjloneman", protocol: "https", ...values };
}

/**
 * Runs the command against a stand-in for GitHub.
 *
 * @returns What it printed, and its exit code.
 */
function setUp({
  argv = ARGV,
  state,
  wrap = (run) => run,
}: {
  /** The arguments. */
  argv?: string[];

  /** What GitHub holds. */
  state: GithubState;

  /** Changes how commands run, such as to fail one. */
  wrap?: (run: RunCommand) => RunCommand;
}): ReturnType<typeof create> {
  return create({
    argv,
    cwd: temp.cwd,
    run: wrap(standInForGithub({ run: skipPnpm(RUN), state })),
  });
}

describe("setUpGithub", () => {
  beforeEach(() => {
    temp = makeTemp();
  });

  afterEach(() => {
    temp.remove();
  });

  test("sets up a public repo, and has nothing to do the second time", async () => {
    // Given - no repo of that name
    const state = makeState();

    // When - the command runs
    const first = await setUp({ state });

    // Then - the repo is there, pushed, set up and protected
    expect(first).toMatchObject({ code: 0, stderr: "" });

    expect(describeEnd(state)).toMatchObject({
      commits: 1,
      full_name: "jjloneman/demo",
      isPushed: true,
      origin: "https://github.com/jjloneman/demo.git",
      private: false,
      rulesets: [{ name: "Protect main" }],
      settings: {
        allow_merge_commit: false,
        squash_merge_commit_title: "PR_TITLE",
      },
      status: "",
      subject: "feat(repo): ✨ start demo from jj-kit",
      workflow: { can_approve_pull_request_reviews: true },
    });

    // When - it runs again
    const end = structuredClone(state);
    const second = await setUp({ state });

    // Then - every step is found done, and nothing changes
    expect(second.code).toBe(0);
    expect(second.stdout.match(/^✓ .*: already there$/gmu)).toHaveLength(8);
    expect(state).toEqual(end);
  });

  test("renames GitHub's own labels rather than add beside them", async () => {
    // Given - no repo of that name
    const state = makeState();

    // When - the command runs
    await setUp({ state });

    // Then - the kit's are all there, with the two it has no name for
    expect(state.repo?.labels.map(({ name }) => name).toSorted()).toEqual(
      [
        ...LABELS.map(({ name }) => name),
        "good first issue",
        "help wanted",
      ].toSorted()
    );
  });

  test("gives a private repo no ruleset, and clones it as gh does", async () => {
    // Given - someone whose gh uses SSH
    const state = makeState({ protocol: "ssh" });

    // When - a private repo is set up
    const argv = ["demo", "--private", "--no-code", "--github"];
    const { code } = await setUp({ argv, state });

    // Then - GitHub would refuse a ruleset on a free plan
    expect(code).toBe(0);

    expect(describeEnd(state)).toMatchObject({
      origin: "git@github.com:jjloneman/demo.git",
      private: true,
      rulesets: [],
    });
  });

  test("uses a repo that's there and empty", async () => {
    // Given - one made by hand
    const state = makeState({ repo: makeStoredRepo() });

    // When - the command runs
    const { code } = await setUp({ state });

    // Then - it's pushed to
    expect(code).toBe(0);
    expect(describeEnd(state)).toMatchObject({ isPushed: true });
  });

  test.each([
    {
      description: "holds other commits",
      message: "jjloneman/demo is already on GitHub, with other commits",
      repo: makeStoredRepo({ commits: ["f".repeat(40)] }),
    },

    {
      description: "is private when this one is public",
      message: "jjloneman/demo is already on GitHub, and is private",
      repo: makeStoredRepo({ private: true }),
    },

    {
      description: "went by this name once",
      message: "jjloneman/demo is on GitHub as jjloneman/renamed",
      repo: makeStoredRepo({ full_name: "jjloneman/renamed" }),
    },
  ])("leaves a repo alone that $description", async ({ message, repo }) => {
    // Given - another repo of that name
    const state = makeState({ repo });
    const before = structuredClone(repo);

    // When - the command runs
    const { code, stderr } = await setUp({ state });

    // Then - it stops there, with nothing changed
    expect(code).toBe(1);
    expect(stderr).toContain(`✗ GitHub repo: ${message}`);
    expect(state.repo).toEqual(before);
  });

  test("says so when a repo is public and this one is private", async () => {
    // Given - a public repo of that name
    const state = makeState({ repo: makeStoredRepo() });

    // When - a private one is set up
    const { stderr } = await setUp({
      argv: ["demo", "--private", "--no-code", "--github"],
      state,
    });

    // Then - the files meant to be private aren't pushed there
    expect(stderr).toContain("already on GitHub, and is public");
    expect(state.repo?.commits).toEqual([]);
  });

  test("writes nothing when gh is signed in as someone else", async () => {
    // Given - another account
    const state = makeState({ login: "ada" });

    // When - the command runs
    const { code, stderr } = await setUp({ state });

    // Then - it stops before the first file
    expect(code).toBe(1);
    expect(stderr).toContain("gh is signed in as ada");
    expect(existsSync(path.join(temp.cwd, "demo"))).toBe(false);
  });

  test("won't publish a file it didn't write", async () => {
    // Given - a repo written first, then a file of its owner's
    const state = makeState();

    await setUp({ argv: ARGV.slice(0, -1), state });
    writeFileSync(path.join(temp.cwd, "demo/secrets.txt"), "hunter2");

    // When - it's set up on GitHub
    const { code, stderr } = await setUp({ state });

    // Then - it stops before the commit
    expect(code).toBe(1);
    expect(stderr).toContain("this command didn't write secrets.txt");
    expect(state.repo).toBeUndefined();
  });

  test("knows each file it wrote, whatever git was told of them", async () => {
    // Given - a repo written first, one of whose files git is told to expect
    const state = makeState();

    await setUp({ argv: ARGV.slice(0, -1), state });
    git("add", "--intent-to-add", ".changeset/config.json");

    // When - it's set up on GitHub
    const { code, stderr } = await setUp({ state });

    // Then - no file is taken for its owner's
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
    expect(describeEnd(state)).toMatchObject({ isPushed: true, status: "" });
  });

  test("checks a repo committed by hand, and waits for its lockfile", async () => {
    // Given - a repo committed before anything was installed
    const state = makeState();
    const ran: string[] = [];

    /**
     * Notes what pnpm was asked.
     *
     * @param run - Runs the command.
     * @returns The function that runs commands.
     */
    function wrap(run: RunCommand): RunCommand {
      return (options) => {
        if (options.command === "pnpm") {
          ran.push(...options.args);
        }

        return run(options);
      };
    }

    await setUp({ argv: [...ARGV.slice(0, -1), "--no-install"], state });
    git("add", "--all");
    git("commit", "--message", "by hand");

    // When - it's set up on GitHub
    const first = await setUp({ state, wrap });

    // Then - it's installed and checked, but not pushed without the lockfile
    expect(ran).toEqual(["install", "check"]);
    expect(first.code).toBe(1);

    expect(first.stderr).toContain(
      "✗ first commit: the repo's last commit holds no pnpm-lock.yaml"
    );

    expect(state.repo).toBeUndefined();

    // When - the lockfile is committed, and it's run again
    git("add", "--all");
    git("commit", "--message", "lock");

    const second = await setUp({ state, wrap });

    // Then - it goes on from there, with no second install
    expect(second.code).toBe(0);
    expect(ran).toEqual(["install", "check"]);
    expect(describeEnd(state)).toMatchObject({ commits: 2, isPushed: true });
  });

  test("keeps the repo's name when its folder was renamed", async () => {
    // Given - a repo whose folder has another name now
    const state = makeState();
    const renamed = path.join(temp.cwd, "other");

    await setUp({ argv: ARGV.slice(0, -1), state });
    renameSync(path.join(temp.cwd, "demo"), renamed);

    // When - it's set up on GitHub from inside
    const { code, stdout } = await create({
      argv: [".", "--github"],
      cwd: renamed,
      run: standInForGithub({ run: skipPnpm(RUN), state }),
    });

    // Then - GitHub's has the name its files use
    expect(code).toBe(0);
    expect(stdout).toContain("demo is ready");
    expect(state.repo?.full_name).toBe("jjloneman/demo");
  });

  test("leaves another origin alone", async () => {
    // Given - a repo whose origin is somewhere else
    const state = makeState();

    await setUp({ argv: ARGV.slice(0, -1), state });
    git("remote", "add", "origin", "https://github.com/ada/demo.git");

    // When - it's set up on GitHub
    const { code, stderr } = await setUp({ state });

    // Then - nothing is pushed there
    expect(code).toBe(1);

    expect(stderr).toContain(
      "✗ origin remote: origin is https://github.com/ada/demo, not"
    );

    expect(state.repo?.commits).toEqual([]);
  });

  test("lets a bug of its own through", async () => {
    // Given - a command that throws what no command does
    const state = makeState();

    // When/Then - it isn't reported as a step that failed
    await expect(
      setUp({
        state,
        wrap: (run) => (options) => {
          if (options.command === "gh" && options.args[0] === "repo") {
            throw new TypeError("a bug");
          }

          return run(options);
        },
      })
    ).rejects.toThrow("a bug");
  });
});

describe("a run that fails", () => {
  beforeEach(() => {
    temp = makeTemp();
  });

  afterEach(() => {
    temp.remove();
  });

  /**
   * Counts the commands of a run that never fails, and describes its end.
   *
   * @returns Both.
   */
  async function runCleanly(): Promise<{
    /** How many commands it ran. */
    count: number;

    /** Where it ended. */
    end: object;
  }> {
    const state = makeState();
    let count = 0;

    await setUp({
      state,
      wrap: (run) => (options) => {
        count += 1;

        return run(options);
      },
    });

    const end = describeEnd(state);

    temp.remove();
    temp = makeTemp();

    return { count, end };
  }

  test.each([
    { description: "before it does anything", isDone: false },
    { description: "after it has worked", isDone: true },
  ])(
    "at any command, $description, ends the same once it's run again",
    async ({ isDone }) => {
      // Given - how a clean run goes
      const { count, end } = await runCleanly();

      expect(count).toBeGreaterThan(30);

      for (let failing = 1; failing <= count; failing += 1) {
        const state = makeState();
        let ran = 0;
        let name = "";

        // When - one command is cut off, as by a lost network
        const broken = await setUp({
          state,
          wrap: (run) => (options) => {
            ran += 1;

            if (ran !== failing) {
              return run(options);
            }

            name = [options.command, ...options.args].join(" ");

            if (isDone) {
              run(options);
            }

            return { status: 1, stderr: "connection reset", stdout: "" };
          },
        });

        // And - the same command is run again
        const again = await setUp({ state });

        // Then - it ends where a clean run does
        expect({ again: again.code, end: describeEnd(state), name }).toEqual({
          again: 0,
          end,
          name,
        });

        // And - the first run either said how to go on, or had no need to stop
        expect(
          broken.code === 0 || broken.stderr.startsWith("create-jj-kit: ")
        ).toBe(true);

        temp.remove();
        temp = makeTemp();
      }
    }
  );
});
