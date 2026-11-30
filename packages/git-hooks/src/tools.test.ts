import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { resolveToolBin } from "./tools.ts";

/** This package's own folder, whose install holds both tools. */
const PACKAGE_ROOT: string = path.resolve(import.meta.dirname, "..");

let scratch: string;

beforeEach(() => {
  scratch = mkdtempSync(path.join(tmpdir(), "jj-kit-hooks-tools-"));
});

afterEach(() => {
  rmSync(scratch, { force: true, recursive: true });
});

/**
 * Writes a fake `eslint` package whose manifest holds `bin`.
 *
 * @param bin - the manifest's `bin` field, left out when `undefined`.
 */
function writeFakeEslint(bin: unknown): void {
  const folder = path.join(scratch, "node_modules", "eslint");

  mkdirSync(folder, { recursive: true });

  writeFileSync(
    path.join(folder, "package.json"),
    JSON.stringify({ bin, name: "eslint" })
  );
}

describe("resolveToolBin", () => {
  test.each([
    { description: "ESLint's map", expected: "bin/eslint.js", name: "eslint" },
    {
      description: "Prettier's string",
      expected: "bin/prettier.cjs",
      name: "prettier",
    },
  ] as const)("reads $description of commands", ({ expected, name }) => {
    // Given - a folder that installs the tool
    // When - its command is resolved
    const bin = resolveToolBin({ name, root: PACKAGE_ROOT });

    // Then - it's the tool's own script
    expect(bin?.endsWith(path.join(name, expected))).toBe(true);
  });

  test("finds nothing when the tool isn't installed", () => {
    // Given - an empty folder
    // When - ESLint's command is resolved
    const bin = resolveToolBin({ name: "eslint", root: scratch });

    // Then - there's none
    expect(bin).toBeUndefined();
  });

  test.each([
    { bin: undefined, description: "no bin" },
    { bin: { other: "bin/other.js" }, description: "no command of its name" },
  ])("finds nothing when the manifest has $description", ({ bin }) => {
    // Given - a fake ESLint whose manifest names no `eslint` command
    writeFakeEslint(bin);

    // When - its command is resolved
    const resolved = resolveToolBin({ name: "eslint", root: scratch });

    // Then - there's none
    expect(resolved).toBeUndefined();
  });
});
