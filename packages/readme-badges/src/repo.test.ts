import { readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import {
  aliasComposed,
  COMPOSED,
  DECOMPOSED,
  json,
  makeRepo,
  removeRepos,
  ROOT_MANIFEST,
} from "../test/fixture.ts";
import { BadgeError } from "./errors.ts";
import { composePath, findRoot, loadRoot } from "./repo.ts";

describe("composePath", () => {
  afterEach(removeRepos);

  test("composes a decomposed name that leads to the same folder", () => {
    // Given - a folder macOS keeps decomposed, found by either form
    const dir = makeRepo({ [`${DECOMPOSED}/a.md`]: "" });

    aliasComposed({ root: dir });

    // When - a path in it is written as git holds it
    const file = composePath({ dir, file: `${DECOMPOSED}/a.md` });

    // Then - the name is composed
    expect(file).toBe(`${COMPOSED}/a.md`);
  });

  test.each([
    {
      composed: "\u00EA\u0323",
      decomposed: "e\u0302\u0323",
      description: "marks out of their usual order",
    },
    {
      composed: "\u1EBF",
      decomposed: "\u00EA\u0301",
      description: "a mark after a composed letter",
    },
    {
      composed: "\uAC01",
      decomposed: "\uAC00\u11A8",
      description: "a Hangul syllable and its last letter",
    },
  ])(
    "composes $description as git on macOS does",
    ({ composed, decomposed }) => {
      // Given - a folder found by either form
      const root = makeRepo({ [`${decomposed}/a.md`]: "" });

      aliasComposed({ composed, decomposed, root });

      // When - a path in it is written as git holds it
      const file = composePath({ dir: root, file: `${decomposed}/a.md` });

      // Then - it's the name git on macOS committed for that folder
      expect(file).toBe(`${composed}/a.md`);
    }
  );

  test("keeps a decomposed name the composed one doesn't lead to", () => {
    // Given - a root with neither folder
    const dir = makeRepo();

    // When - a path in it is written as git holds it
    const file = composePath({ dir, file: `${DECOMPOSED}/a.md` });

    // Then - it's as given
    expect(file).toBe(`${DECOMPOSED}/a.md`);
  });

  test("keeps two folders whose names differ only in form apart", () => {
    // Given - the decomposed folder, then the composed one, which is the
    // same folder where the filesystem reads both forms alike
    const dir = makeRepo({
      [`${DECOMPOSED}/a.md`]: "",
      // eslint-disable-next-line perfectionist/sort-objects -- in this order
      [`${COMPOSED}/a.md`]: "",
    });

    const isOneFolder =
      readdirSync(dir).filter((name) => name.normalize("NFC") === COMPOSED)
        .length === 1;

    // When - a path in the decomposed one is written as git holds it
    const file = composePath({ dir, file: `${DECOMPOSED}/a.md` });

    // Then - it names the composed folder only when they're one
    expect(file).toBe(`${isOneFolder ? COMPOSED : DECOMPOSED}/a.md`);
  });

  test("leaves a look-alike character git keeps as it is", () => {
    // Given - a folder named with the ohm sign, not the Greek letter
    const dir = makeRepo({ "\u2126/a.md": "" });

    // When - a path in it is written as git holds it
    const file = composePath({ dir, file: "\u2126/a.md" });

    // Then - it's unchanged
    expect(file).toBe("\u2126/a.md");
  });
});

describe("findRoot", () => {
  afterEach(removeRepos);

  test.each([
    {
      description: ".git as a folder",
      files: {},
    },
    {
      description: ".git as a worktree's file",
      files: { ".git": "gitdir: /elsewhere\n", ".git/HEAD": null },
    },
    {
      description: "pnpm-workspace.yaml alone",
      files: { ".git/HEAD": null },
    },
  ])("finds the root by $description", ({ files }) => {
    // Given - a repo whose root holds that marker
    const root = makeRepo(files);

    // When - the root is found from a package's folder
    const found = findRoot(path.join(root, "packages/widget"));

    // Then - it's the repo's root
    expect(found).toBe(root);
  });

  test("fails when no folder up to the filesystem's root has a marker", () => {
    // Given - the filesystem's root, which holds neither marker

    // When - the root is looked for there

    // Then - it fails saying why
    expect(() => findRoot(path.parse(process.cwd()).root)).toThrow(
      new BadgeError(
        "no folder above it holds .git or pnpm-workspace.yaml, so its repo root is unknown"
      )
    );
  });
});

describe("loadRoot", () => {
  afterEach(removeRepos);

  test.each([
    {
      description: "a pnpm-workspace.yaml",
      files: {},
      isPnpm: true,
      manifest: ROOT_MANIFEST,
    },
    {
      description: "a pnpm packageManager alone",
      files: { "pnpm-workspace.yaml": null },
      isPnpm: true,
      manifest: ROOT_MANIFEST,
    },
    {
      description: "a pnpm-lock.yaml alone",
      files: {
        "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
        "pnpm-workspace.yaml": null,
      },
      isPnpm: true,
      manifest: { name: "widget" },
    },
    {
      description: "none of them",
      files: { "pnpm-workspace.yaml": null },
      isPnpm: false,
      manifest: { name: "widget" },
    },
  ])("tells a pnpm repo by $description", ({ files, isPnpm, manifest }) => {
    // Given - a root with that setup
    const root = makeRepo({ ...files, "package.json": json(manifest) });

    // When - it's loaded
    const facts = loadRoot(root);

    // Then - it reads as pnpm or not
    expect(facts.isPnpm).toBe(isPnpm);
  });

  test("reads a root with no package.json as an empty one", () => {
    // Given - a root whose package lives in a folder
    const root = makeRepo({
      "package.json": null,
      "pnpm-workspace.yaml": null,
    });

    // When - it's loaded
    const facts = loadRoot(root);

    // Then - its manifest is empty, and it isn't read as pnpm
    expect(facts).toMatchObject({
      isPnpm: false,
      manifest: {},
      manifestText: "{}",
    });
  });
});
