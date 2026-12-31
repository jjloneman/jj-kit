/*
 * Holds the Renovate preset to the package it runs, since nothing else fails
 * when one changes until a consumer's next Renovate pull request does.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

/** The parts of the package's manifest this test reads. */
type Manifest = {
  /** Its commands, by name. */
  bin: Record<string, string>;

  /** Its npm name. */
  name: string;
};

/** The parts of the preset this test reads. */
type Preset = {
  /** Its rules. */
  packageRules: unknown[];
};

/** The repo's root, three folders above this one. */
const ROOT = path.resolve(import.meta.dirname, "../../..");

/**
 * Reads a JSON file from the repo's root.
 *
 * @param file - The file's path from there.
 * @returns Its value.
 */
function readJson(file: string): unknown {
  return JSON.parse(readFileSync(path.join(ROOT, file), "utf8"));
}

describe("renovate/agents-conventions.json", () => {
  test("installs the package's new version, then runs its command", () => {
    // Given - the package's name and command
    const { bin, name } = readJson(
      "packages/agents-conventions/package.json"
    ) as Manifest;

    const [command = ""] = Object.keys(bin);

    // When - the preset is read
    const { packageRules } = readJson(
      "renovate/agents-conventions.json"
    ) as Preset;

    // Then - it runs that command; a runner allows each one word for word, so
    // changing one here means changing it there first
    expect(packageRules).toEqual([
      expect.objectContaining({
        groupName: null,
        matchPackageNames: [name],
        postUpgradeTasks: {
          commands: [
            "pnpm install --frozen-lockfile --ignore-scripts",
            `node_modules/.bin/${command}`,
          ],
          executionMode: "branch",
          fileFilters: ["AGENTS.md"],
          installTools: { node: {}, pnpm: {} },
        },
      }),
    ]);
  });
});
