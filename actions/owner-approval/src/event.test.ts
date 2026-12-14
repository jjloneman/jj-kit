import { describe, expect, test } from "vitest";

import { readPullRequestEvent } from "./event.ts";

/**
 * Builds an event payload.
 *
 * @returns the payload's text.
 */
function payload({
  baseRepoId = 7,
  defaultBranch = "main",
  headRef = "changeset-release/main",
  headRepo = { id: 7 },
  number = 12,
}: {
  /** The base repo's ID. */
  baseRepoId?: unknown;

  /** The repo's default branch. */
  defaultBranch?: unknown;

  /** The PR's head branch. */
  headRef?: unknown;

  /** The head repo, `null` for a deleted fork. */
  headRepo?: unknown;

  /** The PR's number. */
  number?: unknown;
}): string {
  return JSON.stringify({
    pull_request: {
      base: { repo: { id: baseRepoId } },
      head: { ref: headRef, repo: headRepo },
      number,
    },
    repository: { default_branch: defaultBranch },
  });
}

/** What the reader says about a payload it can't use. */
const MISSING =
  "The event has no pull request's number, head branch, base repo or " +
  "default branch.";

describe("readPullRequestEvent", () => {
  test.each([
    { description: "the base repo's head", headRepo: { id: 7 }, same: true },
    { description: "a fork's head", headRepo: { id: 8 }, same: false },
    { description: "a deleted fork's head", headRepo: null, same: false },
    { description: "a head repo with no ID", headRepo: {}, same: false },
  ])("reads a PR from $description", ({ headRepo, same }) => {
    // Given - a pull_request event's payload
    const text = payload({ headRepo });

    // When - reading it
    const event = readPullRequestEvent(text);

    // Then - the PR, and whether its head is the base repo's
    expect(event).toStrictEqual({
      defaultBranch: "main",
      headRef: "changeset-release/main",
      isSameRepo: same,
      number: 12,
    });
  });

  test.each([
    { description: "no default branch", text: payload({ defaultBranch: 1 }) },
    { description: "no head branch", text: payload({ headRef: null }) },
    { description: "a number that's text", text: payload({ number: "12" }) },
    { description: "a fractional number", text: payload({ number: 1.5 }) },
    { description: "a number below 1", text: payload({ number: 0 }) },
    { description: "no base repo ID", text: payload({ baseRepoId: "7" }) },
    { description: "no pull request", text: JSON.stringify({ action: "x" }) },
    { description: "a payload that isn't an object", text: "null" },
  ])("names what's missing from $description", ({ text }) => {
    // Given - a payload missing a field

    // When - reading it
    const event = readPullRequestEvent(text);

    // Then - what's missing
    expect(event).toBe(MISSING);
  });
});
