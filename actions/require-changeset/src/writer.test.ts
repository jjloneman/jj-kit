import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { git, readRevisions } from "./readers.ts";
import {
  analyzeRenovateChange,
  type ParseYaml,
  type RenovateChange,
  type Tree,
} from "./ships.ts";
import { writeChangeset } from "./writer.ts";

vi.mock(import("node:child_process"), () => ({ execFileSync: vi.fn() }));

vi.mock(import("node:fs"), () => ({
  existsSync: vi.fn(),
  mkdtempSync: vi.fn(),
  renameSync: vi.fn(),
  rmSync: vi.fn(),
  writeFileSync: vi.fn(),
}));

vi.mock(import("./readers.ts"), () => ({
  git: vi.fn(),
  packFiles: vi.fn(),
  readRevisions: vi.fn(),
  splitNul: (output: string) =>
    output.split("\0").filter((entry) => entry !== ""),
}));

vi.mock(import("./ships.ts"), () => ({ analyzeRenovateChange: vi.fn() }));

/** The base commit's SHA in every case. */
const BASE = "0123456789abcdef0123456789abcdef01234567";

/** The changeset a branch named `renovate/npm-patch-and-minor` gets. */
const FILE = ".changeset/renovate-npm-patch-and-minor-0123456789ab.md";

/** How the fakes behave in one case. */
type Fakes = {
  /** What the analysis finds. */
  change?: RenovateChange;

  /** Whether the changeset's path already exists. */
  exists?: boolean;

  /** What `pnpm --version` prints. */
  pnpmVersion?: string;

  /** The untracked files under `.changeset`. */
  untracked?: string[];

  /** An error `git write-tree` throws. */
  writeTreeError?: Error;
};

/** An empty tree, which the mocked analysis never reads. */
const EMPTY_TREE: Tree = {
  has: () => false,
  isSubmodule: () => false,
  list: () => [],
  read: () => undefined,
};

/** The Node version the process reports, kept to restore it. */
const REAL_NODE = process.versions.node;

/**
 * Points the mocks at fakes.
 *
 * @param fakes - how they behave.
 */
function fake(fakes: Fakes): void {
  vi.mocked(execFileSync).mockImplementation((command, args) => {
    if (command === "pnpm" && args?.[0] === "--version") {
      return `${fakes.pnpmVersion ?? "12.22.0"}\n`;
    }

    if (args?.[0] === "write-tree") {
      if (fakes.writeTreeError !== undefined) {
        throw fakes.writeTreeError;
      }

      return "feedface\n";
    }

    return "";
  });

  vi.mocked(git).mockImplementation((args) => {
    switch (args[0]) {
      case "diff": {
        return "pnpm-workspace.yaml\0";
      }

      case "ls-files": {
        return (fakes.untracked ?? []).map((file) => `${file}\0`).join("");
      }

      default: {
        return `${BASE}\n`;
      }
    }
  });

  vi.mocked(readRevisions).mockReturnValue({
    after: EMPTY_TREE,
    before: EMPTY_TREE,
  });

  vi.mocked(analyzeRenovateChange).mockReturnValue(
    fakes.change ?? {
      hasOtherChanges: false,
      shippedPackages: ["@acme/a", "@acme/b"],
    }
  );

  vi.mocked(existsSync).mockReturnValue(fakes.exists ?? false);
  vi.mocked(mkdtempSync).mockImplementation((prefix) => `${prefix}abc`);
}

/**
 * Reads the `parseYaml` the writer passed to the analysis.
 *
 * @returns it.
 */
function passedParseYaml(): ParseYaml {
  const [options] = vi.mocked(analyzeRenovateChange).mock.calls[0] ?? [];

  if (options === undefined) {
    throw new Error("The analysis didn't run.");
  }

  return options.parseYaml;
}

/**
 * Reads what the writer wrote, with its path.
 *
 * @returns the path renamed into place and the text.
 */
function written(): { file: unknown; text: unknown } {
  const [, text] = vi.mocked(writeFileSync).mock.calls[0] ?? [];
  const [, file] = vi.mocked(renameSync).mock.calls[0] ?? [];

  return { file, text };
}

