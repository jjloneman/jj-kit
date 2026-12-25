import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

import { classifyPullRequest } from "../../require-changeset/src/branches.ts";

/*
 * Keeps jj-kit's own `owner-approval.yml` in step with the other checks
 * that pick out the version PR, since a drift fails open: a skipped job
 * counts as passing.
 *
 * - It reads the workflows as text, with no YAML parser, since the action
 *   has no dependencies, as `require-changeset`'s `yaml-cli-pin.test.ts`
 *   does.
 */

/** The condition every workflow uses to tell this repo's PRs from a fork's. */
const SAME_REPO =
  "github.event.pull_request.head.repo.full_name == github.repository";

/**
 * Lists every branch a workflow compares an expression against.
 *
 * @returns each quoted branch, in order.
 */
function comparedBranches({
  expression,
  text,
}: {
  /** The expression compared, such as `github.head_ref`. */
  expression: string;

  /** The workflow's text. */
  text: string;
}): string[] {
  const quoted = expression.replaceAll(".", String.raw`\.`);
  const pattern = new RegExp(`${quoted} == '(?<branch>[^']+)'`, "gu");

  return [...text.matchAll(pattern)].map((match) => match.groups?.branch ?? "");
}

/**
 * Reads one `with:` input's value from a workflow.
 *
 * @returns the value, or `undefined` when no line sets it.
 */
function inputValue({
  input,
  text,
}: {
  /** The input's name. */
  input: string;

  /** The workflow's text. */
  text: string;
}): string | undefined {
  return new RegExp(`^ +${input}: (?<value>\\S+)$`, "mu").exec(text)?.groups
    ?.value;
}

/**
 * Reads a file from the repo's root, three folders up from this one.
 *
 * @param file - the file's path from the repo's root.
 * @returns the file's text.
 */
function readRepoFile(file: string): string {
  return readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
}

describe("owner-approval.yml", () => {
  const ownerApproval = readRepoFile(".github/workflows/owner-approval.yml");
  const ci = readRepoFile(".github/workflows/ci.yml");

  test("gates the same version PR that ci.yml's checks skip", () => {
    // Given - the job's condition and input, and ci.yml's conditions
    const gated = comparedBranches({
      expression: "github.event.pull_request.head.ref",
      text: ownerApproval,
    });

    const skipped = comparedBranches({
      expression: "github.head_ref",
      text: ci,
    });

    // When - reading the branch the action gates
    const versionBranch = inputValue({
      input: "version-branch",
      text: ownerApproval,
    });

    // Then - one branch everywhere, from this repo only
    expect(gated).toStrictEqual(["changeset-release/main"]);
    expect(versionBranch).toBe("changeset-release/main");
    expect(skipped.length).toBeGreaterThanOrEqual(2);
    expect(new Set(skipped)).toStrictEqual(new Set(gated));
    expect(ownerApproval).toContain(SAME_REPO);
    expect(ci.split(SAME_REPO).length - 1).toBe(skipped.length);
  });

  test("gates the branch require-changeset takes for the version PR", () => {
    // Given - the gated branch, from a PR into main by the version PR's bot
    const headRef = inputValue({
      input: "version-branch",
      text: ownerApproval,
    });

    // When - classifying it as require-changeset does
    const kind = classifyPullRequest({
      author: "github-actions[bot]",
      base: "main",
      headRef: headRef ?? "",
      headRepo: "jjloneman/jj-kit",
      renovateAuthors: [],
      renovateBranches: [],
      repo: "jjloneman/jj-kit",
      skipBranches: [],
      versionPrAuthors: ["github-actions[bot]"],
    });

    // Then - it's the version PR there too
    expect(kind).toBe("version-pr");
  });

  test("passes the owner's user ID", () => {
    // Given - the workflow's text

    // When - reading the approver input
    const approverId = inputValue({
      input: "approver-id",
      text: ownerApproval,
    });

    // Then - the owner's ID, `gh api users/jjloneman --jq .id`
    expect(approverId).toBe("16791848");
  });

  test("names its job as a required check in the ruleset", () => {
    // Given - the job's display name and the ruleset
    const name = /^ {4}name: (?<name>.+)$/mu.exec(ownerApproval)?.groups?.name;
    const ruleset = readRepoFile(".github/rulesets/main.json");

    // When - looking for the name among the required checks
    const isRequired = ruleset.includes(`{ "context": "${name ?? ""}"`);

    // Then - it's one of them
    expect(name).toBe("🔏 Owner approval");
    expect(isRequired).toBe(true);
  });
});
