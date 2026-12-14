/*
 * A small GitHub REST client over `fetch`, since the action runs with no
 * install.
 *
 * - It never throws: a network failure, a timeout, an unexpected status, or a
 *   body that isn't JSON becomes a reason, so the caller fails closed.
 */

import { describeError } from "../../lib/src/annotate.ts";

/** A failed request, with the reason to print. */
export type Failure = {
  /** Always `false` on a failure. */
  isOk: false;

  /** What went wrong, as one line. @example "GET /x answered 500." */
  reason: string;
};

/** The calls the action makes to GitHub. */
export type GitHubClient = {
  /** Reads a JSON resource. @example `client.getJson("/repos/a/b")` */
  getJson: (path: string) => Promise<Failure | JsonAnswer>;

  /**
   * Reads every page of a list resource, `PER_PAGE` items a page.
   *
   * @example `client.listAll("/repos/a/b/pulls/1/reviews")`
   */
  listAll: (path: string) => Promise<Failure | ListAnswer>;
};

/** A JSON answer. */
export type JsonAnswer = {
  /** Always `true` on an answer. */
  isOk: true;

  /** The parsed body. */
  json: unknown;
};

/** Every item of a paged list. */
export type ListAnswer = {
  /** Always `true` on an answer. */
  isOk: true;

  /** The items of every page, in order. */
  items: unknown[];
};

/**
 * The most pages `listAll` reads before it fails rather than judge part of a
 * list: 30 pages of 100, far past any PR's review count.
 */
export const MAX_PAGES = 30;

/** The most items a page holds, GitHub's own limit for `per_page`. */
export const PER_PAGE = 100;

/**
 * How long one request may take, in milliseconds: 30 seconds, so a stalled
 * call fails the check rather than holding it for the job's timeout.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Creates a client that sends each request with the token.
 *
 * @returns the client.
 */
export function createGitHubClient({
  apiUrl,
  token,
}: {
  /** The API's root, `GITHUB_API_URL`. @example "https://api.github.com" */
  apiUrl: string;

  /** The token to authenticate with. */
  token: string;
}): GitHubClient {
  /**
   * Reads one JSON resource.
   *
   * @param path - the resource's path, from the API's root.
   * @returns the parsed body, or why it couldn't be read.
   */
  async function getJson(path: string): Promise<Failure | JsonAnswer> {
    let response: Response;

    try {
      response = await fetch(`${apiUrl}${path}`, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      return {
        isOk: false,
        reason: `GET ${path} failed: ${describeError(error)}`,
      };
    }

    if (!response.ok) {
      return {
        isOk: false,
        reason: `GET ${path} answered ${String(response.status)}.`,
      };
    }

    let text: string;

    try {
      text = await response.text();
    } catch (error: unknown) {
      return {
        isOk: false,
        reason: `GET ${path} failed: ${describeError(error)}`,
      };
    }

    try {
      return { isOk: true, json: JSON.parse(text) };
    } catch (error: unknown) {
      return {
        isOk: false,
        reason: `GET ${path} gave no JSON: ${describeError(error)}`,
      };
    }
  }

  /**
   * Reads every page of a list, until a short page.
   *
   * @param path - the list's path, from the API's root, with no query.
   * @returns every item, or why the list couldn't be read whole.
   */
  async function listAll(path: string): Promise<Failure | ListAnswer> {
    const items: unknown[] = [];

    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const answer = await getJson(
        `${path}?per_page=${String(PER_PAGE)}&page=${String(page)}`
      );

      if (!answer.isOk) {
        return answer;
      }

      if (!Array.isArray(answer.json)) {
        return { isOk: false, reason: `GET ${path} gave no list.` };
      }

      items.push(...(answer.json as unknown[]));

      if (answer.json.length < PER_PAGE) {
        return { isOk: true, items };
      }
    }

    return {
      isOk: false,
      reason: `GET ${path} ran past ${String(MAX_PAGES)} pages.`,
    };
  }

  return { getJson, listAll };
}
