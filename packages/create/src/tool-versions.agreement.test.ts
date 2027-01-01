/*
 * Holds the versions a new repo starts on to jj-kit's own, and to what
 * Renovate reads, since nothing else fails when one falls behind.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";

import { ACTION_PINS, TOOL_VERSIONS } from "./tool-versions.ts";

/** A custom manager of Renovate's. */
type Manager = {
  /** The files it reads, each a regex between slashes. */
  managerFilePatterns: string[];

  /** The regexes that find each version. */
  matchStrings: string[];
};

/** The `package.json` fields this test reads. */
type Manifest = {
  /** What it runs with. */
  dependencies: Record<string, string>;

  /** What it's built with. */
  devDependencies: Record<string, string>;

  /** The pnpm it's run by. */
  packageManager: string;
};

/** jj-kit's root. */
const ROOT = path.join(import.meta.dirname, "../../..");

/** The file Renovate reads, from the root. */
const FILE = "packages/create/src/tool-versions.ts";

/**
 * Finds what Renovate would in the file.
 *
 * @returns Each match's named groups.
 */
function findVersions(): (Record<string, string> | undefined)[] {
  // Any JSON5 document is a JavaScript expression.
  const { customManagers } = runInNewContext(`(${read("renovate.json5")})`) as {
    customManagers: Manager[];
  };

  return customManagers
    .filter(({ managerFilePatterns }) =>
      managerFilePatterns.some((pattern) =>
        new RegExp(pattern.slice(1, -1), "u").test(FILE)
      )
    )
    .flatMap(({ matchStrings }) => [...matchStrings])
    .flatMap((pattern) => [...read(FILE).matchAll(new RegExp(pattern, "gu"))])
    .map(({ groups }) => groups && { ...groups });
}

/**
 * Reads a file of jj-kit's.
 *
 * @param file - Its path from the root.
 * @returns Its text.
 */
function read(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

describe("TOOL_VERSIONS", () => {
  test("is what jj-kit itself runs", () => {
    // Given - the root's packages, with the catalog's versions filled in
    const { dependencies, devDependencies, packageManager } = JSON.parse(
      read("package.json")
    ) as Manifest;

    const { catalog } = parse(read("pnpm-workspace.yaml")) as {
      catalog: Record<string, string>;
    };

    const own: Record<string, string | undefined> = {
      ...dependencies,
      ...devDependencies,
      ...catalog,
      pnpm: packageManager.replace("pnpm@", ""),
    };

    // When - each tool is looked up there
    const expected = Object.fromEntries(
      Object.keys(TOOL_VERSIONS).map((name) => [name, own[name]])
    );

    // Then - they're the same
    expect(TOOL_VERSIONS).toEqual(expected);
  });
});

describe("renovate.json5", () => {
  test("finds every version and pin in the file", () => {
    // When - its custom managers read the file as Renovate does
    const found = findVersions();

    // Then - none is missed, and nothing else is taken for one
    expect(found).toEqual([
      ...Object.entries(TOOL_VERSIONS).map(([depName, currentValue]) => ({
        currentValue,
        depName,
      })),
      ...Object.entries(ACTION_PINS).map(([depName, { sha, tag }]) => ({
        currentDigest: sha,
        currentValue: tag,
        depName,
      })),
    ]);
  });
});
