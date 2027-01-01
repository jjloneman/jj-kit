import { describe, expect, test } from "vitest";

import { messageOf } from "./errors.ts";

describe("messageOf", () => {
  test.each([
    { description: "an error", expected: "bad", thrown: new Error("bad") },
    { description: "anything else", expected: "7", thrown: 7 },
  ])("reads $description", ({ expected, thrown }) => {
    // When/Then - its message comes back
    expect(messageOf(thrown)).toBe(expected);
  });
});
