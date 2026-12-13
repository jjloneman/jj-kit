import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import { json, makeRepo, removeRepos, ROOT_MANIFEST } from "../test/fixture.ts";
import { BadgeError } from "./errors.ts";
import { findRoot, loadRoot } from "./repo.ts";

afterEach(() => {
  removeRepos();
});

describe("findRoot", () => {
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
