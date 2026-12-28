import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { resolveToolBin } from "./tools.ts";

/** This package's own folder, whose workspace install links both tools. */
const PACKAGE_ROOT: string = path.resolve(import.meta.dirname, "..");

/** The module under test, as a URL a child Node can import. */
const TOOLS_URL: string = pathToFileURL(
  path.join(import.meta.dirname, "tools.ts")
).href;

/** A file name longer than the 255 bytes macOS and Linux allow. */
const LONG_NAME_LENGTH = 300;

/** A fake ESLint's command, relative to its package folder. */
const FAKE_BIN = "bin/eslint.js";

let scratch: string;

/**
 * Writes a fake `eslint` package into a `node_modules` folder.
 *
 * @returns the fake package's folder.
 */
function writeFakeEslint({
  manifest = { bin: { eslint: FAKE_BIN }, name: "eslint" },
  nodeModules = path.join(scratch, "node_modules"),
}: {
  /** The manifest's JSON value, ESLint's own shape by default. */
  manifest?: unknown;

  /** The folder to write it into, the scratch folder's by default. */
  nodeModules?: string;
} = {}): string {
  const folder = path.join(nodeModules, "eslint");

  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, "package.json"), JSON.stringify(manifest));

  return folder;
}

describe("resolveToolBin", () => {
  beforeEach(() => {
    scratch = mkdtempSync(path.join(tmpdir(), "jj-kit-hooks-tools-"));
  });

  afterEach(() => {
    rmSync(scratch, { force: true, recursive: true });
  });

  test.each([
    { description: "ESLint's map", expected: "bin/eslint.js", name: "eslint" },
    {
      description: "Prettier's string",
      expected: "bin/prettier.cjs",
      name: "prettier",
    },
    {
      description: "okf-tools' map",
      expected: "dist/okf-bin.js",
      name: "@jjloneman/okf-tools",
    },
  ] as const)("reads $description of commands", ({ expected, name }) => {
    // Given - a folder that installs the tool

    // When - its command is resolved
    const bin = resolveToolBin({ name, root: PACKAGE_ROOT });

    // Then - it's the tool's own script, through the folder's own link
    expect(bin).toBe(path.join(PACKAGE_ROOT, "node_modules", name, expected));
  });

  test("reads through a linked node_modules", () => {
    // Given - a repo whose node_modules links to a folder elsewhere
    const root = path.join(scratch, "repo");

    writeFakeEslint({ nodeModules: path.join(scratch, "elsewhere") });
    mkdirSync(root);

    symlinkSync(
      path.join(scratch, "elsewhere"),
      path.join(root, "node_modules")
    );

    // When - ESLint's command is resolved
    const bin = resolveToolBin({ name: "eslint", root });

    // Then - it's found, through the repo's own path
    expect(bin).toBe(path.join(root, "node_modules", "eslint", FAKE_BIN));
  });

  test.each([
    { description: "nothing installed", setUp: (): void => undefined },
    {
      description: "a dangling link",
      setUp: (): void => {
        mkdirSync(path.join(scratch, "node_modules"));

        symlinkSync(
          path.join(scratch, "nowhere"),
          path.join(scratch, "node_modules", "eslint")
        );
      },
    },
    {
      description: "a link loop",
      setUp: (): void => {
        mkdirSync(path.join(scratch, "node_modules"));

        symlinkSync(
          path.join(scratch, "node_modules", "eslint"),
          path.join(scratch, "node_modules", "eslint")
        );
      },
    },
    {
      description: "a node_modules file",
      setUp: (): void => {
        writeFileSync(path.join(scratch, "node_modules"), "");
      },
    },
    {
      description: "a package.json folder",
      setUp: (): void => {
        mkdirSync(
          path.join(scratch, "node_modules", "eslint", "package.json"),
          {
            recursive: true,
          }
        );
      },
    },
  ])("finds nothing with $description", ({ setUp }) => {
    // Given - a repo with no readable ESLint manifest
    setUp();

    // When - ESLint's command is resolved
    const bin = resolveToolBin({ name: "eslint", root: scratch });

    // Then - there's none
    expect(bin).toBeUndefined();
  });

  test("ignores a tool installed above the repo", () => {
    // Given - ESLint in the parent folder's node_modules only
    const root = path.join(scratch, "repo");

    writeFakeEslint();
    mkdirSync(root);

    // When - the repo's ESLint command is resolved
    const bin = resolveToolBin({ name: "eslint", root });

    // Then - there's none
    expect(bin).toBeUndefined();
  });

  test("ignores a tool in NODE_PATH", () => {
    // Given - ESLint in a NODE_PATH folder only, which Node reads at start
    const library = path.join(scratch, "library");

    writeFakeEslint({ nodeModules: library });

    // When - a Node started with that NODE_PATH resolves ESLint's command
    const output = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `const { resolveToolBin } = await import(${JSON.stringify(TOOLS_URL)});
        const bin = resolveToolBin({ name: "eslint", root: process.cwd() });
        process.stdout.write(String(bin));`,
      ],
      {
        cwd: scratch,
        encoding: "utf8",
        env: { ...process.env, NODE_PATH: library },
      }
    );

    // Then - there's none
    expect(output).toBe("undefined");
  });

  test("throws when the manifest can't be read", () => {
    // Given - a root whose name is too long for the file system, which fails
    // the read even for root, unlike a file mode
    const root = path.join(scratch, "x".repeat(LONG_NAME_LENGTH));

    // When - ESLint's command is resolved
    const resolve = (): string | undefined =>
      resolveToolBin({ name: "eslint", root });

    // Then - the read error is thrown, not hidden as "not installed"
    expect(resolve).toThrow(/ENAMETOOLONG/u);
  });

  test("names the manifest when it isn't valid JSON", () => {
    // Given - a truncated manifest
    const folder = path.join(scratch, "node_modules", "eslint");

    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, "package.json"), '{"bin":');

    // When - ESLint's command is resolved
    const resolve = (): string | undefined =>
      resolveToolBin({ name: "eslint", root: scratch });

    // Then - the error names the file
    expect(resolve).toThrow(
      `${folder}/package.json isn't valid JSON: SyntaxError`
    );
  });

  test.each([
    { description: "has no bin", manifest: { name: "eslint" } },
    {
      description: "has no command of its name",
      manifest: { bin: { other: "bin/other.js" } },
    },
    { description: "has an empty bin", manifest: { bin: "" } },
    {
      description: "has a command that isn't a path",
      manifest: { bin: { eslint: 5 } },
    },
    { description: "is null", manifest: null },
    { description: "is a string", manifest: "eslint" },
  ])("finds nothing when the manifest $description", ({ manifest }) => {
    // Given - a fake ESLint whose manifest names no `eslint` command
    writeFakeEslint({ manifest });

    // When - its command is resolved
    const bin = resolveToolBin({ name: "eslint", root: scratch });

    // Then - there's none
    expect(bin).toBeUndefined();
  });
});
