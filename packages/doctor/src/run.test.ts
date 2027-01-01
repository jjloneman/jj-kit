import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import type { Report } from "./inspect.ts";

import {
  ENV,
  FULL_IGNORE,
  git,
  makeRepo,
  NEW_SHA,
  NEWER_DOCTOR,
  OLD_SHA,
  RELEASED,
  removeRepos,
  workflow,
} from "../test/fixture.ts";
import { IGNORE_RULES } from "./ignore-rules.ts";
import * as library from "./index.ts";
import { runDoctor } from "./run.ts";
import { fetchTags, type TagsResult } from "./tags.ts";
import { sortVersions } from "./version.ts";

/** This package's own version. */
const { version: VERSION } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "../package.json"), "utf8")
) as { version: string };

/** The setup guide's address. */
const DOCS =
  "https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md";

/** Skips of the hooks a repo with no `typecheck` script is asked for. */
const SKIPPED_HOOKS = {
  "hooks/commit-msg": "lefthook runs it",
  "hooks/pre-commit": "lefthook runs it",
};

/**
 * Runs the command on a repo, with fabricated tags.
 *
 * @returns The exit code and what it printed.
 */
function run({
  argv = [],
  cwd,
  env = ENV,
  tags = { released: RELEASED },
}: {
  /** The arguments. */
  argv?: string[];

  /** The folder to run in. */
  cwd: string;

  /** The environment. */
  env?: NodeJS.ProcessEnv;

  /** The kit's releases. */
  tags?: TagsResult;
}): { code: number; stderr: string; stdout: string } {
  let stderr = "";
  let stdout = "";

  const code = runDoctor({
    argv,
    cwd,
    env,
    readTags: () => tags,
    stderr: (text) => {
      stderr += text;
    },
    stdout: (text) => {
      stdout += text;
    },
  });

  return { code, stderr, stdout };
}