describe("writeChangeset", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
    Object.defineProperty(process.versions, "node", { value: REAL_NODE });
  });

  test("writes a patch changeset for each package the branch ships", () => {
    // Given - a branch shipping two packages, with a repeated dependency.
    fake({});

    // When - it runs.
    const code = writeChangeset([
      "renovate/npm-patch-and-minor",
      "zod",
      "eslint",
      "zod",
    ]);

    // Then - it wrote them at patch, through a partial file, and said so.
    expect(code).toBe(0);

    expect(written()).toStrictEqual({
      file: FILE,
      text:
        '---\n"@acme/a": patch\n"@acme/b": patch\n---\n\n' +
        "Update `eslint` and `zod`.\n",
    });

    expect(writeFileSync).toHaveBeenCalledWith(
      ".changeset/.renovate-npm-patch-and-minor-0123456789ab.md.partial",
      expect.any(String)
    );

    expect(rmSync).toHaveBeenCalledWith(
      ".changeset/.renovate-npm-patch-and-minor-0123456789ab.md.partial",
      { force: true }
    );

    expect(console.log).toHaveBeenCalledWith(`Wrote ${FILE}.`);
  });

  test.each([
    {
      description: "no dependency",
      names: [],
      summary: "Update dependencies.",
    },
    { description: "one dependency", names: ["zod"], summary: "Update `zod`." },
    {
      description: "three dependencies",
      names: ["c", "a", "b"],
      summary: "Update `a`, `b` and `c`.",
    },
  ])("words the summary for $description", ({ names, summary }) => {
    // Given - a branch shipping one package.
    fake({ change: { hasOtherChanges: false, shippedPackages: ["x"] } });

    // When - it runs with those names.
    writeChangeset(["renovate/x", ...names]);

    // Then - the summary lists them.
    expect(written().text).toBe(`---\n"x": patch\n---\n\n${summary}\n`);
  });

  test("writes an empty changeset when the branch only needs one", () => {
    // Given - a branch that changes a file needing a changeset but no release.
    fake({ change: { hasOtherChanges: true, shippedPackages: [] } });

    // When - it runs.
    const code = writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - the changeset names no package.
    expect(code).toBe(0);
    expect(written().text).toBe("---\n---\n");
  });

  test("writes nothing when the branch needs no changeset", () => {
    // Given - a branch that changes only the lockfile.
    fake({ change: { hasOtherChanges: false, shippedPackages: [] } });

    // When - it runs.
    const code = writeChangeset(["renovate/lock-file-maintenance"]);

    // Then - nothing is written.
    expect(code).toBe(0);
    expect(writeFileSync).not.toHaveBeenCalled();

    expect(console.log).toHaveBeenCalledWith("This branch needs no changeset.");
  });

  test.each([
    {
      branch: "renovate/Major-ESLint_10.x",
      description: "an odd branch name",
      file: ".changeset/renovate-major-eslint-10-x-0123456789ab.md",
    },
    {
      branch: "renovate/",
      description: "a branch name with nothing after the prefix",
      file: ".changeset/renovate-0123456789ab.md",
    },
  ])("names the changeset for $description", ({ branch, file }) => {
    // Given - a branch shipping a package.
    fake({});

    // When - it runs on that branch.
    writeChangeset([branch]);

    // Then - the name keeps only letters, digits and hyphens.
    expect(written().file).toBe(file);
  });

  test("removes the files an earlier run left uncommitted", () => {
    // Given - a stale changeset and partial file, and another untracked file.
    fake({
      untracked: [
        ".changeset/renovate-old-aaaaaaaaaaaa.md",
        ".changeset/.renovate-old-bbbbbbbbbbbb.md.partial",
        ".changeset/x.md",
      ],
    });

    // When - it runs.
    writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - only the writer's own are removed.
    expect(rmSync).toHaveBeenCalledWith(
      ".changeset/renovate-old-aaaaaaaaaaaa.md",
      { force: true }
    );

    expect(rmSync).toHaveBeenCalledWith(
      ".changeset/.renovate-old-bbbbbbbbbbbb.md.partial",
      { force: true }
    );

    expect(rmSync).not.toHaveBeenCalledWith(".changeset/x.md", {
      force: true,
    });
  });

  test("snapshots the working tree through an index of its own", () => {
    // Given - a branch shipping a package.
    fake({});

    // When - it runs.
    writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - git read the tree into a temporary index and removed it.
    const indexes = vi
      .mocked(execFileSync)
      .mock.calls.filter(([command]) => command === "git")
      .map(([, args, options]) => [
        args?.[0],
        (options as { env?: Record<string, string> }).env?.GIT_INDEX_FILE,
      ]);

    expect(indexes).toStrictEqual([
      ["read-tree", expect.stringMatching(/write-changeset-abc\/index$/u)],
      ["add", expect.stringMatching(/write-changeset-abc\/index$/u)],
      ["write-tree", expect.stringMatching(/write-changeset-abc\/index$/u)],
    ]);

    expect(rmSync).toHaveBeenCalledWith(
      expect.stringMatching(/write-changeset-abc$/u),
      { force: true, recursive: true }
    );

    expect(readRevisions).toHaveBeenCalledWith({
      after: "feedface",
      before: BASE,
    });

    expect(git).toHaveBeenCalledWith([
      "diff",
      "--name-only",
      "--no-renames",
      "-z",
      BASE,
      "feedface",
    ]);

    expect(analyzeRenovateChange).toHaveBeenCalledWith(
      expect.objectContaining({ changedFiles: ["pnpm-workspace.yaml"] })
    );
  });

  test("removes the temporary index when git fails", () => {
    // Given - a `git write-tree` that fails.
    fake({ writeTreeError: new Error("disk full") });

    // When - it runs.
    const code = writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - it failed, and the index's folder is gone.
    expect(code).toBe(1);
    expect(console.error).toHaveBeenCalledWith("write-changeset: disk full");

    expect(rmSync).toHaveBeenCalledWith(
      expect.stringMatching(/write-changeset-abc$/u),
      { force: true, recursive: true }
    );
  });

  test("removes the partial file when the write fails", () => {
    // Given - a write that fails.
    fake({});

    vi.mocked(writeFileSync).mockImplementation(() => {
      throw new Error("read-only");
    });

    // When - it runs.
    const code = writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - nothing was renamed into place, and the partial file is gone.
    expect(code).toBe(1);
    expect(renameSync).not.toHaveBeenCalled();

    expect(rmSync).toHaveBeenCalledWith(
      ".changeset/.renovate-npm-patch-and-minor-0123456789ab.md.partial",
      { force: true }
    );
  });

  test("fails rather than overwrite a changeset the base has", () => {
    // Given - the changeset's path already exists.
    fake({ exists: true });

    // When - it runs.
    const code = writeChangeset(["renovate/npm-patch-and-minor"]);

    // Then - it failed, writing nothing.
    expect(code).toBe(1);
    expect(writeFileSync).not.toHaveBeenCalled();

    expect(console.error).toHaveBeenCalledWith(
      `write-changeset: ${FILE} already exists in the base branch.`
    );
  });

  test("fails without a branch name", () => {
    // Given - no arguments.
    fake({});

    // When - it runs.
    const code = writeChangeset([]);

    // Then - it failed with its usage, before running anything.
    expect(code).toBe(1);

    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining("usage: write-changeset.ts <branch>")
    );

    expect(execFileSync).not.toHaveBeenCalled();
  });

  test("fails on Node older than 26", () => {
    // Given - Node 24.
    fake({});
    Object.defineProperty(process.versions, "node", { value: "24.22.3" });

    // When - it runs.
    const code = writeChangeset(["renovate/x"]);

    // Then - it failed, naming both versions.
    expect(code).toBe(1);

    expect(console.error).toHaveBeenCalledWith(
      "write-changeset: needs Node 26 or later, but found 24.22.3."
    );
  });

  test.each([
    { description: "an older minor", version: "10.25.9" },
    { description: "an older major", version: "9.30.0" },
    { description: "an unreadable version", version: "next" },
  ])("fails on pnpm with $description", ({ version }) => {
    // Given - that pnpm.
    fake({ pnpmVersion: version });

    // When - it runs.
    const code = writeChangeset(["renovate/x"]);

    // Then - it failed, naming both versions.
    expect(code).toBe(1);

    expect(console.error).toHaveBeenCalledWith(
      `write-changeset: needs pnpm 10.26 or later, but found ${version}.`
    );
  });

  test.each([
    { description: "the oldest it takes", version: "10.26.0" },
    { description: "a newer major", version: "13.0.0" },
  ])("runs on pnpm with $description", ({ version }) => {
    // Given - that pnpm.
    fake({ pnpmVersion: version });

    // When - it runs.
    const code = writeChangeset(["renovate/x"]);

    // Then - it wrote the changeset.
    expect(code).toBe(0);
  });
});

