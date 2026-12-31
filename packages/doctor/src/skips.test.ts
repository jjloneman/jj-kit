import { afterEach, describe, expect, test } from "vitest";

import {
  NEW_SHA,
  OLD_SHA,
  pick,
  removeRepos,
  reportOn,
  workflow,
} from "../test/fixture.ts";

/** The skip list, as the messages name it. */
const LIST = "package.json's jj-kit.skip";

/** The five pieces a private repo with an empty manifest is missing. */
const MISSING = [
  "@jjloneman/jj-kit-agents-conventions",
  "@jjloneman/jj-kit-git-hooks",
  "@jjloneman/jj-kit-prettier-config",
  "pr-title",
  "setup",
];

/**
 * Reports on a private repo whose root manifest holds a `jj-kit` value.
 *
 * @returns What fails the check there.
 */
function failuresOf({
  dependencies = {},
  kit,
}: {
  /** The root's dev dependencies. */
  dependencies?: Record<string, string>;

  /** The manifest's `jj-kit` value. */
  kit?: unknown;
}): string[] {
  return reportOn({
    files: {
      "package.json": JSON.stringify({
        devDependencies: dependencies,
        "jj-kit": kit,
      }),
    },
    isPrivate: true,
  }).failures;
}

/**
 * Words the failure for a piece nothing skips.
 *
 * @param name - The piece's name.
 * @returns The message.
 */
function missing(name: string): string {
  return `${name} is missing; set it up, or list it in ${LIST} with a reason`;
}

/**
 * Lists each of the five missing pieces with one reason.
 *
 * @param reason - The reason, as written.
 * @returns The skip list.
 */
function skipAll(reason: unknown): Record<string, unknown> {
  return Object.fromEntries(MISSING.map((name) => [name, reason]));
}

