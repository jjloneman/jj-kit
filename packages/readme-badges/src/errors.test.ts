import { describe, expect, test } from "vitest";

import { BadgeError, messageOf } from "./errors.ts";

describe("messageOf", () => {
  test.each([
    { description: "an Error", error: new BadgeError("bad"), expected: "bad" },
    { description: "a string", error: "boom", expected: "boom" },
  ])("reads $description", ({ error, expected }) => {
    // Given - a thrown value

    // When - its message is read

    // Then - it's the message, or the value as text
    expect(messageOf(error)).toBe(expected);
  });
});
