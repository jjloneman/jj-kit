import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import { makeRepo, pick, RELEASED, removeRepos } from "../test/fixture.ts";
import { PROCESS_TIMEOUT_MS } from "../test/timeouts.ts";
import { GATES } from "./gates.ts";
import { type HookReport, HOOKS, HOOKS_PACKAGE } from "./hooks.ts";
import { IGNORE_RULES } from "./ignore-rules.ts";
import { inspect, type Report } from "./inspect.ts";
import { PIECES } from "./pieces.ts";
import { loadRepo } from "./repo.ts";

/** jj-kit's root, which holds every package. */
const ROOT = path.join(import.meta.dirname, "../../..");

/** The first release with the commit-msg command. */
const FIRST = "0.5.0";

/** The mode of a file anyone may run, in octal. */
const RUNNABLE = 0o755;

/** The mode of a file no one may run, in octal. */
const PLAIN = 0o644;

/** The mode of a file everyone but its owner may run, in octal. */
const NOT_OWNERS = 0o655;

/** How the skip list is named in a failure. */
const LIST = "package.json's jj-kit.skip";

/** The step that writes each hook's file, in a repo with ESLint. */
const CREATE = {
  "commit-msg": String.raw`mkdir -p .githooks && printf '#!/bin/sh\nexec pnpm exec jj-kit-commit-msg "$@"\n' > .githooks/commit-msg && chmod +x .githooks/commit-msg`,
  "pre-commit": String.raw`mkdir -p .githooks && printf '#!/bin/sh\nexec pnpm exec jj-kit-pre-commit\n' > .githooks/pre-commit && chmod +x .githooks/pre-commit`,
  "pre-push": String.raw`mkdir -p .githooks && printf '#!/bin/sh\nexec pnpm exec jj-kit-pre-push "$@"\n' > .githooks/pre-push && chmod +x .githooks/pre-push`,
};

/** The step that raises the package to the commit-msg command's version. */
const RAISE = `set ${HOOKS_PACKAGE} to ${FIRST} or later in package.json, then install it`;

/** What a repo in these tests is made from. */
type RepoOptions = {
  /** Each hook file's text, by the hook's name in git. */
  hooks?: Record<string, string>;

  /** Whether the repo has ESLint. */
  isLinted?: boolean;

  /** The mode of each hook file. */
  mode?: number;

  /** Its `scripts`. */
  scripts?: Record<string, string>;

  /** Its skip list. */
  skip?: Record<string, unknown>;

  /** The hooks package's version, or `null` for a repo without it. */
  version?: null | string;
};

/**
 * Picks the failures that name a hook.
 *
 * @param report - The report.
 * @returns Their messages.
 */
function failuresOf({ failures }: Report): string[] {
  return failures.filter((failure) => failure.includes("hooks/"));
}

/**
 * Reports on a repo that's already on disk.
 *
 * @param dir - Its root.
 * @returns The report.
 */
function inspectAt(dir: string): Report {
  return inspect({
    ignores: { facts: [] },
    isPrivate: true,
    repo: loadRepo(dir),
    tags: { released: RELEASED },
  });
}

/**
 * Makes a repo with the hooks package and the given hook files.
 *
 * @returns Its root.
 */
function makeHooked({
  hooks = {},
  isLinted = true,
  mode = RUNNABLE,
  scripts = { typecheck: "tsc" },
  skip = {},
  version = FIRST,
}: RepoOptions = {}): string {
  const files = Object.entries(hooks).map(([name, text]): [string, string] => [
    `.githooks/${name}`,
    text,
  ]);

  const dir = makeRepo({
    ...Object.fromEntries(files),
    "package.json": JSON.stringify({
      devDependencies: {
        ...(version === null ? {} : { [HOOKS_PACKAGE]: version }),
        ...(isLinted ? { eslint: "10.4.0" } : {}),
      },
      "jj-kit": { skip },
      scripts,
    }),
  });

  for (const [file] of files) {
    chmodSync(path.join(dir, file), mode);
  }

  return dir;
}

