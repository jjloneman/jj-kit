import { afterEach, describe, expect, test } from "vitest";

import {
  NEW_SHA,
  OLD_SHA,
  pick,
  RELEASED,
  removeRepos,
  reportOn,
  workflow,
} from "../test/fixture.ts";

/** The root manifest of a repo that uses TypeScript, ESLint and Vitest. */
const MANIFEST = JSON.stringify({
  devDependencies: { eslint: "10.0.0", typescript: "6.0.0", vitest: "5.0.4" },
});

/** Changesets' config, with a changelog script of the repo's own. */
const CHANGESETS = JSON.stringify({ changelog: ["./changelog.mjs", {}] });

/** A repo that could use every piece, and uses none. */
const BARE = {
  ".changeset/config.json": CHANGESETS,
  "AGENTS.md": "",
  "lib/mod.zsh": "",
  "package.json": MANIFEST,
  "README.md": "",
};

/** The workflow file the tests pin actions in. */
const CI = ".github/workflows/ci.yml";

/** A workflow that calls the kit's Scorecard at its latest version. */
const SCORECARD = [
  "jobs:",
  "  a:",
  "    uses: jjloneman/jj-kit/.github/workflows/scorecard.yml" +
    `@${NEW_SHA} # scorecard@0.2.0`,
].join("\n");

/**
 * Builds a root manifest that dev-depends on one package.
 *
 * @returns The manifest's text.
 */
function dependsOn({
  name,
  spec,
}: {
  /** The package's name. */
  name: string;

  /** Its range. */
  spec: string;
}): string {
  return JSON.stringify({ devDependencies: { [name]: spec } });
}

