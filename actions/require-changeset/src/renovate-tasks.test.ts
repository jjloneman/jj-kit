import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";

/*
 * Pins each `postUpgradeTasks` in `renovate.json5`, since nothing else fails
 * when one changes until Renovate's next pull request does.
 *
 * - The owner's central Renovate runner allows each command by an anchored
 *   pattern of its own, so a command changed here must change there first.
 *
 * - A `packageRules` entry's `postUpgradeTasks` replaces the root's rather
 *   than adding to it, so each one must run the changeset writer itself.
 */

/** The parts of `renovate.json5` this test reads. */
type RenovateConfig = {
  /** The rules, in the order Renovate applies them. */
  packageRules: {
    /** The packages the rule matches. */
    matchPackageNames?: string[];

    /** The rule's own post-upgrade task, when it has one. */
    postUpgradeTasks?: unknown;
  }[];

  /** The post-upgrade task of every update no rule gives its own. */
  postUpgradeTasks: unknown;
};

/** The command that writes a branch's changeset, templates and all. */
const CHANGESET_COMMAND =
  "node actions/require-changeset/src/write-changeset.ts {{{branchName}}} {{{depName}}}";

/** The changesets that command writes, as a Renovate file filter. */
const CHANGESET_FILES = ".changeset/renovate-*.md";

/** What a failure says to do besides updating this test. */
const RUNNER_REMINDER =
  "a changed command must match the central Renovate runner's allowedCommands";

/**
 * Reads `renovate.json5` from the repo's root, evaluating it as a JavaScript
 * expression, which any JSON5 document is.
 *
 * @returns the config's parts this test reads.
 */
function readRenovateConfig(): RenovateConfig {
  const text = readFileSync(
    new URL("../../../renovate.json5", import.meta.url),
    "utf8"
  );

  return JSON.parse(
    String(runInNewContext(`JSON.stringify(\n${text}\n)`))
  ) as RenovateConfig;
}

describe("renovate.json5's post-upgrade tasks", () => {
  test("write every branch's changeset", () => {
    // When - the config's own task is read.
    const { postUpgradeTasks } = readRenovateConfig();

    // Then - it runs the writer alone, once per branch.
    expect(postUpgradeTasks, RUNNER_REMINDER).toEqual({
      commands: [CHANGESET_COMMAND],
      executionMode: "branch",
      fileFilters: [CHANGESET_FILES],
      installTools: { node: {}, pnpm: {} },
    });
  });

  test("move the OKF callers on okf-tools' branch, and no other's", () => {
    // When - the rules with a task of their own are read.
    const rules = readRenovateConfig().packageRules.filter(
      (rule) => rule.postUpgradeTasks !== undefined
    );

    // Then - only okf-tools' has one: the writer, then `okf init`.
    expect(rules, RUNNER_REMINDER).toEqual([
      expect.objectContaining({
        matchPackageNames: ["@jjloneman/okf-tools"],
        postUpgradeTasks: {
          commands: [
            CHANGESET_COMMAND,
            "pnpm install --frozen-lockfile --ignore-scripts",
            "node_modules/.bin/okf init --no-git-config",
          ],
          executionMode: "branch",
          fileFilters: [
            CHANGESET_FILES,
            ".github/workflows/okf-*-caller.yml",
            "okf.config.json",
          ],
          installTools: { node: {}, pnpm: {} },
        },
      }),
    ]);
  });
});
