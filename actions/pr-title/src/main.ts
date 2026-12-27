import { existsSync } from "node:fs";
import path from "node:path";

import type { Environment } from "../../lib/src/environment.ts";

import { checkSubject } from "../../../packages/git-hooks/src/commit-message.ts";
import { readCommitSettings } from "../../../packages/git-hooks/src/commit-settings.ts";
import { annotate, describeError } from "../../lib/src/annotate.ts";
import { createGitHubClient } from "../../lib/src/github.ts";

/** What the check reads of a pull request. */
type PullRequest = {
  /** The login of the account that opened it. @example "ada" */
  author: string;

  /** Its title as it is now. @example "feat(api): ✨ add a route" */
  title: string;
};

/** A pull request's number: a positive whole number. */
const PR_NUMBER = /^[1-9]\d*$/u;

/**
 * Checks a pull request's title.
 *
 * - Any unexpected error fails the check rather than passing it, since a
 *   title nothing read may be wrong.
 *
 * @param env - the step's environment, such as `process.env`.
 * @returns the process exit code: `0` when the title passes, else `1`.
 */
export async function main(env: Environment): Promise<number> {
  try {
    const problems = await check(env);

    for (const message of problems) {
      annotate({ level: "error", message });
    }

    return problems.length === 0 ? 0 : 1;
  } catch (error: unknown) {
    annotate({ level: "error", message: describeError(error) });

    return 1;
  }
}

/**
 * Runs the check, letting unexpected errors through to `main`.
 *
 * @param env - the step's environment.
 * @returns what to change in the title, or why it can't be checked; empty
 *   when it passes.
 */
async function check(env: Environment): Promise<string[]> {
  const number = env.PR_NUMBER ?? "";
  const repository = env.GITHUB_REPOSITORY ?? "";
  const token = env.TOKEN ?? "";
  const root = env.GITHUB_WORKSPACE ?? "";

  // Read from the event's own PR, so any other event has no number.
  if (!PR_NUMBER.test(number)) {
    return ["pr-title runs on pull_request events only."];
  }

  if (repository === "" || token === "" || root === "") {
    return ["The token, GITHUB_REPOSITORY and GITHUB_WORKSPACE must be set."];
  }

  /*
   * Without this file, the repo's own scopes and types would be ignored
   * without a word.
   *
   * - Looking for `.git` isn't enough, since a sparse checkout can leave the
   *   file out.
   */
  if (!existsSync(path.join(root, "package.json"))) {
    return ["Check out the repo's package.json before pr-title reads it."];
  }

  const client = createGitHubClient({
    apiUrl: (env.GITHUB_API_URL ?? "").trim() || "https://api.github.com",
    token,
  });

  const url = `/repos/${repository}/pulls/${number}`;
  const answer = await client.getJson(url);

  if (!answer.isOk) {
    return [answer.reason];
  }

  const pr = readPullRequest(answer.json);

  if (pr === undefined) {
    return [`GET ${url} gave no title or author.`];
  }

  if (readList(env.SKIP_AUTHORS ?? "").includes(pr.author)) {
    annotate({
      level: "notice",
      message: `Skipped: ${pr.author} is in skip-authors.`,
    });

    return [];
  }

  const problems = checkSubject({
    settings: readCommitSettings(root),
    subject: pr.title,
  });

  if (problems.length === 0) {
    console.log("The title follows the commit convention.");

    return [];
  }

  return problems.map((problem) => `PR title "${pr.title}": ${problem}`);
}

/**
 * Reads a newline-separated input.
 *
 * @param input - the input's text.
 * @returns each line that isn't blank, trimmed.
 */
function readList(input: string): string[] {
  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/**
 * Reads a pull request's title and author.
 *
 * @param json - the PR, as the API gives it.
 * @returns them, or `undefined` when either is missing.
 */
function readPullRequest(json: unknown): PullRequest | undefined {
  if (
    typeof json !== "object" ||
    json === null ||
    !("title" in json) ||
    typeof json.title !== "string" ||
    !("user" in json) ||
    typeof json.user !== "object" ||
    json.user === null ||
    !("login" in json.user) ||
    typeof json.user.login !== "string"
  ) {
    return undefined;
  }

  return { author: json.user.login, title: json.title };
}
