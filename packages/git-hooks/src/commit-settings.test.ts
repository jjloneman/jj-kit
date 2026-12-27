import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { DEFAULT_TYPES } from "./commit-message.ts";
import { readCommitSettings } from "./commit-settings.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "jj-kit-settings-"));
});

afterEach(() => {
  rmSync(root, { force: true, recursive: true });
});

/**
 * Writes the repo's `package.json`.
 *
 * @param manifest - what it holds.
 */
function writeManifest(manifest: unknown): void {
  writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
}

describe("readCommitSettings", () => {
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
    { expected: "jj-kit must be an object", kit: [] },
    { expected: "jj-kit.commits must be an object", kit: { commits: "api" } },
    {
      expected: "jj-kit.commits.scope isn't a setting; use scopes or types",
      kit: { commits: { scope: ["api"] } },
    },
    {
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: "api" } },
    },
    {
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: [] } },
    },
    {
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: ["API"] } },
    },
    {
      expected: "jj-kit.commits.scopes must list",
      kit: { commits: { scopes: [12] } },
    },
    {
      expected: "jj-kit.commits.types must be an object",
      kit: { commits: { types: ["ci"] } },
    },
    {
      expected: '"my-type" must be one lowercase word',
      kit: { commits: { types: { "my-type": ["🤖"] } } },
    },
    {
      expected: '"fooBar" must be one lowercase word',
      kit: { commits: { types: { fooBar: ["🤖"] } } },
    },
    {
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: "🤖" } } },
    },
    {
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: ["🤖🚀"] } } },
    },
    {
      expected: "jj-kit.commits.types.ci must be a list of emojis",
      kit: { commits: { types: { ci: ["\u{2601}"] } } },
    },
  ])("refuses $kit", ({ expected, kit }) => {
    // Given - a setting of the wrong shape
    writeManifest({ "jj-kit": kit });

    // When/Then - reading it names the setting
    expect(() => readCommitSettings(root)).toThrow(expected);
  });

  test.each([
    { expected: "couldn't read", text: "{" },
    { expected: "must hold a JSON object", text: "[]" },
  ])("refuses a package.json that holds $text", ({ expected, text }) => {
    // Given - that file
    writeFileSync(path.join(root, "package.json"), text);

    // When/Then - reading it names the file
    expect(() => readCommitSettings(root)).toThrow(expected);
  });
});
