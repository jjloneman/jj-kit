import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

import { parseUses, RENOVATE_PATTERNS } from "./uses.ts";

/** The kit's Renovate preset, which updates the pins these patterns find. */
const PRESET = path.join(import.meta.dirname, "../../../renovate/actions.json");

describe("parseUses", () => {
  test("reads each uses, but none in a comment or a script", () => {
    // Given - a step with a comment, a script that holds a uses, and an alias
    const text = [
      "jobs:",
      "  a:",
      "    steps:",
      "      # - uses: a/commented@v1",
      "      - uses: &pin a/b@v1 # note",
      "      - run: |",
      "          uses: a/scripted@v1",
      "      - uses: *pin",
      "      - uses: [a/list@v1]",
      "      - with: { uses: 7 }",
    ].join("\r\n");

    // When - it's read

    // Then - only the two real ones count, each at its own line
    expect(parseUses({ file: "x.yml", text })).toEqual([
      {
        comment: "# note",
        file: "x.yml",
        isRenovatable: false,
        line: 5,
        value: "a/b@v1",
      },
      {
        comment: "# note",
        file: "x.yml",
        isRenovatable: false,
        line: 8,
        value: "a/b@v1",
      },
    ]);
  });

  test("says why a file isn't YAML, in one line", () => {
    // Given - a broken file

    // When - it's read
    const result = parseUses({ file: "x.yml", text: "a: [1\nb: 2" });

    // Then - the reason is one line
    expect(result).toMatch(/^[^\n]+$/u);
  });
});

describe("RENOVATE_PATTERNS", () => {
  test("are the patterns the kit's preset updates pins with", () => {
    // Given - the preset
    const { customManagers } = JSON.parse(readFileSync(PRESET, "utf8")) as {
      customManagers: { matchStrings: string[] }[];
    };

    // When - its patterns are listed

    // Then - they're these, in its order
    expect(customManagers.flatMap(({ matchStrings }) => matchStrings)).toEqual(
      RENOVATE_PATTERNS
    );
  });
});