/**
 * Picks one hook out of a report.
 *
 * @returns The hook's report.
 */
function pickHook({
  name,
  report,
}: {
  /** The hook's name in git, such as `commit-msg`. */
  name: string;

  /** The report. */
  report: Report;
}): HookReport | undefined {
  return report.hooks.find((hook) => hook.name === `hooks/${name}`);
}

describe("HOOKS", () => {
  test("has every command the hooks package ships", () => {
    // Given - the package's commands
    const { bin, name } = JSON.parse(
      readFileSync(path.join(ROOT, "packages/git-hooks/package.json"), "utf8")
    ) as { bin: Record<string, string>; name: string };

    // When/Then - each has a hook, and no hook runs anything else
    expect(name).toBe(HOOKS_PACKAGE);

    expect(HOOKS.map(({ command }) => command).toSorted()).toEqual(
      Object.keys(bin).toSorted()
    );
  });

  test("shares no name with a piece, a rule or a gate", () => {
    // Given - every other name the skip list takes
    const others = [...PIECES, ...IGNORE_RULES, ...GATES].map(
      ({ name }) => name
    );

    // When/Then - none is a hook's
    expect(HOOKS.filter(({ name }) => others.includes(name))).toEqual([]);
  });

  test("gives each command's first version, as the changelog has it", () => {
    // Given - the package's releases, oldest first
    const releases = readFileSync(
      path.join(ROOT, "packages/git-hooks/CHANGELOG.md"),
      "utf8"
    )
      .split(/^## /mu)
      .slice(1)
      .toReversed();

    // When - the first to name each command is found
    const firsts = HOOKS.map(({ command }) =>
      releases
        .find((release) => release.includes(command))
        ?.split("\n")
        .at(0)
    );

    // Then - it's the hook's, or the package's own first
    const [oldest] = releases.map((release) => release.split("\n").at(0));

    expect(firsts).toEqual(HOOKS.map(({ minimum = oldest }) => minimum));
  });

  test("is the README's table, row for row", () => {
    // Given - the table's rows, as the code each cell holds
    const rows = readFileSync(
      path.join(ROOT, "packages/doctor/README.md"),
      "utf8"
    )
      .split("\n")
      .filter((line) => line.startsWith("| `hooks/"))
      .map((line) => {
        const [, name, file, command] = line
          .split("|")
          .map((cell) => cell.trim().replaceAll("`", ""));

        return { command, file, name };
      });

    // When/Then - they say what each hook is
    expect(rows).toEqual(
      HOOKS.map(({ command, file, name }) => ({ command, file, name }))
    );
  });
});

describe("the hooks", () => {
  afterEach(removeRepos);

  test("are to fix when the repo has no file for them", () => {
    // Given - a repo with the package and no hook files

    // When - it's reported on
    const report = inspectAt(makeHooked());

    // Then - each has the command that makes its file, and fails
    expect(report.hooks).toEqual(
      (["pre-commit", "commit-msg", "pre-push"] as const).map((name) => ({
        name: `hooks/${name}`,
        next: [CREATE[name]],
        reason: `.githooks/${name} is missing`,
        state: "to-fix",
      }))
    );

    expect(failuresOf(report)).toHaveLength(HOOKS.length);

    expect(failuresOf(report)).toContain(
      `hooks/commit-msg: .githooks/commit-msg is missing; take its steps, or ` +
        `list hooks/commit-msg in ${LIST} with a reason`
    );
  });

  test("are in place once each step has run, with the README's own lines", () => {
    // Given - a repo with no hook files
    const dir = makeHooked();

    const readme = readFileSync(
      path.join(ROOT, "packages/git-hooks/README.md"),
      "utf8"
    );

    // When - each step runs
    for (const step of inspectAt(dir).hooks.flatMap(({ next }) => next)) {
      execFileSync("/bin/sh", ["-c", step], {
        cwd: dir,
        killSignal: "SIGKILL",
        timeout: PROCESS_TIMEOUT_MS,
      });
    }

    // Then - nothing is left to fix or replace
    const report = inspectAt(dir);

    expect(new Set(report.hooks.map(({ state }) => state))).toEqual(
      new Set(["in-place"])
    );

    expect(failuresOf(report)).toEqual([]);
    expect(pick({ name: HOOKS_PACKAGE, report }).copies).toEqual([]);

    // And - each file is the one the package's README shows
    for (const { file } of HOOKS) {
      const lines = readFileSync(path.join(dir, file), "utf8")
        .trimEnd()
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n");

      expect(readme).toContain(`\`${file}\`**, executable:`);
      expect(readme).toContain(`\n${lines}\n`);
    }
  });

  test("leave ESLint out of the pre-commit step in a repo without it", () => {
    // Given - a repo without ESLint
    const report = inspectAt(makeHooked({ isLinted: false }));

    // When - its pre-commit step is read
    const { next } = pickHook({ name: "pre-commit", report }) ?? {};

    // Then - it passes the flag
    expect(next).toEqual([
      CREATE["pre-commit"].replace(
        "jj-kit-pre-commit",
        "jj-kit-pre-commit --no-eslint"
      ),
    ]);
  });

  test("ask for the version that has the command first", () => {
    // Given - a repo on a version older than the command
    const report = inspectAt(makeHooked({ version: "0.4.0" }));

    // When - its hooks are read
    const [preCommit, commitMsg] = report.hooks;

    // Then - only the newer command's hook asks for it, before its file
    expect(preCommit?.next).toEqual([CREATE["pre-commit"]]);

    expect(commitMsg).toEqual({
      name: "hooks/commit-msg",
      next: [RAISE, CREATE["commit-msg"]],
      reason:
        ".githooks/commit-msg is missing, and jj-kit-commit-msg needs " +
        `${HOOKS_PACKAGE} ${FIRST} or later`,
      state: "to-fix",
    });
  });

  test.each([
    {
      description: "that runs",
      mode: RUNNABLE,
      next: [RAISE],
      reason: ".githooks/commit-msg runs jj-kit-commit-msg",
    },
    {
      description: "git would skip",
      mode: PLAIN,
      next: [RAISE, "chmod +x .githooks/commit-msg"],
      reason: ".githooks/commit-msg isn't executable, so git skips it",
    },
  ])(
    "ask for that version for the kit's own file $description",
    ({ mode, next, reason }) => {
      // Given - a file with the command, on a version without it
      const dir = makeHooked({
        hooks: {
          "commit-msg": '#!/bin/sh\nexec pnpm exec jj-kit-commit-msg "$@"\n',
        },
        mode,
        version: "0.4.0",
      });

      // When - it's reported on
      const report = inspectAt(dir);

      // Then - it's to fix, the version first
      expect(pickHook({ name: "commit-msg", report })).toEqual({
        name: "hooks/commit-msg",
        next,
        reason:
          `${reason}, and jj-kit-commit-msg needs ${HOOKS_PACKAGE} ` +
          `${FIRST} or later`,
        state: "to-fix",
      });
    }
  );

  test("go by the root's own packages, not a member's", () => {
    // Given - a workspace whose member has the older package, and ESLint
    const member = JSON.stringify({
      devDependencies: { eslint: "10.4.0", [HOOKS_PACKAGE]: "0.4.0" },
    });

    const files = {
      "packages/a/package.json": member,
      "pnpm-workspace.yaml": "packages: ['packages/*']",
    };

    const rooted = makeRepo({
      ...files,
      "package.json": JSON.stringify({
        devDependencies: { [HOOKS_PACKAGE]: FIRST },
      }),
    });

    const rootless = makeRepo({ ...files, "package.json": "{}" });

    // When - it's reported on with the package at the root, and without
    const [preCommit, commitMsg] = inspectAt(rooted).hooks;
    const [bare, bareCommitMsg] = inspectAt(rootless).hooks;

    // Then - the root's version is enough, and its missing ESLint is left out
    const create = CREATE["pre-commit"].replace(
      "jj-kit-pre-commit",
      "jj-kit-pre-commit --no-eslint"
    );

    expect(preCommit?.next).toEqual([create]);
    expect(commitMsg?.next).toEqual([CREATE["commit-msg"]]);

    // And - with no package there, adding it comes first
    expect(bare).toMatchObject({
      next: [`add ${HOOKS_PACKAGE} to package.json, then install it`, create],
      reason:
        ".githooks/pre-commit is missing, and jj-kit-pre-commit needs " +
        `${HOOKS_PACKAGE} in the root package.json`,
    });

    // And - the newer command's hook says which version to add
    expect(bareCommitMsg).toMatchObject({
      next: [
        `add ${HOOKS_PACKAGE} ${FIRST} or later to package.json, then ` +
          `install it`,
        CREATE["commit-msg"],
      ],
      reason:
        ".githooks/commit-msg is missing, and jj-kit-commit-msg needs " +
        `${HOOKS_PACKAGE} ${FIRST} or later in the root package.json`,
    });
  });

  test("take a version that can't be read as new enough", () => {
    // Given - a repo that takes the package from a tag
    const report = inspectAt(makeHooked({ version: "latest" }));

    // When/Then - it's asked for the file alone
    expect(pickHook({ name: "commit-msg", report })?.next).toEqual([
      CREATE["commit-msg"],
    ]);
  });

  test("count a hand-written file, which the package may replace", () => {
    // Given - a commit-msg of the repo's own, a pre-push copied from
    // pre-commit, and a pre-commit that runs the kit
    const report = inspectAt(
      makeHooked({
        hooks: {
          "commit-msg": "#!/bin/sh\nexec scripts/lint-message.sh\n",
          "pre-commit": "#!/bin/sh\nexec pnpm exec jj-kit-pre-commit\n",
          "pre-push": "#!/bin/sh\nexec pnpm exec jj-kit-pre-commit\n",
        },
      })
    );

    // When/Then - none fails, and the two are listed
    expect(failuresOf(report)).toEqual([]);

    expect(pick({ name: HOOKS_PACKAGE, report }).copies).toEqual([
      ".githooks/commit-msg",
      ".githooks/pre-push",
    ]);
  });

  test.each([
    { description: "no one may run", mode: PLAIN },
    { description: "its owner may not run", mode: NOT_OWNERS },
  ])("are to fix when git would skip a file $description", ({ mode }) => {
    // Given - a hand-written commit-msg, on a version without the command
    const dir = makeHooked({
      hooks: { "commit-msg": "#!/bin/sh\n" },
      mode,
      version: "0.4.0",
    });

    // When - it's reported on
    const hook = pickHook({ name: "commit-msg", report: inspectAt(dir) });

    // Then - it only needs the bit, since the file is kept as it is
    expect(hook).toEqual({
      name: "hooks/commit-msg",
      next: ["chmod +x .githooks/commit-msg"],
      reason: ".githooks/commit-msg isn't executable, so git skips it",
      state: "to-fix",
    });
  });

  test.each([
    {
      description: "a folder",
      make: (target: string) => {
        mkdirSync(target, { recursive: true });
      },
    },
    {
      description: "a link that leads nowhere",
      make: (target: string) => {
        mkdirSync(path.dirname(target), { recursive: true });
        symlinkSync("nowhere", target);
      },
    },
    {
      description: "a link to itself",
      make: (target: string) => {
        mkdirSync(path.dirname(target), { recursive: true });
        symlinkSync(path.basename(target), target);
      },
    },
  ])("say to move $description out of the way", ({ make }) => {
    // Given - one in the hook's place
    const dir = makeHooked();

    make(path.join(dir, ".githooks/commit-msg"));

    // When - it's reported on
    const hook = pickHook({ name: "commit-msg", report: inspectAt(dir) });

    // Then - moving it comes before the file
    expect(hook).toMatchObject({
      next: ["move .githooks/commit-msg out of the way", CREATE["commit-msg"]],
      reason: ".githooks/commit-msg isn't a file, or links to none",
      state: "to-fix",
    });
  });

  test("follow a link to a file that runs", () => {
    // Given - a commit-msg that's a link to one of the repo's scripts
    const dir = makeHooked({ hooks: { shared: "#!/bin/sh\n" } });

    symlinkSync("shared", path.join(dir, ".githooks/commit-msg"));

    // When/Then - it's in place
    expect(
      pickHook({ name: "commit-msg", report: inspectAt(dir) })?.state
    ).toBe("in-place");
  });

  test("don't apply where the repo doesn't use the package", () => {
    // Given - a repo without it
    const report = inspectAt(makeHooked({ version: null }));

    // When - the hooks' states and reasons are listed
    const found = new Set(
      report.hooks.map(({ reason, state }) => `${state}: ${String(reason)}`)
    );

    // Then - each says so, and none fails
    expect(found).toEqual(
      new Set([`not-applicable: the repo doesn't use ${HOOKS_PACKAGE}`])
    );

    expect(failuresOf(report)).toEqual([]);
  });

  test("don't ask for pre-push with no typecheck script to run", () => {
    // Given - a repo with no such script
    const report = inspectAt(makeHooked({ scripts: {} }));

    // When/Then - only pre-push doesn't apply
    expect(report.hooks.map(({ state }) => state)).toEqual([
      "to-fix",
      "to-fix",
      "not-applicable",
    ]);

    expect(pickHook({ name: "pre-push", report })?.reason).toBe(
      "no typecheck script for jj-kit-pre-push to run"
    );
  });

  test.each([
    {
      description: "passes with a reason",
      expected: [],
      skip: { "hooks/commit-msg": "lefthook runs it" },
      state: "skipped",
    },
    {
      description: "fails without one",
      expected: [
        `${LIST} gives hooks/commit-msg no reason; say why the repo leaves ` +
          `it out`,
      ],
      skip: { "hooks/commit-msg": " " },
      state: "to-fix",
    },
    {
      description: "fails for a hook the repo has",
      expected: [
        `${LIST} lists hooks/pre-commit, which the repo already has; remove ` +
          `the skip`,
      ],
      skip: { "hooks/commit-msg": "why", "hooks/pre-commit": "why" },
      state: "skipped",
    },
    {
      description: "fails for a hook that doesn't apply",
      expected: [
        `${LIST} lists hooks/pre-push, which is already not applicable (no ` +
          `typecheck script for jj-kit-pre-push to run); remove the skip`,
      ],
      skip: { "hooks/commit-msg": "why", "hooks/pre-push": "why" },
      state: "skipped",
    },
    {
      description: "fails under a hook's short name",
      expected: [
        `${LIST} lists "pre-push", which isn't a piece, ignore rule, gate ` +
          `or hook this version knows; did you mean "hooks/pre-push"?`,
      ],
      skip: { "hooks/commit-msg": "why", "pre-push": "why" },
      state: "skipped",
    },
  ])("a skip $description", ({ expected, skip, state }) => {
    // Given - a repo with only a pre-commit hook, and the skips
    const report = inspectAt(
      makeHooked({
        hooks: { "pre-commit": "jj-kit-pre-commit" },
        scripts: {},
        skip,
      })
    );

    // When/Then - commit-msg is in that state, and only those fail
    expect(pickHook({ name: "commit-msg", report })?.state).toBe(state);
    expect(failuresOf(report)).toEqual(expected);
  });

  test("changes nothing in the repo", () => {
    // Given - a repo with no hook files
    const dir = makeHooked();

    // When - it's reported on
    inspectAt(dir);

    // Then - no file was made
    expect(existsSync(path.join(dir, ".githooks"))).toBe(false);
  });
});
