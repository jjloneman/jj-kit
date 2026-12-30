import { existsSync, readFileSync } from "node:fs";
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
import { runPrePush } from "./run-pre-push.ts";

/**
 * A pushed branch, as git writes it to the hook's stdin, where `{head}`
 * stands for the scratch repo's HEAD.
 */
const PUSH_REFS = `refs/heads/main {head} refs/heads/main ${"0".repeat(40)}\n`;

/** A deleted branch, whose local SHA is all zeros. */
const DELETE_REFS = `(delete) ${"0".repeat(40)} refs/heads/old ${"b".repeat(40)}\n`;

let repo: Repo;
let stderr: MockInstance<typeof process.stderr.write>;

/**
 * Collects what the hook logged.
 *
 * @returns each line it wrote to stderr.
 */
function logged(): string[] {
  return stderr.mock.calls.map(([chunk]) => String(chunk).trimEnd());
}

/**
 * Runs the hook in the scratch repo, pushing {@link PUSH_REFS} unless told
 * otherwise.
 *
 * @returns its exit code.
 */
async function prePush({
  argv = ["origin", "git@example.com:repo.git"],
  refs = PUSH_REFS,
}: {
  /** The command's arguments. */
  argv?: string[];

  /** What git writes to the hook's stdin. */
  refs?: string;
} = {}): Promise<number> {
  return runPrePush({
    argv,
    cwd: repo.root,
    env: {
      ...repo.env,
      GIT_CONFIG_PARAMETERS: "'core.abbrev'='12'",
      GIT_DIR: path.join(repo.root, ".git"),
    },
    readRefs: () =>
      Promise.resolve(
        refs.includes("{head}")
          ? refs.replaceAll("{head}", repo.git("rev-parse", "HEAD").trim())
          : refs
      ),
  });
}

/**
 * Tells which scripts ran.
 *
 * @returns the scripts' names, in a fixed order.
 */
function ran(): string[] {
  return ["typecheck", "test"].filter((name) =>
    existsSync(path.join(repo.root, `${name}.ran`))
  );
}

/**
 * Writes a `package.json` whose scripts record that they ran, and the
 * `GIT_DIR` and `GIT_CONFIG_PARAMETERS` they saw, then exit with the given
 * codes.
 */
function writeScripts({
  testExit = 0,
  typecheckExit = 0,
}: {
  /** The exit code `pnpm test` ends with. */
  testExit?: number;

  /** The exit code `pnpm typecheck` ends with. */
  typecheckExit?: number;
}): void {
  /**
   * Builds a script that records that it ran, and its git environment.
   *
   * @returns the script.
   */
  function record({
    exit,
    name,
  }: {
    /** The exit code it ends with. */
    exit: number;

    /** The script's name, which its file is named after. */
    name: string;
  }): string {
    return `node -e "require('fs').writeFileSync('${name}.ran', [process.env.GIT_DIR, process.env.GIT_CONFIG_PARAMETERS].join()); process.exit(${String(exit)})"`;
  }

  repo.write({
    filePath: "package.json",
    text: JSON.stringify({
      name: "scratch",
      private: true,
      scripts: {
        test: record({ exit: testExit, name: "test" }),
        typecheck: record({ exit: typecheckExit, name: "typecheck" }),
      },
    }),
  });

  repo.git("add", "package.json");
  repo.git("commit", "--quiet", "--message=scripts");
}

