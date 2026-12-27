/*
 * Holds jj-kit's `pr-title.yml` to what keeps its check from failing open.
 *
 * - It reads the files as text, with no YAML parser, since the action has no
 *   dependencies, as `owner-approval`'s own workflow test does.
 */

import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

/**
 * Reads a file from the repo's root, three folders up from this one.
 *
 * @param file - the file's path from the repo's root.
 * @returns the file's text.
 */
function readRepoFile(file: string): string {
  return readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8");
}

describe("pr-title.yml", () => {
  const workflow = readRepoFile(".github/workflows/pr-title.yml");

  test("names its job as a required check in the ruleset", () => {
    // Given - the job's display name and the ruleset
    const name = /^ {4}name: (?<name>.+)$/mu.exec(workflow)?.groups?.name;
    const ruleset = readRepoFile(".github/rulesets/main.json");

    // When - looking for the name among the required checks, byte for byte
    const isRequired = ruleset.includes(`{ "context": "${name ?? ""}"`);

    // Then - it's one of them
    expect(name).toBe("🏷️ PR title");
    expect(isRequired).toBe(true);
  });

  test("runs on each event that can change the title or the commit", () => {
    // Given - the workflow's event types
    const types = /^ +types: \[(?<types>.+)\]$/mu.exec(workflow)?.groups?.types;

    // When - reading them
    const events = types?.split(", ");

    // Then - a new title and a new push both run it
    expect(events).toEqual(["edited", "opened", "reopened", "synchronize"]);
  });

  test("never skips its job, which would count as passing", () => {
    // Given - the workflow

    // When - looking for a condition
    const hasCondition = /^ +if:/mu.test(workflow);

    // Then - there's none
    expect(hasCondition).toBe(false);
  });
});
