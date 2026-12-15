import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import type { Report } from "./inspect.ts";
import type { TagsResult } from "./tags.ts";

import {
  makeRepo,
  NEW_SHA,
  OLD_SHA,
  RELEASED,
  removeRepos,
  workflow,
} from "../test/fixture.ts";
import * as library from "./index.ts";
import { runDoctor } from "./run.ts";

/** This package's own version. */
const { version: VERSION } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, "../package.json"), "utf8")
) as { version: string };

/** The setup guide's address. */
const DOCS =
  "https://github.com/jjloneman/jj-kit/blob/main/docs/references/consuming.md";

afterEach(() => {
  removeRepos();
});

/**
 * Runs the command on a repo, with fabricated tags.
 *
 * @returns The exit code and what it printed.
 */
function run({
  argv = [],
  cwd,
  tags = { released: RELEASED },
}: {
  /** The arguments. */
  argv?: string[];

  /** The folder to run in. */
  cwd: string;

  /** The kit's releases. */
  tags?: TagsResult;
}): { code: number; stderr: string; stdout: string } {
  let stderr = "";
  let stdout = "";
  const code = runDoctor({
    argv,
    cwd,
    env: {},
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
          "@jjloneman/jj-kit-git-hooks": "0.2.0",
          "@jjloneman/jj-kit-prettier-config": "0.1.0",
        },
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
      `jj-kit-doctor ${VERSION} (0.2.0 is out, and may know more pieces)

${path.basename(root)}: 2 outdated, 1 missing, 5 in use, 6 not applicable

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
  @jjloneman/jj-kit-agents-size           0.2.0
    pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-size@0.2.0
    ${DOCS}#jj-kit-agents-size

In use
  @jjloneman/jj-kit-eslint-config         0.2.0
  @jjloneman/jj-kit-eslint-plugin         through @jjloneman/jj-kit-eslint-config
  @jjloneman/jj-kit-git-hooks             0.2.0
  pack-release                            version unknown
    in .github/workflows/ci.yml:7, version unknown, Renovate can't update this pin
    uses: jjloneman/jj-kit/actions/pack-release@${NEW_SHA} # pack-release@0.2.0
  require-changeset                       0.2.0
    in .github/workflows/ci.yml:8, 0.2.0, its commit isn't that version's
    uses: jjloneman/jj-kit/actions/require-changeset@${NEW_SHA} # require-changeset@0.2.0

Not applicable
  @jjloneman/jj-kit-changesets-changelog  needs Changesets: no .changeset/config.json
    ${DOCS}#jj-kit-changesets-changelog
  @jjloneman/jj-kit-readme-badges         works in public repos only
    ${DOCS}#jj-kit-readme-badges
  @jjloneman/jj-kit-tsconfig              no TypeScript
    ${DOCS}#jj-kit-tsconfig
  owner-approval                          needs Changesets: no .changeset/config.json
    ${DOCS}#owner-approval
  version-or-release                      needs Changesets: no .changeset/config.json
    ${DOCS}#pack-release-and-version-or-release
  scorecard                               works in public repos only
    ${DOCS}#scorecard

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
      doctor: { latest: "0.2.0", version: VERSION },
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
    expect(stderr).toContain("usage: jj-kit-doctor [--json] [--private]");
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
  test("exports the command", () => {
    // Given - the library
    // When - its exports are listed
    // Then - the command's function is the only one
    expect({ ...library }).toEqual({ runDoctor });
  });
});
