import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

/*
 * Checks that the custom manager in `renovate.json5` still finds the `yaml`
 * CLI's version in `writer.ts`, since Renovate says nothing when a regex
 * manager matches no file or no line.
 *
 * - It reads both files as they are, in a file of its own, since
 *   `writer.test.ts` mocks `node:fs`.
 */

/**
 * The manager's file patterns, as `renovate.json5` writes them: a list of
 * double-quoted strings, which JSON reads as JSON5 does.
 */
const FILE_PATTERNS = /managerFilePatterns:\s*(?<written>\[[^\]]*\])/u;

/**
 * The manager's first match string, as `renovate.json5` writes it: a
 * single-quoted JSON5 string, which this test reads only when its one escape
 * is a doubled backslash.
 */
const MATCH_STRING = /matchStrings:\s*\[\s*'(?<written>[^'\n]*)'/u;

/** The file that holds the `yaml` CLI's version, from the repo's root. */
const WRITER = "actions/require-changeset/src/writer.ts";

/**
 * Reads a file from the repo's root, three folders up from this one.
 *
 * @param file - the file's path from the repo's root.
 * @returns the file's text.
 */
function readRepoFile(file: string): string {
  return readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
}

describe("the yaml CLI pin", () => {
  test("is matched by renovate.json5's custom manager exactly once", () => {
    // Given - the manager's file patterns and match string, read as JSON5.
    const config = readRepoFile("renovate.json5");
    const filePatterns = FILE_PATTERNS.exec(config)?.groups?.written;
    const matchString = MATCH_STRING.exec(config)?.groups?.written;

    expect(filePatterns).toBeDefined();
    expect(matchString).toBeDefined();

    /*
     * Only a slash-wrapped pattern is a regex; Renovate reads any other as a
     * glob, which this test doesn't, so a glob alone fails it.
     */
    const files = (JSON.parse(String(filePatterns)) as string[])
      .filter((written) => /^\/.*\/$/u.test(written))
      .map((written) => new RegExp(written.slice(1, -1), "u"));

    const pattern = new RegExp(
      String(matchString).replaceAll("\\\\", "\\"),
      "gu"
    );

    // When - they run over the writer, as Renovate runs them.
    const matches = [...readRepoFile(WRITER).matchAll(pattern)];

    // Then - the file is the manager's, and one line holds the whole version.
    expect(files.some((file) => file.test(WRITER))).toBe(true);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.groups?.currentValue).toMatch(/^\d+\.\d+\.\d+$/u);
  });
});
