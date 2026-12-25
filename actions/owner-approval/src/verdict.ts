/*
 * Whether the approver has approved a pull request's current head, judged
 * from its reviews as the GitHub API lists them.
 *
 * - Only the approver's reviews count, matched by user ID, since a login can
 *   be renamed and reassigned, and anyone, `github-actions[bot]` included,
 *   can review a public repo's PR.
 *
 * - A `COMMENTED` or `PENDING` review neither grants nor revokes the
 *   approval; a dismissal turns the review itself into `DISMISSED`, so it
 *   revokes it.
 *
 * - It fails closed: an approver's deciding review it can't place in time
 *   fails the check, so an unreadable revocation never lets an older
 *   approval through.
 */

/** The account whose approval counts. */
export type Approver = {
  /** The account's user ID, which never changes. @example 16791848 */
  id: number;

  /** The account's name in messages, such as its login. @example "jjloneman" */
  name: string;
};

/** What the reviews say about the head commit. */
export type Verdict =
  | {
      /** Always `false` when the approver hasn't approved the head. */
      isOk: false;

      /** What's missing, and what to do, as one line. */
      reason: string;
    }
  | {
      /** Always `true` when the approver approved the head. */
      isOk: true;

      /** The approval, as one line. @example "jjloneman approved abc123." */
      line: string;
    };

/** A review state that grants or revokes the approval. */
type DecidingState = keyof typeof FOUND_BY_STATE;

/** One of the approver's deciding reviews, narrowed to what's judged. */
type Review = {
  /** The commit the review was made on, when the API names one. */
  commitId: string | undefined;

  /** The review's ID, which breaks ties in time. @example 42 */
  id: number;

  /** The review's state. @example "APPROVED" */
  state: DecidingState;

  /** When it was submitted, in milliseconds since the epoch. */
  submittedAt: number;
};

/**
 * How the latest deciding review reads in a reason, by its state: the states
 * that grant or revoke the approval.
 */
const FOUND_BY_STATE = {
  APPROVED: "an approval of another commit",
  CHANGES_REQUESTED: "a request for changes",
  DISMISSED: "a dismissed review",
} as const;

/**
 * Judges whether the approver's latest deciding review approves the head.
 *
 * @returns the verdict, with the line to print.
 */
export function judgeApproval({
  approver,
  head,
  reviews,
}: {
  /** The account whose approval counts. */
  approver: Approver;

  /** The PR's current head commit. @example "abc123" */
  head: string;

  /** The PR's reviews, as the API lists them. */
  reviews: readonly unknown[];
}): Verdict {
  let latest: Review | undefined;

  for (const item of reviews) {
    const review = readApproverReview({ approverId: approver.id, item });

    if (typeof review === "string") {
      return {
        isOk: false,
        reason: `Can't read ${approver.name}'s review: ${review}.`,
      };
    }

    if (
      review !== undefined &&
      (latest === undefined || isLater({ candidate: review, than: latest }))
    ) {
      latest = review;
    }
  }

  if (latest?.state === "APPROVED" && latest.commitId === head) {
    return { isOk: true, line: `${approver.name} approved ${head}.` };
  }

  const found =
    latest === undefined ? "no review" : FOUND_BY_STATE[latest.state];

  return {
    isOk: false,
    reason:
      `Needs ${approver.name}'s approval on ${head}; found ${found}. ` +
      "Approve the PR to rerun this check.",
  };
}

/**
 * Tells whether a review state grants or revokes the approval.
 *
 * @param state - the review's state.
 * @returns `true` for `APPROVED`, `CHANGES_REQUESTED` or `DISMISSED`.
 */
function isDecidingState(state: unknown): state is DecidingState {
  return typeof state === "string" && Object.hasOwn(FOUND_BY_STATE, state);
}

/**
 * Tells whether one review came after another.
 *
 * - The review ID breaks a tie within a second, on the assumption, not
 *   checked against GitHub's docs, that a later review gets a higher ID.
 *
 * @returns `true` when `candidate` is the later one.
 */
function isLater({
  candidate,
  than,
}: {
  /** The review that may be later. */
  candidate: Review;

  /** The latest review so far. */
  than: Review;
}): boolean {
  if (candidate.submittedAt === than.submittedAt) {
    return candidate.id > than.id;
  }

  return candidate.submittedAt > than.submittedAt;
}

/**
 * Narrows one listed review to the approver's deciding review.
 *
 * - A review by anyone else, or in a state that doesn't decide, is ignored,
 *   however malformed.
 *
 * - The approver's deciding review must have an ID and a submission time; a
 *   missing `commit_id`, which no head can match, only means it isn't on the
 *   head.
 *
 * @returns the review, `undefined` when it doesn't count, or what's wrong
 *   with it.
 */
function readApproverReview({
  approverId,
  item,
}: {
  /** The approver's user ID. */
  approverId: number;

  /** One review as the API lists it. */
  item: unknown;
}): Review | string | undefined {
  if (typeof item !== "object" || item === null) {
    return undefined;
  }

  const {
    commit_id: commitId,
    id,
    state,
    submitted_at: submittedAt,
    user,
  }: Record<string, unknown> = { ...item };

  const userId =
    typeof user === "object" && user !== null && "id" in user
      ? user.id
      : undefined;

  if (userId !== approverId || !isDecidingState(state)) {
    return undefined;
  }

  if (typeof id !== "number" || !Number.isSafeInteger(id)) {
    return `the ${state} review has no ID`;
  }

  const time = typeof submittedAt === "string" ? Date.parse(submittedAt) : NaN;

  if (Number.isNaN(time)) {
    return `the ${state} review ${String(id)} has no submission time`;
  }

  return {
    commitId: typeof commitId === "string" ? commitId : undefined,
    id,
    state,
    submittedAt: time,
  };
}
