import { readFileSync } from "node:fs";

import type { Environment } from "../../lib/src/environment.ts";

import { annotate, describeError } from "../../lib/src/annotate.ts";
import { createGitHubClient } from "../../lib/src/github.ts";
import { readPullRequestEvent } from "./event.ts";
import { judgeApproval } from "./verdict.ts";

/** The events the check reads a pull request from. */
const EVENTS: readonly string[] = ["pull_request", "pull_request_review"];

/** A user ID: a positive whole number, with no sign or leading zero. */
const USER_ID = /^[1-9]\d*$/u;

/**
 * Runs the owner-approval check for one pull request.
 *
 * - Any unexpected error fails the check rather than passing it, so the
 *   version PR waits rather than merging unapproved.
 *
 * @param env - the step's environment, such as `process.env`.
 * @returns the process exit code: `0` when the PR passes, else `1`.
 */
export async function main(env: Environment): Promise<number> {
  try {
    const failure = await check(env);

    if (failure === undefined) {
      return 0;
    }

    annotate({ level: "error", message: failure });

    return 1;
  } catch (error: unknown) {
    annotate({ level: "error", message: describeError(error) });

    return 1;
  }
}

/**
 * Runs the check, letting unexpected errors through to `main`.
 *
 * @param env - the step's environment.
 * @returns why the check fails, or `undefined` when it passes.
 */
async function check(env: Environment): Promise<string | undefined> {
  const eventName = env.GITHUB_EVENT_NAME ?? "";

  if (!EVENTS.includes(eventName)) {
    return (
      "owner-approval runs on pull_request and pull_request_review events " +
      `only, not "${eventName}".`
    );
  }

  const approverId = (env.APPROVER_ID ?? "").trim();

  if (!USER_ID.test(approverId) || !Number.isSafeInteger(Number(approverId))) {
    return `approver-id must be a GitHub user ID, not "${approverId}".`;
  }

  const token = env.TOKEN ?? "";
  const repository = env.GITHUB_REPOSITORY ?? "";
  const eventPath = env.GITHUB_EVENT_PATH ?? "";

  if (token === "" || repository === "" || eventPath === "") {
    return "The token, GITHUB_REPOSITORY and GITHUB_EVENT_PATH must be set.";
  }

  const event = readPullRequestEvent(readFileSync(eventPath, "utf8"));

  if (typeof event === "string") {
    return event;
  }

  const input = env.VERSION_BRANCH ?? "";

  const versionBranch =
    input.trim() || `changeset-release/${event.defaultBranch}`;

  // A branch can be named with nothing but spaces `trim()` strips, so a blank
  // input gates such a branch as well as the default.
  const isVersionBranch = [input, versionBranch].some((other) =>
    isSameBranch({ branch: event.headRef, other })
  );

  if (!event.isSameRepo || !isVersionBranch) {
    annotate({
      level: "notice",
      message:
        `Skipped: only a PR from ${versionBranch} in this repo needs the ` +
        "approval.",
    });

    return undefined;
  }

  const approver = {
    id: Number(approverId),
    name: (env.APPROVER_LOGIN ?? "").trim() || `user ${approverId}`,
  };

  const client = createGitHubClient({
    apiUrl: (env.GITHUB_API_URL ?? "").trim() || "https://api.github.com",
    token,
  });

  const path = `/repos/${repository}/pulls/${String(event.number)}`;
  const pr = await client.getJson(path);

  if (!pr.isOk) {
    return pr.reason;
  }

  const head = readHeadSha(pr.json);

  if (head === undefined) {
    return `GET ${path} gave no head commit.`;
  }

  const reviews = await client.listAll(`${path}/reviews`);

  if (!reviews.isOk) {
    return reviews.reason;
  }

  const verdict = judgeApproval({ approver, head, reviews: reviews.items });

  if (!verdict.isOk) {
    return verdict.reason;
  }

  console.log(verdict.line);

  return undefined;
}

/**
 * Tells whether two branch names are the same in any letter case, as a
 * workflow's `==` compares them, and whatever spaces they start or end with.
 *
 * - A caller's `if:` runs the job for `Changeset-Release/main`, so an exact
 *   comparison here would pass that PR unapproved.
 *
 * - The runner's `==` is .NET's `OrdinalIgnoreCase`, which uppercases;
 *   lowercasing would miss pairs it matches, such as `σ` and `ς`.
 *
 * - The `version-branch` input is trimmed, and git allows a name to start or
 *   end in a space `trim()` strips, such as U+00A0, so trimming only one side
 *   would pass that branch's PR unapproved.
 *
 * @returns `true` when only letter case and outer spaces, if anything, tell
 *   them apart.
 */
function isSameBranch({
  branch,
  other,
}: {
  /** A branch name. @example "Changeset-Release/main" */
  branch: string;

  /** The branch name to compare it with. @example "changeset-release/main" */
  other: string;
}): boolean {
  return branch.trim().toUpperCase() === other.trim().toUpperCase();
}

/**
 * Reads a PR's `head.sha`.
 *
 * @param json - the PR, as the API gives it.
 * @returns the head commit, or `undefined` when it's missing.
 */
function readHeadSha(json: unknown): string | undefined {
  if (typeof json !== "object" || json === null || !("head" in json)) {
    return undefined;
  }

  const { head } = json;

  return typeof head === "object" &&
    head !== null &&
    "sha" in head &&
    typeof head.sha === "string" &&
    head.sha !== ""
    ? head.sha
    : undefined;
}