describe("runDoctor", () => {
  afterEach(removeRepos);

  test("prints each group, with what to do about each piece", () => {
    // Given - a private repo with one piece of each state, and a wrong pin
    const root = makeRepo({
      ".github/workflows/ci.yml": workflow(
        `jjloneman/jj-kit/actions/setup@${OLD_SHA} # setup@0.1.0`,
        "jjloneman/jj-kit/actions/pack-release@main",
        `jjloneman/jj-kit/actions/require-changeset@${OLD_SHA}` +
          " # require-changeset@0.2.0"
      ),
      "AGENTS.md": "",
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-eslint-config": "0.2.0",
          "@jjloneman/jj-kit-prettier-config": "0.1.0",
        },
        "jj-kit": {
          skip: { "@jjloneman/jj-kit-git-hooks": "the repo uses lefthook" },
        },
        scripts: { check: "eslint .", format: "prettier --write ." },
      }),
    });

    // When - the command runs from a folder inside it
    const { code, stderr, stdout } = run({
      argv: ["--private"],
      cwd: path.join(root, ".github"),
    });

    // Then - the report is whole
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });

    expect(stdout).toBe(
      `jj-kit-doctor ${VERSION} (${NEWER_DOCTOR} is out, and may know more pieces)

${path.basename(root)}: 2 outdated, 3 missing, 4 in use, 1 skipped, 9 not applicable

Outdated
  @jjloneman/jj-kit-prettier-config       0.1.0 -> 0.2.0
    in package.json, 0.1.0
    set 0.2.0 in package.json
    ${DOCS}#jj-kit-prettier-config
  setup                                   0.1.0 -> 0.2.0
    in .github/workflows/ci.yml:6, 0.1.0
    uses: jjloneman/jj-kit/actions/setup@${NEW_SHA} # setup@0.2.0
    ${DOCS}#setup

Missing
  @jjloneman/jj-kit-agents-conventions    0.2.0
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-conventions@0.2.0
    ${DOCS}#jj-kit-agents-conventions
  @jjloneman/jj-kit-agents-size           0.2.0
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-size@0.2.0
    ${DOCS}#jj-kit-agents-size
  pr-title                                0.2.0
    uses: jjloneman/jj-kit/actions/pr-title@${NEW_SHA} # pr-title@0.2.0
    ${DOCS}#pr-title

In use
  @jjloneman/jj-kit-eslint-config         0.2.0
  @jjloneman/jj-kit-eslint-plugin         through @jjloneman/jj-kit-eslint-config
  pack-release                            version unknown
    in .github/workflows/ci.yml:7, version unknown, Renovate can't update this pin
    uses: jjloneman/jj-kit/actions/pack-release@${NEW_SHA} # pack-release@0.2.0
  require-changeset                       0.2.0
    in .github/workflows/ci.yml:8, 0.2.0, its commit isn't that version's
    uses: jjloneman/jj-kit/actions/require-changeset@${NEW_SHA} # require-changeset@0.2.0

Skipped
  @jjloneman/jj-kit-git-hooks             the repo uses lefthook
    ${DOCS}#jj-kit-git-hooks

Not applicable
  @jjloneman/create-jj-kit                starts a new repo, so an existing one never needs it
    ${DOCS}#create-jj-kit
  @jjloneman/jj-kit-changesets-changelog  needs Changesets: no .changeset/config.json
    ${DOCS}#jj-kit-changesets-changelog
  @jjloneman/jj-kit-readme-badges         works in public repos only
    ${DOCS}#jj-kit-readme-badges
  @jjloneman/jj-kit-tsconfig              no TypeScript
    ${DOCS}#jj-kit-tsconfig
  @jjloneman/jj-kit-vitest-config         no Vitest
    ${DOCS}#jj-kit-vitest-config
  @jjloneman/jj-kit-zsh-lint              no zsh files outside dot folders
    ${DOCS}#jj-kit-zsh-lint
  owner-approval                          needs Changesets: no .changeset/config.json
    ${DOCS}#owner-approval
  version-or-release                      needs Changesets: no .changeset/config.json
    ${DOCS}#pack-release-and-version-or-release
  scorecard                               works in public repos only
    ${DOCS}#scorecard

Ignore rules: 7 in place, 2 not applicable

Check script: 1 to fix, 1 in place, 6 not applicable
  check/format  the check script isn't seen to run prettier
    add && pnpm run format to package.json's check script

Git hooks: 3 not applicable

Note: Each step is only the first; its link has the rest, such as what to delete.

Note: Renovate updates the kit's action and workflow pins only through the kit's preset, which ${DOCS}#actions sets up.
`
    );
  });

  test("prints what to update first, the files to replace and no versions", () => {
    // Given - an old config, a copied Scorecard step and no tags
    const root = makeRepo({
      ".github/workflows/ci.yml": workflow("ossf/scorecard-action@v2"),
      "package.json": JSON.stringify({
        devDependencies: { "@jjloneman/jj-kit-eslint-config": "0.2.0" },
      }),
    });

    // When - the command runs with no tags
    const { stdout } = run({ cwd: root, tags: { error: "offline" } });

    // Then - the row has each line, in order
    expect(stdout).toContain(`jj-kit-doctor ${VERSION}\n`);

    expect(stdout).toContain(
      `  scorecard                               version unknown (public repos only)
    may replace .github/workflows/ci.yml:6
    needs @jjloneman/jj-kit-eslint-config 0.3.1 or later
    uses: jjloneman/jj-kit/.github/workflows/scorecard.yml@<sha> # scorecard@<version>
`
    );
  });

  test("prints what a current piece needs", () => {
    // Given - the latest Scorecard pin, beside a config too old for it
    const root = makeRepo({
      ".github/workflows/ci.yml": [
        "jobs:",
        "  a:",
        "    uses: jjloneman/jj-kit/.github/workflows/scorecard.yml" +
          `@${NEW_SHA} # scorecard@0.2.0`,
      ].join("\n"),
      "package.json": JSON.stringify({
        devDependencies: { "@jjloneman/jj-kit-eslint-config": "0.2.0" },
      }),
    });

    // When - the command runs
    const { stdout } = run({ cwd: root });

    // Then - the need is under its row
    expect(stdout).toContain(
      `  scorecard                               0.2.0
    needs @jjloneman/jj-kit-eslint-config 0.3.1 or later
`
    );
  });

  test("says nothing of a newer version when it's the latest", () => {
    // Given - a bare repo, and tags whose latest doctor is this one
    const root = makeRepo({ "package.json": "{}" });

    const released = new Map([
      ...RELEASED,
      ["@jjloneman/jj-kit-doctor", new Map([[VERSION, NEW_SHA]])],
    ]);

    // When - the command runs
    const { stdout } = run({ cwd: root, tags: { released } });

    // Then - the heading is its version alone
    expect(stdout.split("\n")[0]).toBe(`jj-kit-doctor ${VERSION}`);
  });

  test("prints JSON, with its problems on standard error too", () => {
    // Given - a repo with a broken workflow
    const root = makeRepo({ ".github/workflows/bad.yml": "a: [1\nb: 2" });

    // When - the command runs with and without tags
    const known = run({ argv: ["--json"], cwd: root });

    const unknown = run({
      argv: ["--json"],
      cwd: root,
      tags: { released: new Map() },
    });

    // Then - the JSON parses, and names its own version and the latest
    const report = JSON.parse(known.stdout) as Report;

    expect(report).toMatchObject({
      doctor: { latest: NEWER_DOCTOR, version: VERSION },
      kit: "jjloneman/jj-kit",
      latestKnown: true,
    });

    expect(report.problems).toHaveLength(1);

    expect(known).toMatchObject({
      code: 0,
      stderr: `jj-kit-doctor: ${report.problems.join("")}\n`,
    });

    expect(JSON.parse(unknown.stdout)).toMatchObject({
      doctor: { latest: null },
    });
  });

  test.each([
    { argv: ["--nope"], description: "an unknown option" },
    { argv: ["somewhere"], description: "an argument" },
  ])("exits 2 with its usage on $description", ({ argv }) => {
    // Given - a bad invocation

    // When - the command runs
    const { code, stderr, stdout } = run({ argv, cwd: makeRepo({}) });

    // Then - it says how to run it, and reports nothing
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });

    expect(stderr).toContain(
      "usage: jj-kit-doctor [--check] [--json] [--private]"
    );
  });

  test("fails the check on a missing piece, without looking up versions", () => {
    // Given - a private repo that lacks five pieces and skips two of them
    const root = makeRepo({
      "package.json": JSON.stringify({
        "jj-kit": { skip: { "pr-title": "no CI yet", setup: "no CI yet" } },
      }),
    });

    const lookups: string[] = [];
    let stderr = "";
    let stdout = "";

    // When - the check runs, with a reader that notes each lookup
    const code = runDoctor({
      argv: ["--check", "--private"],
      cwd: root,
      env: ENV,
      readTags: () => {
        lookups.push("read");

        return { released: RELEASED };
      },
      stderr: (text) => {
        stderr += text;
      },
      stdout: (text) => {
        stdout += text;
      },
    });

    // Then - it exits 1, lists what fails, and never read the tags
    expect({ code, lookups, stderr }).toEqual({
      code: 1,
      lookups: [],
      stderr: "jj-kit-doctor: the check failed\n",
    });

    expect(stdout.replace(/Not applicable\n.*?\n\n/su, "")).toBe(
      `jj-kit-doctor ${VERSION}

${path.basename(root)}: 0 outdated, 3 missing, 0 in use, 2 skipped, 14 not applicable

Missing
  @jjloneman/jj-kit-agents-conventions    version unknown
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-conventions
    ${DOCS}#jj-kit-agents-conventions
  @jjloneman/jj-kit-git-hooks             version unknown
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-git-hooks prettier
    ${DOCS}#jj-kit-git-hooks
  @jjloneman/jj-kit-prettier-config       version unknown
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-prettier-config prettier
    ${DOCS}#jj-kit-prettier-config

Skipped
  pr-title                                no CI yet
    ${DOCS}#pr-title
  setup                                   no CI yet
    ${DOCS}#setup

Ignore rules: 6 in place, 3 not applicable

Check script: 8 not applicable

Git hooks: 3 not applicable

Fails --check
  @jjloneman/jj-kit-agents-conventions is missing; set it up, or list it in package.json's jj-kit.skip with a reason
  @jjloneman/jj-kit-git-hooks is missing; set it up, or list it in package.json's jj-kit.skip with a reason
  @jjloneman/jj-kit-prettier-config is missing; set it up, or list it in package.json's jj-kit.skip with a reason

Note: The latest versions are unknown: --check doesn't look them up.

Note: Each step is only the first; its link has the rest, such as what to delete.
`
    );
  });

  test("passes the check once every missing piece is skipped, and the plain command never fails", () => {
    // Given - a private repo that lacks five pieces, and one that skips them
    const bare = makeRepo({ "package.json": "{}" });

    const skipping = makeRepo({
      "package.json": JSON.stringify({
        "jj-kit": {
          skip: {
            "@jjloneman/jj-kit-agents-conventions": "why",
            "@jjloneman/jj-kit-git-hooks": "why",
            "@jjloneman/jj-kit-prettier-config": "why",
            "pr-title": "why",
            setup: "why",
          },
        },
      }),
    });

    // When - the plain command runs on the first, and the check on the second
    const plain = run({ argv: ["--private"], cwd: bare });
    const check = run({ argv: ["--check", "--private"], cwd: skipping });

    // Then - both exit 0, and neither lists a failure
    expect([plain.code, check.code]).toEqual([0, 0]);
    expect(plain.stdout + check.stdout).not.toContain("Fails --check");
    expect(plain.stderr + check.stderr).toBe("");
  });

  test("lists each ignore rule to fix, with its steps, and what's skipped", () => {
    // Given - a private repo that tracks its editor settings, keeps logs on
    // purpose and lacks a rule for node_modules
    const root = makeRepo({
      ".gitignore": FULL_IGNORE.replace(/^(?:\.vscode|\*|node).*\n/gmu, ""),
      ".vscode/settings.json": "{}",
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-git-hooks": "0.2.0",
          "@jjloneman/jj-kit-prettier-config": "0.2.0",
        },
        "jj-kit": {
          skip: {
            "@jjloneman/jj-kit-agents-conventions": "no agents yet",
            "*.log": "sample logs",
            ...SKIPPED_HOOKS,
            "pr-title": "no CI yet",
            setup: "no CI yet",
          },
        },
      }),
    });

    git({ args: ["add", "--all"], cwd: root });

    // When - it's reported on and checked
    const plain = run({ argv: ["--private"], cwd: root });
    const check = run({ argv: ["--check", "--private"], cwd: root });

    // Then - only the check fails, and it lists the same two rules
    expect([plain.code, check.code]).toEqual([0, 1]);

    expect(plain.stdout)
      .toContain(`Ignore rules: 2 to fix, 1 skipped, 3 in place, 3 not applicable; take each step from the repo's root
  .vscode/settings.json  not ignored, and tracked
    add this line to .gitignore: .vscode/settings.json
    back up .vscode/settings.json first: moving between commits across this change can delete it, and so can pulling it in another clone
    git rm --cached -- .vscode/settings.json
  node_modules/          not ignored
    add this line to .gitignore: node_modules/
  *.log                  skipped: sample logs
`);

    expect(check.stdout).toContain(`Fails --check
  .vscode/settings.json is not ignored, and tracked; take its steps, or list it in package.json's jj-kit.skip with a reason
  node_modules/ is not ignored; take its steps, or list it in package.json's jj-kit.skip with a reason
`);
  });

  test("fails the check when git can't answer, and leaves the part out", () => {
    // Given - a private repo with nothing else to fix, and no git to run
    const root = makeRepo({
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-git-hooks": "0.2.0",
          "@jjloneman/jj-kit-prettier-config": "0.2.0",
        },
        "jj-kit": {
          skip: {
            "@jjloneman/jj-kit-agents-conventions": "no agents yet",
            ...SKIPPED_HOOKS,
            "pr-title": "no CI yet",
            setup: "no CI yet",
          },
        },
      }),
    });

    const env = { ...ENV, PATH: path.join(root, "nowhere") };

    // When - it's reported on and checked
    const plain = run({ argv: ["--private"], cwd: root, env });
    const check = run({ argv: ["--check", "--private"], cwd: root, env });

    // Then - only the check fails, and both say why the rules are unknown
    expect([plain.code, check.code]).toEqual([0, 1]);
    expect(plain.stdout).not.toContain("Ignore rules:");
    expect(plain.stdout).toContain("Note: The ignore rules are unknown: ");
    expect(check.stdout).toContain("  the ignore rules can't be checked: ");
  });

  test("lists each git hook to fix, with its steps, and what's skipped", () => {
    // Given - a private repo whose hooks package is older than commit-msg
    const root = makeRepo({
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-git-hooks": "0.4.0",
          "@jjloneman/jj-kit-prettier-config": "0.2.0",
        },
        "jj-kit": {
          skip: {
            "@jjloneman/jj-kit-agents-conventions": "no agents yet",
            "hooks/pre-commit": "lefthook runs it",
            "pr-title": "no CI yet",
            setup: "no CI yet",
          },
        },
        scripts: { check: "prettier --check ." },
      }),
    });

    // When - it's reported on and checked
    const plain = run({ argv: ["--private"], cwd: root });
    const check = run({ argv: ["--check", "--private"], cwd: root });

    // Then - only the check fails, and both print the hook's steps
    expect([plain.code, check.code]).toEqual([0, 1]);

    const section = String.raw`Git hooks: 1 to fix, 1 skipped, 1 not applicable; take each step from the repo's root
  hooks/commit-msg  .githooks/commit-msg is missing, and jj-kit-commit-msg needs @jjloneman/jj-kit-git-hooks 0.5.0 or later
    set @jjloneman/jj-kit-git-hooks to 0.5.0 or later in package.json, then install it
    mkdir -p .githooks && printf '#!/bin/sh\nexec pnpm exec jj-kit-commit-msg "$@"\n' > .githooks/commit-msg && chmod +x .githooks/commit-msg
  hooks/pre-commit  skipped: lefthook runs it
`;

    expect(plain.stdout).toContain(section);
    expect(check.stdout).toContain(section);

    expect(check.stdout).toContain(`Fails --check
  hooks/commit-msg: .githooks/commit-msg is missing, and jj-kit-commit-msg needs @jjloneman/jj-kit-git-hooks 0.5.0 or later; take its steps, or list hooks/commit-msg in package.json's jj-kit.skip with a reason
`);
  });

  test("prints what fails as JSON, with or without the check", () => {
    // Given - a private repo that skips a piece with no reason
    const root = makeRepo({
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-git-hooks": "0.2.0",
          "@jjloneman/jj-kit-prettier-config": "0.2.0",
        },
        "jj-kit": {
          skip: {
            "@jjloneman/jj-kit-agents-conventions": "no agents yet",
            ...SKIPPED_HOOKS,
            "pr-title": "no CI yet",
            setup: "",
          },
        },
        scripts: { check: "prettier --check ." },
      }),
    });

    // When - it's reported as JSON both ways
    const plain = run({ argv: ["--json", "--private"], cwd: root });
    const check = run({ argv: ["--check", "--json", "--private"], cwd: root });

    // Then - both list the failure, and only the check exits 1 for it
    const failures = [
      "package.json's jj-kit.skip gives setup no reason; say why the repo " +
        "leaves it out",
    ];

    expect([plain.code, check.code]).toEqual([0, 1]);

    expect(JSON.parse(plain.stdout)).toMatchObject({
      failures,
      latestKnown: true,
    });

    expect(JSON.parse(check.stdout)).toMatchObject({
      doctor: { latest: null },
      failures,
      latestKnown: false,
    });
  });

  test("exits 2 under the check too, on a repo it can't read", () => {
    // Given - a repo whose manifest doesn't parse

    // When - the check runs
    const { code, stderr } = run({
      argv: ["--check"],
      cwd: makeRepo({ "package.json": "{" }),
    });

    // Then - it's an error, not a failed check
    expect(code).toBe(2);
    expect(stderr).toContain("package.json: can't be parsed");
  });

  test.each([
    {
      description: "a repo it can't read",
      error: "package.json: can't be parsed",
      files: { "package.json": "{" },
    },
    {
      description: "jj-kit itself",
      error: "this is jj-kit itself",
      files: {
        "package.json": '{ "name": "jj-kit" }',
        "packages/doctor/package.json": "{}",
      },
    },
  ])("exits 2 on $description", ({ error, files }) => {
    // Given - the repo

    // When - the command runs
    const { code, stderr, stdout } = run({ cwd: makeRepo(files) });

    // Then - it says why, and reports nothing
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
    expect(stderr).toContain(`jj-kit-doctor: ${error}`);
  });

  test("reports on another repo that shares jj-kit's name", () => {
    // Given - a repo by that name, without the kit's source

    // When - the command runs
    const { code, stderr } = run({
      cwd: makeRepo({ "package.json": '{ "name": "jj-kit" }' }),
    });

    // Then - it's reported on like any other
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
  });

  test("lets a bug through", () => {
    // Given - a reader that throws an error of no known kind

    // When - the command runs

    // Then - the error comes through
    expect(() =>
      runDoctor({
        argv: [],
        cwd: makeRepo({}),
        env: {},
        readTags: () => {
          throw new TypeError("a bug");
        },
        stderr: () => undefined,
        stdout: () => undefined,
      })
    ).toThrow("a bug");
  });
});

describe("index", () => {
  test("exports the command, and the data create-jj-kit reads", () => {
    // Given - the library

    // When - its exports are listed

    // Then - there are no others
    expect({ ...library }).toEqual({
      fetchTags,
      IGNORE_RULES,
      runDoctor,
      sortVersions,
    });
  });
});
