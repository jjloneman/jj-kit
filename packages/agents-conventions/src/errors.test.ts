import { describe, expect, test } from "vitest";

import { ConventionsError, messageOf } from "./errors.ts";

describe("messageOf", () => {
  test.each([
    {
      description: "an error's message",
      error: new ConventionsError("takes one file"),
      message: "takes one file",
    },
    {
      description: "a value that isn't an error, as text",
      error: "plain text",
      message: "plain text",
    },
  ])("gives $description", ({ error, message }) => {
    // When/Then - the message reads on its own
    expect(messageOf(error)).toBe(message);
  });
});
