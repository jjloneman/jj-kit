import { readFileSync } from "node:fs";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  type Mock,
  test,
  vi,
} from "vitest";

import type { Environment } from "../../lib/src/environment.ts";

import { main } from "./main.ts";

vi.mock(import("node:fs"), () => ({ readFileSync: vi.fn() }));

/** A review event on the version PR, with every input set. */
const ENV: Environment = {
  APPROVER_ID: "1",
  APPROVER_LOGIN: "ada",
  GITHUB_API_URL: "https://api.example",
  GITHUB_EVENT_NAME: "pull_request_review",
  GITHUB_EVENT_PATH: "/runner/event.json",
  GITHUB_REPOSITORY: "acme/widgets",
  TOKEN: "secret",
  VERSION_BRANCH: "changeset-release/main",
};

/** The approver's approval on the head. */
const APPROVAL = {
  commit_id: "abc",
  id: 1,
  state: "APPROVED",
  submitted_at: "2026-12-01T00:00:00Z",
  user: { id: 1 },
};

/**
 * Stubs `fetch` with the PR, then its reviews.
 *
 * @returns the stub.
 */
function stubApi({
  pr = { head: { sha: "abc" } },
  reviews = [APPROVAL],
  status = 200,
}: {
  /** The PR, as the API gives it. */
  pr?: unknown;

  /** The PR's reviews. */
  reviews?: unknown[];

  /** The status the PR's request answers with. */
  status?: number;
}): Mock<typeof fetch> {
  const stub = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(pr, { status }))
    .mockResolvedValueOnce(Response.json(reviews));

  vi.stubGlobal("fetch", stub);

  return stub;
}

/** Sets what the event file holds. */
function stubEvent({
  defaultBranch = "main",
  headRef,
}: {
  /** The repo's default branch; `main` when unset. */
  defaultBranch?: string | undefined;

  /** The PR's head branch. */
  headRef: string;
}): void {
  vi.mocked(readFileSync).mockReturnValue(
    JSON.stringify({
      pull_request: {
        base: { repo: { id: 7 } },
        head: { ref: headRef, repo: { id: 7 } },
        number: 12,
      },
      repository: { default_branch: defaultBranch },
    })
  );
}

