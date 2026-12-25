import { describe, expect, test } from "vitest";

import { lowEnd, sortVersions } from "./version.ts";

describe("lowEnd", () => {
  test.each([
    { description: "an exact version", expected: "0.4.0", spec: "0.4.0" },
    { description: "a caret range", expected: "0.4.0", spec: "^0.4.0" },
    { description: "a tilde range", expected: "0.4.0", spec: "~0.4.0" },
    { description: "a floor", expected: "0.4.0", spec: ">= 0.4.0" },
    { description: "a workspace spec", expected: null, spec: "workspace:*" },
    { description: "a prerelease", expected: null, spec: "0.0.1-stage" },
    { description: "a tag", expected: null, spec: "latest" },
  ])("reads $description", ({ expected, spec }) => {
    // Given - a range

    // When - it's read

    // Then - it gives its oldest version, or none
    expect(lowEnd(spec)).toBe(expected);
  });
});

describe("sortVersions", () => {
  test("orders each part by number, not by text", () => {
    // Given - versions whose text order differs from their number order
    const versions = ["0.10.0", "1.0.0", "0.9.12", "0.9.2"];

    // When - they're sorted

    // Then - the oldest comes first
    expect(sortVersions(versions)).toEqual([
      "0.9.2",
      "0.9.12",
      "0.10.0",
      "1.0.0",
    ]);
  });
});