describe("inspect", () => {
  afterEach(removeRepos);

  test("says every piece is missing where each could be used", () => {
    // Given - a repo that uses none

    // When - it's reported on
    const { notes, pieces, problems } = reportOn({ files: BARE });

    // Then - only the plugin, which the config brings, isn't missing
    expect(
      pieces.filter(({ state }) => state !== "missing").map(({ name }) => name)
    ).toEqual(["@jjloneman/create-jj-kit", "@jjloneman/jj-kit-eslint-plugin"]);

    expect(problems).toEqual([]);

    expect(notes).toEqual([
      "Each step is only the first; its link has the rest, such as what to " +
        "delete.",
      expect.stringContaining("Renovate updates"),
    ]);
  });

  test("says why nothing applies to an empty repo", () => {
    // Given - a private repo with no files

    // When - it's reported on
    const { notes, pieces } = reportOn({ files: {}, isPrivate: true });

    // Then - each piece gives its reason, with no next step
    expect(
      pieces.map(({ name, next, reason, state }) => [name, state, reason, next])
    ).toEqual(
      [
        ["@jjloneman/create-jj-kit", "no package.json"],
        ["@jjloneman/jj-kit-agents-conventions", "no package.json"],
        ["@jjloneman/jj-kit-agents-size", "no package.json"],
        ["@jjloneman/jj-kit-changesets-changelog", "no package.json"],
        ["@jjloneman/jj-kit-eslint-config", "no package.json"],
        ["@jjloneman/jj-kit-eslint-plugin", "no package.json"],
        ["@jjloneman/jj-kit-git-hooks", "no package.json"],
        ["@jjloneman/jj-kit-prettier-config", "no package.json"],
        ["@jjloneman/jj-kit-readme-badges", "works in public repos only"],
        ["@jjloneman/jj-kit-tsconfig", "no package.json"],
        ["@jjloneman/jj-kit-vitest-config", "no package.json"],
        ["@jjloneman/jj-kit-zsh-lint", "no package.json"],
        ["owner-approval", "needs Changesets: no .changeset/config.json"],
        ["pack-release", "needs Changesets: no .changeset/config.json"],
        ["pr-title", "no package.json"],
        ["require-changeset", "needs Changesets: no .changeset/config.json"],
        ["setup", "no package.json"],
        ["version-or-release", "needs Changesets: no .changeset/config.json"],
        ["scorecard", "works in public repos only"],
      ].map(([name, reason]) => [name, "not-applicable", reason, null])
    );

    expect(notes).toEqual([]);
  });

  test("says what each package needs beyond a package.json", () => {
    // Given - a public repo with an empty manifest

    // When - it's reported on
    const { pieces } = reportOn({ files: { "package.json": "{}" } });

    // Then - each package that doesn't apply says what's missing
    expect(
      pieces
        .filter(
          ({ kind, state }) => kind === "package" && state === "not-applicable"
        )
        .map(({ name, reason }) => [name, reason])
    ).toEqual([
      [
        "@jjloneman/create-jj-kit",
        "starts a new repo, so an existing one never needs it",
      ],
      ["@jjloneman/jj-kit-agents-size", "no AGENTS.md"],
      [
        "@jjloneman/jj-kit-changesets-changelog",
        "needs Changesets: no .changeset/config.json",
      ],
      ["@jjloneman/jj-kit-eslint-config", "no ESLint or TypeScript"],
      [
        "@jjloneman/jj-kit-eslint-plugin",
        "comes with @jjloneman/jj-kit-eslint-config",
      ],
      ["@jjloneman/jj-kit-readme-badges", "no README.md"],
      ["@jjloneman/jj-kit-tsconfig", "no TypeScript"],
      ["@jjloneman/jj-kit-vitest-config", "no Vitest"],
      ["@jjloneman/jj-kit-zsh-lint", "no zsh files outside dot folders"],
    ]);
  });

  test.each([
    { description: "a .zsh file", file: "lib/mod.zsh" },
    { description: "a theme", file: "themes/mine.zsh-theme" },
    { description: "a dotted startup file", file: ".zshrc" },
    { description: "an undotted startup file", file: "home/zshenv" },
  ])("offers the zsh linter to a repo with $description", ({ file }) => {
    // Given - a repo whose only zsh is that file

    // When - it's reported on
    const report = reportOn({ files: { [file]: "", "package.json": "{}" } });

    // Then - the linter is missing from it
    expect(pick({ name: "@jjloneman/jj-kit-zsh-lint", report }).state).toBe(
      "missing"
    );
  });

  test("offers no package to a repo with no package.json", () => {
    // Given - a public repo with files the packages work on, but no manifest

    // When - it's reported on
    const { pieces } = reportOn({
      files: { "AGENTS.md": "", "README.md": "", "tsconfig.json": "{}" },
    });

    // Then - only Scorecard, which needs none, could be used
    expect(
      pieces.filter(({ state }) => state === "missing").map(({ name }) => name)
    ).toEqual(["scorecard"]);
  });

  test("gives a missing package's command, with the peers it lacks", () => {
    // Given - a workspace with TypeScript and ESLint, but no jiti

    // When - it's reported on
    const report = reportOn({
      files: {
        "package.json": MANIFEST,
        "packages/a/package.json": "{}",
        "pnpm-workspace.yaml": "packages: ['packages/*']",
      },
    });

    // Then - the command names only the missing peer
    expect(pick({ name: "@jjloneman/jj-kit-eslint-config", report }).next).toBe(
      "pnpm add --save-dev --save-exact --workspace-root " +
        "@jjloneman/jj-kit-eslint-config@0.2.0 jiti"
    );
  });

  test("names the TypeScript the kit supports when a repo has none", () => {
    // Given - a repo with a tsconfig.json, but no dependency

    // When - it's reported on
    const report = reportOn({
      files: { "package.json": "{}", "tsconfig.json": "{}" },
    });

    // Then - the command asks for that TypeScript, not the newest
    expect(pick({ name: "@jjloneman/jj-kit-tsconfig", report }).next).toBe(
      "pnpm add --save-dev --save-exact @jjloneman/jj-kit-tsconfig@0.2.0 " +
        "@types/node typescript@6.0.x"
    );
  });

  test.each([
    {
      description: "a dev dependency",
      field: "devDependencies",
      flag: " --save-dev",
    },
    { description: "a dependency", field: "dependencies", flag: "" },
  ])(
    "installs the changelog beside Changesets as $description",
    ({ field, flag }) => {
      // Given - a repo that has the Changesets CLI in that field

      // When - it's reported on
      const report = reportOn({
        files: {
          ".changeset/config.json": "{}",
          "package.json": JSON.stringify({
            [field]: { "@changesets/cli": "3.0.3" },
          }),
        },
      });

      // Then - the package goes in the same one
      expect(
        pick({ name: "@jjloneman/jj-kit-changesets-changelog", report }).next
      ).toBe(
        `pnpm add${flag} --save-exact ` +
          "@jjloneman/jj-kit-changesets-changelog@0.2.0"
      );
    }
  );

  test("says which version to set where, and lists every place", () => {
    // Given - one package at two versions

    // When - it's reported on
    const name = "@jjloneman/jj-kit-tsconfig";

    const report = reportOn({
      files: {
        "package.json": dependsOn({ name, spec: "0.2.0" }),
        "packages/a/package.json": dependsOn({ name, spec: "^0.1.0" }),
        "pnpm-workspace.yaml": "packages: ['packages/*']",
      },
    });

    // Then - the oldest counts, and only its file needs the change
    expect(pick({ name, report })).toMatchObject({
      latest: "0.2.0",
      next: "set 0.2.0 in packages/a/package.json",
      places: [{ version: "0.2.0" }, { version: "0.1.0" }],
      state: "outdated",
      version: "0.1.0",
    });
  });

  test("counts a package with no readable version as in use", () => {
    // Given - a workspace spec

    // When - it's reported on
    const name = "@jjloneman/jj-kit-tsconfig";

    const report = reportOn({
      files: { "package.json": dependsOn({ name, spec: "workspace:*" }) },
    });

    // Then - its version is unknown, with nothing to do
    expect(pick({ name, report })).toMatchObject({
      next: null,
      state: "in-use",
      version: null,
    });
  });

  test("says to replace a package under its old name", () => {
    // Given - the changelog package's old name

    // When - it's reported on
    const report = reportOn({
      files: {
        "package.json": dependsOn({
          name: "@jjloneman/kit-changesets-changelog",
          spec: "0.2.0",
        }),
      },
    });

    // Then - it's outdated whatever its version
    expect(
      pick({ name: "@jjloneman/jj-kit-changesets-changelog", report })
    ).toMatchObject({
      next:
        "replace @jjloneman/kit-changesets-changelog with " +
        "@jjloneman/jj-kit-changesets-changelog@0.2.0 in package.json",
      state: "outdated",
    });
  });

  test("says the plugin is in use through the config", () => {
    // Given - the config alone

    // When - it's reported on
    const report = reportOn({
      files: {
        "package.json": dependsOn({
          name: "@jjloneman/jj-kit-eslint-config",
          spec: "0.2.0",
        }),
      },
    });

    // Then - the plugin counts, with the config as its reason
    expect(
      pick({ name: "@jjloneman/jj-kit-eslint-plugin", report })
    ).toMatchObject({
      reason: "through @jjloneman/jj-kit-eslint-config",
      state: "in-use",
    });
  });

  test("gives an outdated action's whole pin", () => {
    // Given - an action pinned at its first version

    // When - it's reported on
    const report = reportOn({
      files: {
        [CI]: workflow(
          `jjloneman/jj-kit/actions/setup@${OLD_SHA} # setup@0.1.0`
        ),
      },
    });

    // Then - the next step is the latest pin
    expect(pick({ name: "setup", report })).toMatchObject({
      next: `uses: jjloneman/jj-kit/actions/setup@${NEW_SHA} # setup@0.2.0`,
      places: [{ file: CI, line: 6, shaMatches: true, version: "0.1.0" }],
      state: "outdated",
    });
  });

  test.each([
    {
      description: "a commit that isn't its comment's version",
      shaMatches: false,
      uses: `jjloneman/jj-kit/actions/setup@${OLD_SHA} # setup@0.2.0`,
    },
    {
      description: "a branch",
      shaMatches: null,
      uses: "jjloneman/jj-kit/actions/setup@main",
    },
  ])("gives the whole pin for $description", ({ shaMatches, uses }) => {
    // Given - a pin that's in use, but wrong

    // When - it's reported on
    const report = reportOn({ files: { [CI]: workflow(uses) } });

    // Then - it gets the right pin
    expect(pick({ name: "setup", report })).toMatchObject({
      next: `uses: jjloneman/jj-kit/actions/setup@${NEW_SHA} # setup@0.2.0`,
      places: [{ shaMatches }],
      state: "in-use",
    });
  });

  test("reads a reusable workflow's pin, with nothing to do once current", () => {
    // Given - a current Scorecard pin

    // When - it's reported on
    const report = reportOn({ files: { [CI]: SCORECARD } });

    // Then - it's in use
    expect(pick({ name: "scorecard", report })).toMatchObject({
      next: null,
      state: "in-use",
      version: "0.2.0",
    });
  });

  test.each([
    {
      description: "too old",
      reason: "needs @jjloneman/jj-kit-eslint-config 0.3.1 or later",
      spec: "0.3.0",
    },
    { description: "new enough", reason: null, spec: "0.3.1" },
    { description: "unknown", reason: null, spec: "workspace:*" },
  ])(
    "checks Scorecard's minimum when the config is $description",
    ({ reason, spec }) => {
      // Given - the config alone, and beside a current Scorecard pin
      const files = {
        "package.json": dependsOn({
          name: "@jjloneman/jj-kit-eslint-config",
          spec,
        }),
      };

      // When - each is reported on
      const without = reportOn({ files });
      const current = reportOn({ files: { ...files, [CI]: SCORECARD } });

      // Then - both say what Scorecard needs, if anything
      expect(pick({ name: "scorecard", report: without })).toMatchObject({
        reason,
        state: "missing",
      });

      expect(pick({ name: "scorecard", report: current })).toMatchObject({
        reason,
        state: "in-use",
      });
    }
  );

  test("names the repo's own files a piece may replace", () => {
    // Given - a copy of each, and a hook that already runs the kit

    // When - it's reported on
    const report = reportOn({
      files: {
        ...BARE,
        ".githooks/pre-commit": "pnpm exec jj-kit-pre-commit\n",
        ".githooks/pre-push": "pnpm typecheck\n",
        ".github/actions/setup/action.yml": "",
        ".prettierrc.json": "{}",
        [CI]: workflow(
          "changesets/action@v2",
          "ossf/scorecard-action@v2",
          "changesets/actionable@v1",
          "changesets/action/version@v2"
        ),
        "eslint-rules/pinned-uses.ts": "",
        "eslint.config.ts": "",
        "scripts/check-agents-size.sh": "",
        "scripts/lint.zsh": "",
        "tsconfig.json": '{ "extends": "@jjloneman/jj-kit-tsconfig/lib.json" }',
        "vitest.config.ts": "",
      },
    });

    // Then - each is listed under its piece, and only the linked ones aren't
    expect(
      Object.fromEntries(
        report.pieces
          .filter(({ copies }) => copies.length > 0)
          .map(({ copies, name }) => [name, copies])
      )
    ).toEqual({
      "@jjloneman/jj-kit-agents-size": ["scripts/check-agents-size.sh"],
      "@jjloneman/jj-kit-changesets-changelog": [".changeset/changelog.mjs"],
      "@jjloneman/jj-kit-eslint-config": [
        "eslint.config.ts",
        "eslint-rules/pinned-uses.ts",
      ],
      "@jjloneman/jj-kit-git-hooks": [".githooks/pre-push"],
      "@jjloneman/jj-kit-prettier-config": [".prettierrc.json"],
      "@jjloneman/jj-kit-vitest-config": ["vitest.config.ts"],
      "@jjloneman/jj-kit-zsh-lint": ["scripts/lint.zsh"],
      "pack-release": [`${CI}:6`, `${CI}:9`],
      scorecard: [`${CI}:7`],
      setup: [".github/actions/setup/action.yml"],
      "version-or-release": [`${CI}:6`, `${CI}:9`],
    });
  });

  test("names no file to replace for a piece that doesn't apply", () => {
    // Given - a private repo that runs Scorecard itself

    // When - it's reported on
    const report = reportOn({
      files: { [CI]: workflow("ossf/scorecard-action@v2") },
      isPrivate: true,
    });

    // Then - the kit's Scorecard doesn't apply, so it replaces nothing
    expect(pick({ name: "scorecard", report })).toMatchObject({
      copies: [],
      state: "not-applicable",
    });
  });

  test.each([
    {
      config: '{ "changelog": "@changesets/cli/changelog" }',
      description: "a package",
      problems: [],
    },
    { config: "{}", description: "none", problems: [] },
    {
      config: "{",
      description: "a broken config",
      problems: [
        expect.stringContaining(".changeset/config.json: can't be parsed"),
      ],
    },
  ])("finds no changelog script in $description", ({ config, problems }) => {
    // Given - a config with no script of the repo's own

    // When - it's reported on
    const report = reportOn({
      files: { ".changeset/config.json": config, "package.json": "{}" },
    });

    // Then - no file is named, and a broken config is a problem
    expect(
      pick({ name: "@jjloneman/jj-kit-changesets-changelog", report }).copies
    ).toEqual([]);

    expect(report.problems).toEqual(problems);
  });

  test("reports without latest versions when the tags can't be read", () => {
    // Given - an old package and an old pin, with no tags

    // When - it's reported on
    const name = "@jjloneman/jj-kit-tsconfig";

    const report = reportOn({
      files: {
        "AGENTS.md": "",
        [CI]: workflow(
          `jjloneman/jj-kit/actions/setup@${OLD_SHA} # setup@0.1.0`,
          `jjloneman/jj-kit/actions/pack-release@${OLD_SHA}`
        ),
        "package.json": dependsOn({ name, spec: "0.1.0" }),
      },
      tags: { error: "offline" },
    });

    // Then - nothing is outdated, and the next steps leave the version out
    expect(report.latestKnown).toBe(false);
    expect(report.notes[0]).toBe("The latest versions are unknown: offline.");

    expect(pick({ name, report })).toMatchObject({
      latest: null,
      state: "in-use",
    });

    expect(pick({ name: "@jjloneman/jj-kit-agents-size", report }).next).toBe(
      "pnpm add --save-dev --save-exact @jjloneman/jj-kit-agents-size"
    );

    expect(pick({ name: "setup", report })).toMatchObject({
      next: null,
      places: [{ shaMatches: null, version: "0.1.0" }],
    });

    expect(pick({ name: "pack-release", report })).toMatchObject({
      next:
        "uses: jjloneman/jj-kit/actions/pack-release@<sha> " +
        "# pack-release@<version>",
      version: null,
    });
  });

  test.each([
    { description: "no exclusion", isNoted: true, settings: "" },
    {
      description: "another exclusion",
      isNoted: true,
      settings: "minimumReleaseAgeExclude: ['@acme/*']",
    },
    {
      description: "the kit excluded",
      isNoted: false,
      settings: "minimumReleaseAgeExclude: ['@jjloneman/*']",
    },
  ])("notes a release age with $description", ({ isNoted, settings }) => {
    // Given - a repo that holds new releases back

    // When - it's reported on
    const { notes } = reportOn({
      files: {
        "pnpm-workspace.yaml": `minimumReleaseAge: 10080\n${settings}\n`,
      },
    });

    // Then - the note is there unless the kit is excluded
    expect(notes.some((note) => note.includes("minimumReleaseAge"))).toBe(
      isNoted
    );
  });

  test("knows every piece the fixture releases", () => {
    // Given - a bare repo

    // When - it's reported on
    const { pieces } = reportOn({ files: BARE });

    // Then - each piece has a latest version, so no case passes for want of one
    expect(pieces.every(({ name }) => RELEASED.has(name))).toBe(true);
  });
});