describe("runPrePush", () => {
  beforeEach(() => {
    repo = createRepo();
    stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    repo.remove();
  });

  test("typechecks without git's repo variables or config", async () => {
    // Given - scripts that pass
    writeScripts({});

    // When - the hook runs
    const status = await prePush();

    // Then - only the typecheck ran, and it saw neither variable
    expect({
      gitDir: readFileSync(path.join(repo.root, "typecheck.ran"), "utf8"),
      logged: logged(),
      ran: ran(),
      status,
    }).toEqual({
      gitDir: ",",
      logged: [],
      ran: ["typecheck"],
      status: 0,
    });
  });

  test("runs the tests too with --test", async () => {
    // Given - scripts that pass
    writeScripts({});

    // When - the hook runs with --test
    const status = await prePush({ argv: ["--test"] });

    // Then - both ran
    expect({ ran: ran(), status }).toEqual({
      ran: ["typecheck", "test"],
      status: 0,
    });
  });

  test.each([
    {
      description: "the typecheck",
      expected: ["typecheck"],
      scripts: { typecheckExit: 1 },
    },
    {
      description: "the tests",
      expected: ["typecheck", "test"],
      scripts: { testExit: 1 },
    },
  ])("fails when $description fail", async ({ expected, scripts }) => {
    // Given - one failing script
    writeScripts(scripts);

    // When - the hook runs with --test
    const status = await prePush({ argv: ["--test"] });

    // Then - it fails, and runs nothing after the failure
    expect({ ran: ran(), status }).toEqual({ ran: expected, status: 1 });
  });

  test("warns when tracked files have uncommitted changes", async () => {
    // Given - passing scripts and a changed tracked file
    writeScripts({});
    repo.write({ filePath: ".gitignore", text: "node_modules\n*.ran\n" });

    // When - the hook runs
    const status = await prePush();

    // Then - it passes, with the warning
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-push: tracked files have uncommitted changes, which these checks include but the push doesn't",
      ],
      status: 0,
    });
  });

  test.each([
    { description: "a deletion", refs: DELETE_REFS },
    { description: "two deletions", refs: `${DELETE_REFS}${DELETE_REFS}` },
  ])("skips the checks for a push of only $description", async ({ refs }) => {
    // Given - scripts that would fail
    writeScripts({ typecheckExit: 1 });

    // When - the hook runs for the push
    const status = await prePush({ refs });

    // Then - nothing ran
    expect({ logged: logged(), ran: ran(), status }).toEqual({
      logged: ["jj-kit-pre-push: skipped, since the push only deletes"],
      ran: [],
      status: 0,
    });
  });

  test.each([
    { description: "no refs, as when run by hand", refs: "" },
    { description: "a deletion and a branch", refs: DELETE_REFS + PUSH_REFS },
    { description: "a line with no SHA", refs: "refs/heads/main\n" },
  ])("runs the checks for $description", async ({ refs }) => {
    // Given - scripts that pass
    writeScripts({});

    // When - the hook runs for the push
    const status = await prePush({ refs });

    // Then - the typecheck ran
    expect({ ran: ran(), status }).toEqual({ ran: ["typecheck"], status: 0 });
  });

  test("warns when the push includes a commit other than HEAD", async () => {
    // Given - scripts that pass, and a pushed commit that isn't HEAD
    writeScripts({});
    const previous = repo.git("rev-parse", "HEAD~1").trim();

    // When - the hook runs for the push
    const status = await prePush({
      refs: PUSH_REFS.replace("{head}", previous),
    });

    // Then - it passes, with the warning
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-push: the push includes a commit other than HEAD, which these checks don't cover",
      ],
      status: 0,
    });
  });

  test("reads the SHA after a source expression with spaces", async () => {
    // Given - scripts that pass, and a push of the commit before HEAD named
    // by an expression with spaces, as git writes it
    writeScripts({});
    const previous = repo.git("rev-parse", "HEAD~1").trim();

    // When - the hook runs for the push
    const status = await prePush({
      refs: `HEAD@{1 day ago} ${previous} refs/heads/x ${"0".repeat(40)}\n`,
    });

    // Then - it sees the commit isn't HEAD
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-push: the push includes a commit other than HEAD, which these checks don't cover",
      ],
      status: 0,
    });
  });

  test.each([
    {
      description: "an annotated tag at HEAD",
      sha: () => {
        repo.git("tag", "--annotate", "v1", "--message=v1");

        return repo.git("rev-parse", "v1").trim();
      },
    },
    { description: "a SHA git doesn't have", sha: () => "a".repeat(40) },
  ])("doesn't warn for $description", async ({ sha }) => {
    // Given - scripts that pass
    writeScripts({});

    // When - the hook runs for the push
    const status = await prePush({ refs: PUSH_REFS.replace("{head}", sha()) });

    // Then - it passes quietly
    expect({ logged: logged(), status }).toEqual({ logged: [], status: 0 });
  });

  test("pushes from an unborn branch", async () => {
    // Given - scripts that pass, and an orphan branch checked out
    writeScripts({});
    const main = repo.git("rev-parse", "HEAD").trim();
    repo.git("checkout", "--quiet", "--orphan", "pages");

    // When - the hook runs for a push of main
    const status = await prePush({ refs: PUSH_REFS.replace("{head}", main) });

    // Then - the typecheck runs and passes
    expect({ ran: ran(), status }).toEqual({ ran: ["typecheck"], status: 0 });
  });

  test("accepts git's remote name and URL", async () => {
    // Given - scripts that pass
    writeScripts({});

    // When - the hook runs with the arguments git passes
    const status = await prePush({
      argv: ["origin", "git@example.com:repo.git"],
    });

    // Then - the typecheck ran
    expect({ ran: ran(), status }).toEqual({ ran: ["typecheck"], status: 0 });
  });

  test("doesn't read the refs without git's remote name and URL", async () => {
    // Given - scripts that pass, and stdin holding a delete-only push
    writeScripts({});

    // When - the hook runs with no positional arguments, as by hand
    const status = await prePush({ argv: ["--test"], refs: DELETE_REFS });

    // Then - it doesn't read them, so the checks run
    expect({ ran: ran(), status }).toEqual({
      ran: ["typecheck", "test"],
      status: 0,
    });
  });

  test("exits 2 on an unknown flag", async () => {
    // Given - a flag the command doesn't take

    // When - the hook runs with it
    const status = await prePush({ argv: ["--nope"] });

    // Then - it prints the usage and exits 2
    expect({ logged: logged(), status }).toEqual({
      logged: [
        `jj-kit-pre-push: Unknown option '--nope'. To specify a positional argument starting with a '-', place it at the end of the command after '--', as in '-- "--nope"`,
        "jj-kit-pre-push: usage: jj-kit-pre-push [--test] [<remote> <url>]",
      ],
      status: 2,
    });
  });

  test("fails outside a git repo", async () => {
    // Given - a folder that isn't a repo

    // When - the hook runs there
    const status = await runPrePush({
      argv: [],
      cwd: "/",
      env: repo.env,
      readRefs: () => Promise.resolve(PUSH_REFS),
    });

    // Then - it fails, naming the git call
    expect({ logged: logged(), status }).toEqual({
      logged: [
        "jj-kit-pre-push: git rev-parse --show-toplevel exited with 128",
      ],
      status: 1,
    });
  });
});
