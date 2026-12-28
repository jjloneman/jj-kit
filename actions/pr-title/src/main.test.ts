import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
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

/** A title that follows the convention. */
const GOOD = "feat(api): ✨ add a route";

let env: Environment;
let log: Mock<typeof console.log>;
let root: string;

/**
 * Stubs `fetch` with one answer.
 *
 * @returns the stub.
 */
function stubApi({
  pr,
  status = 200,
}: {
  /** The PR, as the API gives it. */
  pr: unknown;

  /** The answer's status. */
  status?: number;
}): Mock<typeof fetch> {
  const stub = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json(pr, { status }));

  vi.stubGlobal("fetch", stub);

  return stub;
}

describe("main", () => {
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "jj-kit-pr-title-"));
    writeFileSync(path.join(root, "package.json"), "{}");
    log = vi.spyOn(console, "log").mockReturnValue();

    env = {
      GITHUB_API_URL: "https://api.example",
      GITHUB_REPOSITORY: "acme/widgets",
      GITHUB_WORKSPACE: root,
      PR_NUMBER: "12",
      SKIP_AUTHORS: "",
      TOKEN: "secret",
    };
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("passes a title that follows the convention", async () => {
    // Given - a PR with that title
    const stub = stubApi({ pr: { title: GOOD, user: { login: "ada" } } });

    // When - checking it
    const code = await main(env);

    // Then - it passes, having read the PR as it is now
    expect(code).toBe(0);

    expect(stub.mock.calls[0]?.[0]).toBe(
      "https://api.example/repos/acme/widgets/pulls/12"
    );
  });

  test("asks github.com when the runner names no API", async () => {
    // Given - a runner with no API URL
    const stub = stubApi({ pr: { title: GOOD, user: { login: "ada" } } });

    // When - checking the title
    await main({ ...env, GITHUB_API_URL: undefined });

    // Then - it asked GitHub's own
    expect(stub.mock.calls[0]?.[0]).toBe(
      "https://api.github.com/repos/acme/widgets/pulls/12"
    );
  });

  test("annotates each problem, escaping the title", async () => {
    // Given - a title with two problems and a percent sign
    stubApi({ pr: { title: "feat: 🧰 add 5%", user: { login: "ada" } } });

    // When - checking it
    const code = await main(env);

    // Then - it fails, with an annotation for each
    expect(code).toBe(1);

    expect(log.mock.calls).toEqual([
      ['::error::PR title "feat: 🧰 add 5%25": feat takes ✨, not 🧰'],
      [
        '::error::PR title "feat: 🧰 add 5%25": add a scope after the type, ' +
          "such as feat(api)",
      ],
    ]);
  });

  test("reads the repo's own scopes", async () => {
    // Given - a repo that lists another scope
    writeFileSync(
      path.join(root, "package.json"),
      '{ "jj-kit": { "commits": { "scopes": ["web"] } } }'
    );

    stubApi({ pr: { title: GOOD, user: { login: "ada" } } });

    // When - checking the title
    const code = await main(env);

    // Then - it fails, naming the repo's scope
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("use web"));
  });

  test("fails on a setting it can't read", async () => {
    // Given - a broken package.json
    writeFileSync(path.join(root, "package.json"), "{");
    stubApi({ pr: { title: GOOD, user: { login: "ada" } } });

    // When - checking the title
    const code = await main(env);

    // Then - it fails, naming the file
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("package.json"));
  });

  test.each([
    { code: 0, description: "skips an author it lists", login: "bot[bot]" },
    { code: 1, description: "checks an author it doesn't", login: "ada" },
  ])("$description", async ({ code, login }) => {
    // Given - a bad title by that author, and a list of one bot
    stubApi({ pr: { title: "Bump Left", user: { login } } });

    // When - checking it
    const actual = await main({ ...env, SKIP_AUTHORS: "\n bot[bot] \n" });

    // Then - only the listed one passes
    expect(actual).toBe(code);
  });

  test.each([
    { description: "no title", pr: { user: { login: "ada" } } },
    { description: "a title that isn't text", pr: { title: 1, user: {} } },
    { description: "no author", pr: { title: GOOD } },
    { description: "a deleted author", pr: { title: GOOD, user: null } },
    { description: "an author that isn't text", pr: { title: GOOD, user: 1 } },
    { description: "no login", pr: { title: GOOD, user: {} } },
    { description: "a login of 1", pr: { title: GOOD, user: { login: 1 } } },
    { description: "nothing", pr: null },
    { description: "text alone", pr: "text" },
  ])("fails when the API gives $description", async ({ pr }) => {
    // Given - that answer
    stubApi({ pr });

    // When - checking the title
    const code = await main(env);

    // Then - it fails rather than passing a title it can't read
    expect(code).toBe(1);

    expect(log).toHaveBeenCalledWith(
      "::error::GET /repos/acme/widgets/pulls/12 gave no title or author."
    );
  });

  test("fails when the API does", async () => {
    // Given - an API that answers 500
    stubApi({ pr: {}, status: 500 });

    // When - checking the title
    const code = await main(env);

    // Then - it fails, with the status
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("answered 500"));
  });

  test.each([
    {
      description: "a PR number",
      expected: "pull_request events only",
      name: "PR_NUMBER",
    },
    {
      description: "a repository",
      expected: "must be set",
      name: "GITHUB_REPOSITORY",
    },
    {
      description: "a workspace",
      expected: "must be set",
      name: "GITHUB_WORKSPACE",
    },
    { description: "a token", expected: "must be set", name: "TOKEN" },
  ])("fails without $description", async ({ expected, name }) => {
    // Given - a step that doesn't set it
    const stub = stubApi({ pr: {} });

    // When - checking the title
    const code = await main({ ...env, [name]: undefined });

    // Then - it fails before asking the API
    expect(code).toBe(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(expected));
    expect(stub).not.toHaveBeenCalled();
  });

  test("fails when the checkout leaves package.json out", async () => {
    // Given - a good title, and a sparse checkout without the file
    mkdirSync(path.join(root, ".git"));
    rmSync(path.join(root, "package.json"));
    const stub = stubApi({ pr: { title: GOOD, user: { login: "ada" } } });

    // When - checking the title
    const code = await main(env);

    // Then - it fails, since the repo's scopes can't be read
    expect(code).toBe(1);

    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("Check out the repo's package.json")
    );

    expect(stub).not.toHaveBeenCalled();
  });

  test("treats a missing skip-authors as none", async () => {
    // Given - a bad title and no such input
    stubApi({ pr: { title: "Bump Left", user: { login: "ada" } } });

    // When - checking it
    const code = await main({ ...env, SKIP_AUTHORS: undefined });

    // Then - it's checked
    expect(code).toBe(1);
  });
});