describe("main", () => {
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    stubEvent({ headRef: "changeset-release/main" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("passes the version PR the approver approved", async () => {
    // Given - the approver's approval on the head
    const stub = stubApi({});

    // When - checking
    const code = await main(ENV);

    // Then - it passes, having read the PR and its reviews
    expect(code).toBe(0);
    expect(log).toHaveBeenCalledWith("ada approved abc.");

    expect(stub.mock.calls.map(([url]) => url)).toStrictEqual([
      "https://api.example/repos/acme/widgets/pulls/12",
      "https://api.example/repos/acme/widgets/pulls/12/reviews?per_page=100&page=1",
    ]);

    expect(readFileSync).toHaveBeenCalledWith("/runner/event.json", "utf8");
  });

  test.each([
    {
      apiUrl: undefined,
      description: "unset",
      login: undefined,
      versionBranch: " ",
    },
    { apiUrl: "", description: "blank", login: " ", versionBranch: undefined },
    {
      apiUrl: "",
      description: "blank but for a no-break space",
      login: "\u00A0",
      versionBranch: "\u00A0",
    },
  ])(
    "falls back to the defaults with inputs $description",
    async ({ apiUrl, login, versionBranch }) => {
      // Given - no version branch, API URL or login
      const stub = stubApi({ reviews: [] });

      const env = {
        ...ENV,
        APPROVER_LOGIN: login,
        GITHUB_API_URL: apiUrl,
        VERSION_BRANCH: versionBranch,
      };

      // When - checking
      const code = await main(env);

      // Then - it gates `changeset-release/main` on api.github.com, by ID
      expect(code).toBe(1);

      expect(stub).toHaveBeenCalledWith(
        "https://api.github.com/repos/acme/widgets/pulls/12",
        expect.anything()
      );

      expect(log).toHaveBeenCalledWith(
        "::error::Needs user 1's approval on abc; found no review. " +
          "Approve the PR to rerun this check."
      );
    }
  );

  test.each([
    {
      description: "capitals in the PR's branch",
      headRef: "Changeset-Release/main",
      versionBranch: "changeset-release/main",
    },
    {
      description: "capitals in the input",
      headRef: "changeset-release/main",
      versionBranch: "Changeset-Release/Main",
    },
    {
      description: "capitals against the default",
      headRef: "CHANGESET-RELEASE/MAIN",
      versionBranch: undefined,
    },
    {
      description: "a long s, which uppercases to S",
      headRef: "changeſet-releaſe/main",
      versionBranch: "changeset-release/main",
    },
    {
      description: "a final sigma, which only uppercasing matches",
      headRef: "release/ς",
      versionBranch: "release/σ",
    },
    {
      description: "a no-break space ending both",
      headRef: "release/next\u00A0",
      versionBranch: "release/next\u00A0",
    },
    {
      description: "a no-break space ending both, then a newline in the input",
      headRef: "release/next\u00A0",
      versionBranch: "release/next\u00A0\n",
    },
    {
      description: "a no-break space starting both",
      headRef: "\u00A0release/next",
      versionBranch: "\u00A0release/next",
    },
    {
      description: "a stray no-break space and capitals in the input",
      headRef: "changeset-release/main",
      versionBranch: "Changeset-Release/Main\u00A0",
    },
    {
      description: "a no-break space ending only the PR's branch",
      headRef: "changeset-release/main\u00A0",
      versionBranch: undefined,
    },
    {
      defaultBranch: "main\u00A0",
      description: "a no-break space ending the default branch",
      headRef: "changeset-release/main\u00A0",
      versionBranch: undefined,
    },
    {
      description: "nothing but a no-break space in both",
      headRef: "\u00A0",
      versionBranch: "\u00A0",
    },
  ])(
    "gates the version branch in any letter case or outer spaces: $description",
    async ({ defaultBranch, headRef, versionBranch }) => {
      // Given - a PR from the version branch, spelled its way, with no review
      const env = { ...ENV, VERSION_BRANCH: versionBranch };

      stubEvent({ defaultBranch, headRef });
      stubApi({ reviews: [] });

      // When - checking, then again once the approver approved the head
      const unapproved = await main(env);

      stubApi({});

      const approved = await main(env);

      // Then - it fails until the approval
      expect(unapproved).toBe(1);

      expect(log).toHaveBeenCalledWith(
        "::error::Needs ada's approval on abc; found no review. " +
          "Approve the PR to rerun this check."
      );

      expect(approved).toBe(0);
      expect(log).toHaveBeenLastCalledWith("ada approved abc.");
    }
  );

  test.each([
    { description: "another branch", headRef: "feature/x", isFork: false },
    {
      description: "a longer branch",
      headRef: "Changeset-Release/main2",
      isFork: false,
    },
    {
      description: "a branch with a no-break space inside",
      headRef: "changeset-release/\u00A0main",
      isFork: false,
    },
    { description: "a fork", headRef: "changeset-release/main", isFork: true },
    {
      description: "a fork, in capitals",
      headRef: "Changeset-Release/main",
      isFork: true,
    },
  ])(
    "skips a PR from $description with no request",
    async ({ headRef, isFork }) => {
      // Given - a PR that isn't the version PR
      const stub = stubApi({});

      vi.mocked(readFileSync).mockReturnValue(
        JSON.stringify({
          pull_request: {
            base: { repo: { id: 7 } },
            head: { ref: headRef, repo: { id: isFork ? 8 : 7 } },
            number: 12,
          },
          repository: { default_branch: "main" },
        })
      );

      // When - checking
      const code = await main(ENV);

      // Then - it passes with a notice, and asks GitHub nothing
      expect(code).toBe(0);

      expect(log).toHaveBeenCalledWith(
        "::notice::Skipped: only a PR from changeset-release/main in this " +
          "repo needs the approval."
      );

      expect(stub).not.toHaveBeenCalled();
    }
  );

  test.each([
    {
      description: "another event",
      env: { ...ENV, GITHUB_EVENT_NAME: "merge_group" },
      error:
        "owner-approval runs on pull_request and pull_request_review " +
        'events only, not "merge_group".',
    },
    {
      description: "no event name",
      env: { ...ENV, GITHUB_EVENT_NAME: undefined },
      error:
        "owner-approval runs on pull_request and pull_request_review " +
        'events only, not "".',
    },
    {
      description: "no approver ID",
      env: { ...ENV, APPROVER_ID: undefined },
      error: 'approver-id must be a GitHub user ID, not "".',
    },
    {
      description: "an approver ID with a leading zero",
      env: { ...ENV, APPROVER_ID: "01" },
      error: 'approver-id must be a GitHub user ID, not "01".',
    },
    {
      description: "an approver ID past a safe integer",
      env: { ...ENV, APPROVER_ID: "99999999999999999999" },
      error:
        'approver-id must be a GitHub user ID, not "99999999999999999999".',
    },
    ...["TOKEN", "GITHUB_REPOSITORY", "GITHUB_EVENT_PATH"].map((key) => ({
      description: `no ${key}`,
      env: { ...ENV, [key]: undefined },
      error: "The token, GITHUB_REPOSITORY and GITHUB_EVENT_PATH must be set.",
    })),
  ])("fails on $description", async ({ env, error }) => {
    // Given - a bad environment
    const stub = stubApi({});

    // When - checking
    const code = await main(env);

    // Then - it fails, saying why, before any request
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(`::error::${error}`);
    expect(stub).not.toHaveBeenCalled();
  });

  test("fails on an event with no pull request", async () => {
    // Given - an event file with no PR
    vi.mocked(readFileSync).mockReturnValue("{}");

    // When - checking
    const code = await main(ENV);

    // Then - it fails, naming what's missing
    expect(code).toBe(1);

    expect(log).toHaveBeenCalledWith(
      "::error::The event has no pull request's number, head branch, base " +
        "repo or default branch."
    );
  });

  test("fails on an event file it can't read", async () => {
    // Given - a missing event file
    vi.mocked(readFileSync).mockImplementation(() => {
      throw new Error("ENOENT");
    });

    // When - checking
    const code = await main(ENV);

    // Then - it fails with the error
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith("::error::ENOENT");
  });

  test.each([
    {
      description: "a PR it can't read",
      error: "GET /repos/acme/widgets/pulls/12 answered 404.",
      stub: { status: 404 },
    },
    ...[null, {}, { head: null }, { head: {} }, { head: { sha: "" } }].map(
      (pr) => ({
        description: `a PR of ${JSON.stringify(pr)}`,
        error: "GET /repos/acme/widgets/pulls/12 gave no head commit.",
        stub: { pr },
      })
    ),
    {
      description: "reviews that aren't a list",
      error: "GET /repos/acme/widgets/pulls/12/reviews gave no list.",
      stub: { reviews: { message: "x" } as unknown as unknown[] },
    },
    {
      description: "an approval of an older commit",
      error:
        "Needs ada's approval on abc; found an approval of another " +
        "commit. Approve the PR to rerun this check.",
      stub: { reviews: [{ ...APPROVAL, commit_id: "old" }] },
    },
  ])("fails on $description", async ({ error, stub }) => {
    // Given - an API answer that doesn't pass
    stubApi(stub);

    // When - checking
    const code = await main(ENV);

    // Then - it fails, saying why
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(`::error::${error}`);
  });
});
