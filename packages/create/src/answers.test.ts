import { describe, expect, test, vi } from "vitest";

import { type Ask, completeAnswers } from "./answers.ts";

describe("completeAnswers", () => {
  test("asks nothing when the flags answer everything", async () => {
    // Given - every answer, and someone to ask
    const ask = vi.fn<Ask>();
    const given = { hasCode: true, isPublic: false, isPublished: true };

    // When - they're completed
    const answers = await completeAnswers({ ask, given });

    // Then - they're as given
    expect(answers).toEqual(given);
    expect(ask).not.toHaveBeenCalled();
  });

  test("asks for each answer that's missing", async () => {
    // Given - someone who says yes to everything
    const ask = vi.fn<Ask>().mockResolvedValue(true);

    // When - no flag was given
    const answers = await completeAnswers({ ask, given: {} });

    // Then - each question is asked once, in order
    expect(answers).toEqual({
      hasCode: true,
      isPublic: true,
      isPublished: true,
    });

    expect(ask.mock.calls.flat()).toEqual([
      "Is the repo public?",
      "Does it hold code?",
      "Is it published to npm?",
    ]);
  });

  test("doesn't ask about npm with no code to publish", async () => {
    // Given - someone who says no to everything
    const ask = vi.fn<Ask>().mockResolvedValue(false);

    // When - no flag was given
    const answers = await completeAnswers({ ask, given: {} });

    // Then - it isn't published, and two questions were enough
    expect(answers).toEqual({
      hasCode: false,
      isPublic: false,
      isPublished: false,
    });

    expect(ask).toHaveBeenCalledTimes(2);
  });

  test.each([
    {
      description: "every flag",
      given: {},
      message:
        "there's no terminal to ask in, so add --public or --private, and " +
        "--code or --no-code, and --npm or --no-npm",
    },

    {
      description: "only the flags a repo with no code needs",
      given: { hasCode: false },
      message: "there's no terminal to ask in, so add --public or --private",
    },
  ])("names $description when no one can be asked", async (row) => {
    // When/Then - it fails rather than waits
    await expect(
      completeAnswers({ ask: undefined, given: row.given })
    ).rejects.toThrow(new RegExp(`^${row.message}$`, "u"));
  });

  test("needs no npm flag for a repo with no code", async () => {
    // When - the rest is given, with no one to ask
    const answers = await completeAnswers({
      ask: undefined,
      given: { hasCode: false, isPublic: true },
    });

    // Then - it isn't published
    expect(answers.isPublished).toBe(false);
  });

  test("refuses to publish a repo with no code", async () => {
    // When/Then - the two flags can't both hold
    await expect(
      completeAnswers({
        ask: undefined,
        given: { hasCode: false, isPublic: true, isPublished: true },
      })
    ).rejects.toThrow("--npm needs --code");
  });
});
