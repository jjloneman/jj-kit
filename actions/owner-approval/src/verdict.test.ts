import { describe, expect, test } from "vitest";

import { type Approver, judgeApproval } from "./verdict.ts";

/** The approver every case judges for. */
const APPROVER: Approver = { id: 1, name: "ada" };

/** The PR's current head. */
const HEAD = "head";

/**
 * Builds one review as the API lists it.
 *
 * @returns the review.
 */
function review({
  at = "2026-12-01T00:00:00Z",
  commit = HEAD,
  id = 10,
  state = "APPROVED",
  user = 1,
}: {
  /** When it was submitted. */
  at?: unknown;

  /** The commit it was made on. */
  commit?: unknown;

  /** Its ID. */
  id?: unknown;

  /** Its state. */
  state?: string;

  /** The reviewer's user ID. */
  user?: number;
}): Record<string, unknown> {
  return {
    commit_id: commit,
    id,
    state,
    submitted_at: at,
    user: { id: user, login: "anyone" },
  };
}

describe("judgeApproval", () => {
  test.each([
    {
      description: "no review",
      found: "no review",
      reviews: [],
    },
    {
      description: "an approval of an older commit",
      found: "an approval of another commit",
      reviews: [review({ commit: "old" })],
    },
    {
      description: "an approval with no commit",
      found: "an approval of another commit",
      reviews: [review({ commit: null })],
    },
    {
      description: "an approval, then a request for changes",
      found: "a request for changes",
      reviews: [
        review({}),
        review({
          at: "2026-12-02T00:00:00Z",
          id: 11,
          state: "CHANGES_REQUESTED",
        }),
      ],
    },
    {
      description: "an approval dismissed in place",
      found: "a dismissed review",
      reviews: [review({ state: "DISMISSED" })],
    },
    {
      description: "only another user's approval",
      found: "no review",
      reviews: [review({ user: 2 })],
    },
    {
      description: "only comments and a pending review",
      found: "no review",
      reviews: [review({ state: "COMMENTED" }), review({ state: "PENDING" })],
    },
    {
      description: "a tie in time, the higher ID requesting changes",
      found: "a request for changes",
      reviews: [
        review({ id: 12, state: "CHANGES_REQUESTED" }),
        review({ id: 11 }),
      ],
    },
  ])("fails on $description", ({ found, reviews }) => {
    // Given - the PR's reviews

    // When - judging them
    const verdict = judgeApproval({ approver: APPROVER, head: HEAD, reviews });

    // Then - it fails, naming what it found
    expect(verdict).toStrictEqual({
      isOk: false,
      reason:
        `Needs ada's approval on head; found ${found}. ` +
        "Approve the PR to rerun this check.",
    });
  });

  test.each([
    {
      description: "an approval on the head",
      reviews: [review({})],
    },
    {
      description: "a request for changes, then an approval",
      reviews: [
        review({ state: "CHANGES_REQUESTED" }),
        review({ at: "2026-12-02T00:00:00Z", id: 9 }),
      ],
    },
    {
      description: "an approval, then a comment",
      reviews: [
        review({}),
        review({ at: "2026-12-02T00:00:00Z", id: 11, state: "COMMENTED" }),
      ],
    },
    {
      description: "reviews listed out of order",
      reviews: [
        review({ at: "2026-12-02T00:00:00Z", id: 11 }),
        review({ state: "CHANGES_REQUESTED" }),
      ],
    },
    {
      description: "a tie in time, the higher ID approving",
      reviews: [
        review({ id: 11 }),
        review({ id: 10, state: "CHANGES_REQUESTED" }),
      ],
    },
    {
      description: "malformed reviews by others or that don't decide",
      reviews: [
        null,
        "review",
        { user: null },
        { user: { login: "ada" } },
        review({ id: "x", user: 2 }),
        review({ at: null, state: "COMMENTED" }),
        review({}),
      ],
    },
  ])("passes on $description", ({ reviews }) => {
    // Given - the PR's reviews

    // When - judging them
    const verdict = judgeApproval({ approver: APPROVER, head: HEAD, reviews });

    // Then - it passes
    expect(verdict).toStrictEqual({ isOk: true, line: "ada approved head." });
  });

  test.each([
    {
      description: "an ID that isn't a number",
      reason: "the CHANGES_REQUESTED review has no ID",
      reviews: [review({ id: "11", state: "CHANGES_REQUESTED" })],
    },
    {
      description: "an ID that isn't a whole number",
      reason: "the APPROVED review has no ID",
      reviews: [review({ id: 1.5 })],
    },
    {
      description: "no submission time",
      reason: "the DISMISSED review 10 has no submission time",
      reviews: [review({ at: null, state: "DISMISSED" })],
    },
    {
      description: "a submission time that isn't a date",
      reason: "the APPROVED review 10 has no submission time",
      reviews: [review({ at: "soon" })],
    },
  ])(
    "fails closed on the approver's deciding review with $description",
    ({ reason, reviews }) => {
      // Given - an approval, then the approver's unreadable review
      const listed = [review({ id: 1 }), ...reviews];

      // When - judging them
      const verdict = judgeApproval({
        approver: APPROVER,
        head: HEAD,
        reviews: listed,
      });

      // Then - it fails, saying what it couldn't read
      expect(verdict).toStrictEqual({
        isOk: false,
        reason: `Can't read ada's review: ${reason}.`,
      });
    }
  );
});
