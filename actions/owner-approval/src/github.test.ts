import { afterEach, describe, expect, type Mock, test, vi } from "vitest";

import {
  createGitHubClient,
  MAX_PAGES,
  PER_PAGE,
  REQUEST_TIMEOUT_MS,
} from "./github.ts";

/** A client for the fake API. */
const CLIENT = createGitHubClient({
  apiUrl: "https://api.example",
  token: "secret",
});

/**
 * Builds a page of `count` items.
 *
 * @param count - how many items it holds.
 * @returns the answer.
 */
function page(count: number): Response {
  return Response.json(Array.from({ length: count }, (_, index) => index));
}

/**
 * Stubs `fetch` with answers given in order.
 *
 * @param answers - each call's answer, or a value to reject with.
 * @returns the stub.
 */
function stubFetch(answers: readonly (Error | Response)[]): Mock<typeof fetch> {
  const stub = vi.fn<typeof fetch>();

  for (const answer of answers) {
    if (answer instanceof Error) {
      stub.mockRejectedValueOnce(answer);
    } else {
      stub.mockResolvedValueOnce(answer);
    }
  }

  vi.stubGlobal("fetch", stub);

  return stub;
}

describe("createGitHubClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("sends the token, API version and a timeout", async () => {
    // Given - an API that answers with JSON
    const stub = stubFetch([Response.json({ ok: 1 })]);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    // When - reading a resource
    const answer = await CLIENT.getJson("/repos/a/b");

    // Then - the body, from the API's root, sent with the token
    expect(answer).toStrictEqual({ isOk: true, json: { ok: 1 } });

    const [url, init] = stub.mock.calls[0] ?? [];

    expect(url).toBe("https://api.example/repos/a/b");

    expect(init?.headers).toStrictEqual({
      Accept: "application/vnd.github+json",
      Authorization: "Bearer secret",
      "X-GitHub-Api-Version": "2022-11-28",
    });

    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(timeout).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
  });

  test.each([
    {
      answer: new Error("timed out"),
      description: "a failed request",
      reason: "GET /x failed: timed out",
    },
    {
      answer: new Response("{}", { status: 403 }),
      description: "an error status",
      reason: "GET /x answered 403.",
    },
  ])("fails on $description", async ({ answer, reason }) => {
    // Given - an API that fails
    stubFetch([answer]);

    // When - reading a resource
    const result = await CLIENT.getJson("/x");

    // Then - why
    expect(result).toStrictEqual({ isOk: false, reason });
  });

  test("fails on a body that isn't JSON", async () => {
    // Given - an API that answers with text
    stubFetch([new Response("<html>")]);

    // When - reading a resource
    const result = await CLIENT.getJson("/x");

    // Then - why
    expect(result.isOk ? "" : result.reason).toMatch(
      /^GET \/x gave no JSON: /u
    );
  });

  test("fails on a body that breaks off", async () => {
    // Given - an answer whose body times out while it's read
    const answer = new Response("{}");

    vi.spyOn(answer, "text").mockRejectedValue(new Error("timed out"));
    stubFetch([answer]);

    // When - reading a resource
    const result = await CLIENT.getJson("/x");

    // Then - it failed, rather than gave no JSON
    expect(result).toStrictEqual({
      isOk: false,
      reason: "GET /x failed: timed out",
    });
  });

  test("reads every page until a short one", async () => {
    // Given - a full page, then a short one
    const stub = stubFetch([page(PER_PAGE), page(2)]);

    // When - listing
    const result = await CLIENT.listAll("/list");

    // Then - every item, from both pages
    expect(result).toMatchObject({ isOk: true });
    expect(result.isOk && result.items).toHaveLength(PER_PAGE + 2);

    expect(stub.mock.calls.map(([url]) => url)).toStrictEqual([
      "https://api.example/list?per_page=100&page=1",
      "https://api.example/list?per_page=100&page=2",
    ]);
  });

  test.each([
    {
      answers: [page(PER_PAGE), new Response("", { status: 502 })],
      description: "a page that fails",
      reason: "GET /list?per_page=100&page=2 answered 502.",
    },
    {
      answers: [Response.json({ message: "x" })],
      description: "a page that isn't a list",
      reason: "GET /list gave no list.",
    },
    {
      answers: Array.from({ length: MAX_PAGES }, () => page(PER_PAGE)),
      description: "more pages than the cap",
      reason: "GET /list ran past 30 pages.",
    },
  ])("fails a list on $description", async ({ answers, reason }) => {
    // Given - an API whose pages go wrong
    stubFetch(answers);

    // When - listing
    const result = await CLIENT.listAll("/list");

    // Then - why, rather than part of the list
    expect(result).toStrictEqual({ isOk: false, reason });
  });
});
