import { describe, expect, test } from "vitest";

import { messageOf } from "./errors.ts";

describe("messageOf", () => {
  test.each([
    { description: "an error", expected: "broke", value: new Error("broke") },
    { description: "another thrown value", expected: "7", value: 7 },
  ])("reads $description", ({ expected, value }) => {
    // Given - a thrown value

    // When - its message is read

    // Then - it's the error's own, or the value as text
    expect(messageOf(value)).toBe(expected);
  });
});
