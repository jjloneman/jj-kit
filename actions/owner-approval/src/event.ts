/** The pull request an event is about, narrowed to what the check reads. */
export type PullRequestEvent = {
  /** The repo's default branch. @example "main" */
  defaultBranch: string;

  /** The PR's head branch. @example "changeset-release/main" */
  headRef: string;

  /**
   * Whether the head is in the base repo itself, so not a fork's; `false`
   * for a deleted fork, whose head repo is `null`.
   */
  isSameRepo: boolean;

  /** The PR's number. @example 174 */
  number: number;
};

/**
 * Reads the pull request out of a `pull_request` or `pull_request_review`
 * event's payload.
 *
 * - The head repo is compared by ID, which a rename or transfer keeps.
 *
 * @param text - the event file's text, `GITHUB_EVENT_PATH`'s.
 * @returns the pull request, or what's missing from the payload.
 */
export function readPullRequestEvent(text: string): PullRequestEvent | string {
  const payload: unknown = JSON.parse(text);
  const repository = field({ key: "repository", value: payload });
  const pullRequest = field({ key: "pull_request", value: payload });
  const head = field({ key: "head", value: pullRequest });
  const headRepo = field({ key: "repo", value: head });

  const baseRepo = field({
    key: "repo",
    value: field({ key: "base", value: pullRequest }),
  });

  const defaultBranch = field({ key: "default_branch", value: repository });
  const headRef = field({ key: "ref", value: head });
  const number = field({ key: "number", value: pullRequest });
  const baseRepoId = field({ key: "id", value: baseRepo });

  if (
    typeof defaultBranch !== "string" ||
    typeof headRef !== "string" ||
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number < 1 ||
    typeof baseRepoId !== "number"
  ) {
    return (
      "The event has no pull request's number, head branch, base repo or " +
      "default branch."
    );
  }

  return {
    defaultBranch,
    headRef,
    isSameRepo: field({ key: "id", value: headRepo }) === baseRepoId,
    number,
  };
}

/**
 * Reads one key of a value that may not be an object.
 *
 * @returns the key's value, or `undefined` when there's no such key.
 */
function field({
  key,
  value,
}: {
  /** The key to read. */
  key: string;

  /** The value to read it from. */
  value: unknown;
}): unknown {
  return typeof value === "object" &&
    value !== null &&
    Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;
}
