import {
  chmodSync,
  constants,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { RunCommand } from "./command.ts";

import { create, makeTemp, RUN, TAGS } from "../test/fixture.ts";
import { USAGE } from "./args.ts";

/** The arguments of the smallest repo. */
const ARGV = ["demo", "--private", "--no-code"];

/** The folder each test runs in, made anew for each. */
let temp: ReturnType<typeof makeTemp>;

/**
 * Names a file of the new repo.
 *
 * @param file - Its path from the repo's root.
 * @returns Its whole path.
 */
function inRepo(file: string): string {
  return path.join(temp.cwd, "demo", file);
}

describe("runCreate", () => {
  beforeEach(() => {
    temp = makeTemp();
  });

  afterEach(() => {
    temp.remove();
  });

  test("prints how to use it", async () => {
    // When/Then - help isn't an error
    await expect(create({ argv: ["--help"], cwd: temp.cwd })).resolves.toEqual({
      code: 0,
      stderr: "",
      stdout: USAGE,
    });
  });

  test("exits 2 with the usage for a wrong argument", async () => {
    // When - there's no name
    const { code, stderr } = await create({ argv: [], cwd: temp.cwd });

    // Then - it says what's wrong, then how to use it
    expect(code).toBe(2);

    expect(stderr).toBe(
      `create-jj-kit: give one name for the repo\n\n${USAGE}`
    );
  });

  test("writes the repo, installs, checks, and says what's left", async () => {
    // Given - pnpm that only says what it was asked
    const ran: string[] = [];

    const run: RunCommand = (options) => {
      if (options.command !== "pnpm") {
        return RUN(options);
      }

      ran.push(...options.args);

      return { status: 0, stderr: "", stdout: "" };
    };

    // When - a repo is made
    const { code, stdout } = await create({ argv: ARGV, cwd: temp.cwd, run });

    // Then - both ran in order, and GitHub is left for later
    expect(code).toBe(0);
    expect(ran).toEqual(["install", "check"]);
    expect(stdout).toContain("demo is ready. Left for you:");
    expect(stdout).toContain("again with --github");
    expect(stdout).not.toContain("trusted publisher");
  });

  test("only writes the files with no install, and says what that leaves", async () => {
    // Given - pnpm that must not run
    const run = vi.fn<RunCommand>(RUN);

    // When - a package is written
    const { stdout } = await create({
      argv: ["@ada/demo", "--public", "--code", "--npm", "--no-install"],
      cwd: temp.cwd,
      run,
    });

    // Then - the install, and npm's own first steps, are its owner's
    expect(run.mock.calls.map(([{ command }]) => command)).not.toContain(
      "pnpm"
    );

    expect(stdout).toContain("run pnpm install, then pnpm check");
    expect(stdout).toContain("publish a first version of @ada/demo by hand");
  });

  test("asks for what the flags leave out", async () => {
    // Given - someone who says no to everything
    const ask = vi.fn(() => Promise.resolve(false));

    // When - only a name is given
    const { code } = await create({ argv: ["demo"], ask, cwd: temp.cwd });

    // Then - a private repo with no code is written
    expect(code).toBe(0);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(existsSync(inRepo("LICENSE"))).toBe(false);
  });

  test.each([
    {
      description: "the releases can't be read",
      message: "offline; nothing was written",
      readTags: () => ({ error: "offline" }),
    },

    {
      description: "a piece has no release",
      message: "jj-kit hasn't released @jjloneman/jj-kit-agents-conventions",
      readTags: () => ({
        released: new Map(
          [...TAGS.released].filter(
            ([name]) => name !== "@jjloneman/jj-kit-agents-conventions"
          )
        ),
      }),
    },
  ])("writes nothing when $description", async ({ message, readTags }) => {
    // When - a repo is asked for
    const { code, stderr } = await create({
      argv: ARGV,
      cwd: temp.cwd,
      readTags,
    });

    // Then - there's no folder to clean up
    expect(code).toBe(1);
    expect(stderr).toContain(message);
    expect(existsSync(inRepo(""))).toBe(false);
  });

  test("keeps its owner's changes when a failed check is run again", async () => {
    // Given - a repo whose check failed
    const failed = await create({
      argv: ARGV,
      cwd: temp.cwd,
      run: (options) =>
        options.command === "pnpm"
          ? {
              status: options.args[0] === "check" ? 1 : 0,
              stderr: "",
              stdout: "",
            }
          : RUN(options),
    });

    expect(failed.code).toBe(1);

    expect(failed.stderr).toBe(
      "create-jj-kit: pnpm check failed\n\nNothing was undone. Once that's " +
        "fixed, run the same command again: it picks up where this stopped.\n"
    );

    // And - a file its owner then fixed
    writeFileSync(inRepo("README.md"), "# Mine\n");

    // When - the same command is run again, with no releases to read
    const again = await create({
      argv: ARGV,
      cwd: temp.cwd,
      readTags: () => ({ error: "offline" }),
    });

    // Then - it goes on without writing a file
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("files are already written");
    expect(readFileSync(inRepo("README.md"), "utf8")).toBe("# Mine\n");
  });

  test("writes every file again when the last run stopped among them", async () => {
    // Given - a run cut off while it wrote
    await create({ argv: ARGV, cwd: temp.cwd });

    const saved = inRepo(".git/jj-kit-create.json");

    writeFileSync(
      saved,
      readFileSync(saved, "utf8").replace(
        '"isWritten": true',
        '"isWritten": false'
      )
    );

    writeFileSync(inRepo("README.md"), "# De");

    // When - it's run again
    const { code } = await create({ argv: ARGV, cwd: temp.cwd });

    // Then - the half-written file is whole
    expect(code).toBe(0);
    expect(readFileSync(inRepo("README.md"), "utf8")).toContain("# demo\n");
  });

  test("goes on from inside the folder, whatever scope it was given", async () => {
    // Given - a package with a scope
    await create({ argv: ["@ada/demo", ...ARGV.slice(1)], cwd: temp.cwd });

    // When - the command is run in its folder, with no answer given
    const { code } = await create({ argv: ["."], cwd: inRepo("") });

    // Then - the saved ones hold
    expect(code).toBe(0);
  });

  test.each([
    {
      argv: ["demo", "--public"],
      description: "another answer",
      message: "leave those flags out",
    },

    {
      argv: ["@ada/demo"],
      description: "another name",
      message: "to go on with it, run this in that folder with . for the name",
    },
  ])(
    "refuses $description for a repo it started",
    async ({ argv, message }) => {
      // Given - a private repo named demo
      await create({ argv: ARGV, cwd: temp.cwd });

      // When - it's run again with something else
      const { code, stderr } = await create({ argv, cwd: temp.cwd });

      // Then - it says what the folder holds, and how to go on with it
      expect(code).toBe(2);

      expect(stderr).toContain(
        `holds demo --private --no-code --no-npm, started earlier; ${message}`
      );
    }
  );

  test("goes on with a repo whose folder has a name npm refuses now", async () => {
    // Given - a repo whose folder was renamed
    const renamed = path.join(temp.cwd, "My Repo");

    await create({ argv: ARGV, cwd: temp.cwd });
    renameSync(inRepo(""), renamed);

    // When - it's run again in there
    const { code, stdout } = await create({ argv: ["."], cwd: renamed });

    // Then - it goes on by the name it was given
    expect(code).toBe(0);
    expect(stdout).toContain("demo is ready");
  });

  test("starts nothing in a folder whose name npm refuses", async () => {
    // Given - an empty folder
    const cwd = path.join(temp.cwd, "My Repo");

    mkdirSync(cwd);

    // When - a repo is asked for in there
    const { code, stderr } = await create({
      argv: [".", "--private", "--no-code"],
      cwd,
    });

    // Then - it's refused, with nothing written
    expect(code).toBe(2);
    expect(stderr).toContain('"My Repo" can\'t name both');
    expect(readdirSync(cwd)).toEqual([]);
  });

  test("says which folder it can't write to", async () => {
    // Given - a folder nobody may write to
    chmodSync(temp.cwd, constants.S_IRUSR | constants.S_IXUSR);

    // When - a repo is asked for there
    const { code, stderr } = await create({ argv: ARGV, cwd: temp.cwd });

    // Then - it's a failure to fix, not a bug
    expect(code).toBe(1);

    expect(stderr).toMatch(
      /^create-jj-kit: EACCES: permission denied, mkdir '.*demo'\n$/u
    );
  });

  test("names a published code repo by its own flags", async () => {
    // Given - the fullest kind, already written
    const argv = ["demo", "--public", "--code", "--npm"];

    await create({ argv, cwd: temp.cwd });

    // When - it's run again as private
    const { stderr } = await create({
      argv: ["demo", "--private"],
      cwd: temp.cwd,
    });

    // Then - every flag it was made with is named
    expect(stderr).toContain("holds demo --public --code --npm");
  });

  test("lets a bug of its own through", async () => {
    // When/Then - it isn't reported as something to fix and run again
    await expect(
      create({
        argv: ARGV,
        cwd: temp.cwd,
        run: (options) => {
          if (options.command === "pnpm") {
            throw new TypeError("a bug");
          }

          return RUN(options);
        },
      })
    ).rejects.toThrow("a bug");
  });
});
