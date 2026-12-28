import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { DEFAULT_TYPES } from "./commit-message.ts";
import { readCommitSettings } from "./commit-settings.ts";

let root: string;

/**
 * Writes the repo's `package.json`.
 *
 * @param manifest - what it holds.
 */
function writeManifest(manifest: unknown): void {
  writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
}

describe("readCommitSettings", () => {
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "jj-kit-settings-"));
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  test("gives the defaults to a repo with no package.json", () => {
    // Given - an empty folder

    // When - reading its settings
    const settings = readCommitSettings(root);

    // Then - they're the defaults
    expect(settings).toEqual({ scopes: undefined, types: DEFAULT_TYPES });
  });

  test.each([
    { description: "no jj-kit key", manifest: { name: "widgets" } },
    { description: "no commits key", manifest: { "jj-kit": { skip: {} } } },
    { description: "empty commits", manifest: { "jj-kit": { commits: {} } } },
  ])("gives the defaults with $description", ({ manifest }) => {
    // Given - that manifest
    writeManifest(manifest);

    // When - reading its settings
    const settings = readCommitSettings(root);

    // Then - they're the defaults
    expect(settings).toEqual({ scopes: undefined, types: DEFAULT_TYPES });
  });

  test("reads the scopes, and changes, adds and drops types", () => {
    // Given - a repo that sets both
    writeManifest({
      "jj-kit": {
        commits: {
          scopes: ["api", "web"],
          types: { ci: ["🤖"], config: ["🔧", "⚙️"], style: [] },
        },
      },
    });

    // When - reading its settings
    const { scopes, types } = readCommitSettings(root);

    // Then - its types lie over the defaults, in order
    expect(scopes).toEqual(["api", "web"]);
    expect(types.get("ci")).toEqual(["🤖"]);
    expect(types.get("config")).toEqual(["🔧", "⚙️"]);
    expect(types.get("feat")).toEqual(["✨"]);

    expect([...types.keys()]).toEqual([
      "build",
      "chore",
      "ci",
      "config",
      "docs",
      "feat",
      "fix",
      "perf",
      "refactor",
      "revert",
      "test",
    ]);
  });

  test.each([
    {
      description: "a jj-kit key that's a list",
      expected: "jj-kit must be an object",
      kit: [],
    },
    {
      description: "commits that are a string",
      expected: "jj-kit.commits must be an object",
      kit: { commits: "api" },
    },
    {
      description: "an unknown setting",
      expected: "jj-kit.commits.scope isn't a setting; use scopes or types",
      kit: { commits: { scope: ["api"] } },
    },
    {
      description: "scopes that are a string",
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: "api" } },
    },
    {
      description: "an empty list of scopes",
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: [] } },
    },
    {
      description: "an uppercase scope",
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: ["API"] } },
    },
    {
      description: "a scope that's a number",
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: [12] } },
    },
    {
      description: "types that are a list",
      expected: "jj-kit.commits.types must be an object",
      kit: { commits: { types: ["ci"] } },
    },
    {
      description: "a type with a hyphen",
      expected: '"my-type" must be one lowercase word',
      kit: { commits: { types: { "my-type": ["🤖"] } } },
    },
    {
      description: "a type in camelCase",
      expected: '"fooBar" must be one lowercase word',
      kit: { commits: { types: { fooBar: ["🤖"] } } },
    },
    {
      description: "an emoji outside a list",
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: "🤖" } } },
    },
    {
      description: "two emojis in one string",
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: ["🤖🚀"] } } },
    },
    {
      description: "an emoji with no U+FE0F",
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: ["\u{2601}"] } } },
    },
  ])("refuses $description", ({ expected, kit }) => {
    // Given - a setting of the wrong shape
    writeManifest({ "jj-kit": kit });

    // When/Then - reading it names the setting
    expect(() => readCommitSettings(root)).toThrow(expected);
  });

  test.each([
    { description: "broken JSON", expected: "couldn't read", text: "{" },
    { description: "a list", expected: "must hold a JSON object", text: "[]" },
  ])("refuses a package.json that holds $description", ({ expected, text }) => {
    // Given - that file
    writeFileSync(path.join(root, "package.json"), text);

    // When/Then - reading it names the file
    expect(() => readCommitSettings(root)).toThrow(expected);
  });
});