describe("the writer's parseYaml", () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  test.each([
    { description: "no document", expected: null, output: "[]" },
    { description: "one empty document", expected: null, output: "[null]" },
    { description: "one document", expected: { a: 1 }, output: '[{"a":1}]' },
  ])("reads $description", ({ expected, output }) => {
    // Given - the CLI prints that.
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    fake({});
    writeChangeset(["renovate/x"]);
    vi.mocked(execFileSync).mockReturnValue(output);

    // When - the analysis parses a file.
    const parsed = passedParseYaml()("a: 1\n");

    /*
     * Then - it gets the document, through the CLI at an exact version.
     *
     * - The test names no version, since Renovate bumps the writer's alone.
     */
    expect(parsed).toStrictEqual(expected);

    expect(execFileSync).toHaveBeenLastCalledWith(
      "pnpm",
      [
        "--silent",
        "dlx",
        expect.stringMatching(/^yaml@\d+\.\d+\.\d+$/u),
        "--json",
        "--merge",
        "--strict",
      ],
      expect.objectContaining({ input: "a: 1\n" })
    );
  });

  test.each([
    { description: "several documents", output: "[1,2]" },
    { description: "something other than a list", output: "{}" },
  ])("throws on $description", ({ output }) => {
    // Given - the CLI prints that.
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    fake({});
    writeChangeset(["renovate/x"]);
    vi.mocked(execFileSync).mockReturnValue(output);

    // When - the analysis parses a file.
    const parse = (): unknown => passedParseYaml()("a: 1\n");

    // Then - it throws.
    expect(parse).toThrow("A YAML file the analysis reads isn't one document.");
  });
});