describe("the skip list", () => {
  afterEach(removeRepos);

  test("fails each missing piece that nothing skips", () => {
    // Given - a repo with no list

    // When - it's judged

    // Then - each missing piece is a failure, in the pieces' order
    expect(failuresOf({})).toEqual(MISSING.map((name) => missing(name)));
  });

  test("passes a missing piece skipped with a reason, and shows the reason", () => {
    // Given - a list that gives each missing piece a reason
    const report = reportOn({
      files: {
        "package.json": JSON.stringify({
          "jj-kit": { skip: skipAll("  the repo\n  has its own  ") },
        }),
        "prettier.config.ts": "export default {};",
      },
      isPrivate: true,
    });

    // When - a package and an action are picked out
    const skipped = ["@jjloneman/jj-kit-prettier-config", "setup"].map((name) =>
      pick({ name, report })
    );

    // Then - nothing fails, and neither has a next step or a file to replace
    expect(report.failures).toEqual([]);

    expect(
      skipped.map(({ copies, next, reason, state }) => ({
        copies,
        next,
        reason,
        state,
      }))
    ).toEqual(
      skipped.map(() => ({
        copies: [],
        next: null,
        reason: "the repo has its own",
        state: "skipped",
      }))
    );

    expect(report.notes).toEqual([]);
  });

  test.each([
    { description: "an empty reason", reason: "" },
    { description: "a reason of only whitespace", reason: " \t\n" },
    { description: "a number", reason: 1 },
    { description: "a null", reason: null },
    { description: "a list", reason: ["why"] },
  ])("fails a skip with $description", ({ reason }) => {
    // Given - a list whose every value is that

    // When - it's judged
    const failures = failuresOf({ kit: { skip: skipAll(reason) } });

    // Then - each piece stays missing, and fails for its reason alone
    expect(failures).toEqual(
      MISSING.map(
        (name) =>
          `${LIST} gives ${name} no reason; say why the repo leaves it out`
      )
    );
  });

  test.each([
    { description: "in use", version: "0.2.0" },
    { description: "outdated", version: "0.1.0" },
  ])("fails a skip of a piece that's $description", ({ version }) => {
    // Given - a repo that uses a piece its list skips, and has no hook files
    const skip = {
      ...skipAll("why"),
      "hooks/commit-msg": "why",
      "hooks/pre-commit": "why",
    };

    // When - it's judged
    const failures = failuresOf({
      dependencies: { "@jjloneman/jj-kit-git-hooks": version },
      kit: { skip },
    });

    // Then - only that skip fails
    expect(failures).toEqual([
      `${LIST} lists @jjloneman/jj-kit-git-hooks, which the repo uses; ` +
        "remove the skip",
    ]);
  });

  test("fails a skip of a piece that's already not applicable", () => {
    // Given - a private repo with no TypeScript that skips two such pieces

    // When - it's judged
    const failures = failuresOf({
      kit: {
        skip: {
          ...skipAll("why"),
          "@jjloneman/jj-kit-tsconfig": "no typescript",
          scorecard: "private",
        },
      },
    });

    // Then - each says why it never applied
    expect(failures).toEqual([
      `${LIST} lists @jjloneman/jj-kit-tsconfig, which is already not ` +
        "applicable (no TypeScript); remove the skip",
      `${LIST} lists scorecard, which is already not applicable (works in ` +
        "public repos only); remove the skip",
    ]);
  });

  test("fails a skip that names no piece, and suggests a package's full name", () => {
    // Given - a list written as text, so `__proto__` stays a key of its own
    const manifest = `{ "jj-kit": { "skip": {
      "@jjloneman/jj-kit-agents-conventions": "why",
      "@jjloneman/jj-kit-git-hooks": "why",
      "@jjloneman/jj-kit-prettier-config": "why",
      "pr-title": "why",
      "setup": "why",
      "tsconfig": "why",
      "Setup": "why",
      "constructor": "why",
      "__proto__": "why"
    } } }`;

    // When - it's judged
    const { failures } = reportOn({
      files: { "package.json": manifest },
      isPrivate: true,
    });

    // Then - each is unknown, and only the short name gets a suggestion
    expect(failures).toEqual([
      `${LIST} lists "tsconfig", which isn't a piece, ignore rule, gate or hook this version knows; ` +
        'did you mean "@jjloneman/jj-kit-tsconfig"?',
      ...["Setup", "constructor", "__proto__"].map(
        (name) =>
          `${LIST} lists "${name}", which isn't a piece, ignore rule, gate or hook this version knows`
      ),
    ]);
  });

  test.each([
    {
      description: "a jj-kit that's a list",
      failure: "package.json's jj-kit isn't an object",
      kit: [],
    },
    {
      description: "a skip that's a list",
      failure: `${LIST} isn't an object of names and reasons`,
      kit: { skip: MISSING },
    },
    {
      description: "a skip that's text",
      failure: `${LIST} isn't an object of names and reasons`,
      kit: { skip: "setup" },
    },
  ])("fails $description", ({ failure, kit }) => {
    // Given - the root manifest's value

    // When - it's judged

    // Then - the list's own failure comes first, and nothing is skipped
    expect(failuresOf({ kit })).toEqual([
      failure,
      ...MISSING.map((name) => missing(name)),
    ]);
  });

  test("passes a jj-kit with no skip list", () => {
    // Given - a root manifest with another of the kit's settings

    // When - it's judged

    // Then - only the missing pieces fail
    expect(failuresOf({ kit: { badges: {} } })).toEqual(
      MISSING.map((name) => missing(name))
    );
  });

  test("fails a list in a workspace member, which is never read", () => {
    // Given - a workspace whose members hold a list, a list-less and a wrong
    // one
    const files = {
      "package.json": JSON.stringify({ "jj-kit": { skip: skipAll("why") } }),
      "packages/a/package.json": JSON.stringify({
        "jj-kit": { skip: { setup: "why" } },
      }),
      "packages/b/package.json": JSON.stringify({ "jj-kit": { badges: {} } }),
      "packages/c/package.json": JSON.stringify({ "jj-kit": "wrong" }),
      "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
    };

    // When - it's judged
    const { failures } = reportOn({ files, isPrivate: true });

    // Then - only the member's list fails
    expect(failures).toEqual([
      "packages/a/package.json's jj-kit.skip is never read; move it to the " +
        "root package.json",
    ]);
  });

  test("lets a public repo skip a public-only piece, over what it needs", () => {
    // Given - a public repo that skips Scorecard, with a config too old for it
    const report = reportOn({
      files: {
        "package.json": JSON.stringify({
          devDependencies: { "@jjloneman/jj-kit-eslint-config": "0.2.0" },
          "jj-kit": { skip: { scorecard: "nothing to score yet" } },
        }),
      },
    });

    // When - Scorecard is picked out
    const { next, reason, state } = pick({ name: "scorecard", report });

    // Then - it's skipped for the repo's reason, with no pin to paste
    expect({ next, reason, state }).toEqual({
      next: null,
      reason: "nothing to score yet",
      state: "skipped",
    });

    expect(report.failures).not.toContain(missing("scorecard"));
  });

  test("offers a public repo --private for a public-only piece", () => {
    // Given - a public repo with a README that uses nothing

    // When - it's judged with no flag
    const { failures } = reportOn({
      files: { "package.json": "{}", "README.md": "# A repo\n" },
    });

    // Then - only the two public-only pieces' failures name the flag
    expect(failures.filter((failure) => failure.includes("--private"))).toEqual(
      ["@jjloneman/jj-kit-readme-badges", "scorecard"].map(
        (name) => `${missing(name)}, or pass --private if the repo is private`
      )
    );
  });

  test("offers no skip list to a repo with no package.json", () => {
    // Given - a private repo with only a Changesets folder

    // When - it's judged
    const { failures } = reportOn({
      files: { ".changeset/config.json": "{}" },
      isPrivate: true,
    });

    // Then - each missing action says only to set it up
    expect(failures).not.toEqual([]);

    expect(
      failures.filter((failure) => !failure.endsWith(" is missing; set it up"))
    ).toEqual([]);
  });

  test("fails the same things with the latest versions known and unknown", () => {
    // Given - a repo with outdated and oddly pinned pieces, and a stale skip
    const files = {
      ".changeset/config.json": "{}",
      ".github/workflows/ci.yml": workflow(
        `jjloneman/jj-kit/actions/setup@${OLD_SHA} # setup@0.1.0`,
        `jjloneman/jj-kit/actions/pack-release@${NEW_SHA}`,
        "jjloneman/jj-kit/actions/require-changeset@main"
      ),
      "package.json": JSON.stringify({
        devDependencies: {
          "@jjloneman/jj-kit-prettier-config": "0.1.0",
          "@jjloneman/kit-changesets-changelog": "0.1.0",
        },
        "jj-kit": { skip: { "owner-approval": "why", setup: "why" } },
      }),
    };

    // When - it's judged both ways
    const known = reportOn({ files });
    const unknown = reportOn({ files, tags: { error: "no lookup" } });

    // Then - the states differ, and what fails doesn't
    expect(known.pieces.map(({ state }) => state)).not.toEqual(
      unknown.pieces.map(({ state }) => state)
    );

    expect(unknown.failures).toEqual(known.failures);
    expect(known.failures).toContain(missing("version-or-release"));
  });
});
