import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import { makeRepo, removeRepos } from "../test/fixture.ts";
import { findRoot, loadRepo } from "./repo.ts";

/** A kit package the tests depend on. */
const NAME = "@jjloneman/jj-kit-tsconfig";

/**
 * Writes a `package.json` that depends on the kit package.
 *
 * @param spec - Its range.
 * @returns The manifest's text.
 */
function dependsOn(spec: string): string {
  return JSON.stringify({ devDependencies: { [NAME]: spec } });
}

describe("findRoot", () => {
  afterEach(removeRepos);

  test("goes up to the folder with .git, past a nested workspace", () => {
    // Given - a workspace of its own inside a repo
    const root = makeRepo({ "tools/a/pnpm-workspace.yaml": "" });

    // When - the root is looked for

    // Then - the repo's own wins
    expect(findRoot(path.join(root, "tools/a"))).toBe(root);
  });

  test("takes the nearest workspace when there's no .git", () => {
    // Given - an unpacked copy, with no .git
    const root = makeRepo({ "a/b.txt": "", "pnpm-workspace.yaml": "" });

    rmSync(path.join(root, ".git"), { recursive: true });

    // When - the root is looked for

    // Then - it's the workspace's folder
    expect(findRoot(path.join(root, "a"))).toBe(root);
  });

  test("fails outside any repo", () => {
    // Given - the filesystem's root, which is in no repo

    // When - the root is looked for

    // Then - it fails
    expect(() => findRoot(path.parse(process.cwd()).root)).toThrow(
      "holds .git or pnpm-workspace.yaml"
    );
  });
});

describe("loadRepo", () => {
  afterEach(removeRepos);

  test("reads each workspace package, through catalogs and an alias", () => {
    // Given - a workspace with one package left out
    const root = makeRepo({
      "package.json": `\uFEFF${JSON.stringify({
        dependencies: { [NAME]: "catalog:" },
        name: "acme",
      })}`,
      "packages/a/package.json": dependsOn("catalog:"),
      "packages/b/package.json": dependsOn("catalog:old"),
      "packages/c/package.json": dependsOn("catalog:none"),
      "packages/d/package.json": JSON.stringify({
        dependencies: { base: `npm:${NAME}@0.1.0` },
      }),
      "packages/left/package.json": dependsOn("9.9.9"),
      "packages/node_modules/x/package.json": dependsOn("9.9.9"),
      "pnpm-workspace.yaml": [
        "packages: ['packages/*', '!packages/left', 7]",
        `catalog: { '${NAME}': 0.2.0 }`,
        `catalogs: { old: { '${NAME}': 0.1.0 } }`,
      ].join("\n"),
    });

    // When - it's read
    const { dependencies, isWorkspace, name } = loadRepo(root);

    // Then - each range names the file that holds it, the root's own first
    const inCatalog = { file: "pnpm-workspace.yaml", isDev: true };

    expect({ found: dependencies.get(NAME), isWorkspace, name }).toEqual({
      found: [
        { ...inCatalog, isDev: false, isRoot: true, spec: "0.2.0" },
        { ...inCatalog, isRoot: false, spec: "0.2.0" },
        { ...inCatalog, isRoot: false, spec: "0.1.0" },
        { ...inCatalog, isRoot: false, spec: "catalog:" },
        {
          file: "packages/d/package.json",
          isDev: false,
          isRoot: false,
          spec: "0.1.0",
        },
      ],
      isWorkspace: true,
      name: "acme",
    });
  });

  test.each([
    { description: "a list", workspaces: ["packages/*"] },
    { description: "an object", workspaces: { packages: ["packages/*"] } },
  ])("reads workspaces given as $description", ({ workspaces }) => {
    // Given - npm's own way to name the packages
    const root = makeRepo({
      "package.json": JSON.stringify({ workspaces }),
      "packages/a/package.json": dependsOn("0.1.0"),
    });

    // When - it's read
    const { dependencies, isWorkspace } = loadRepo(root);

    // Then - the package is found, though it's no workspace to pnpm
    expect(dependencies.get(NAME)).toEqual([
      {
        file: "packages/a/package.json",
        isDev: true,
        isRoot: false,
        spec: "0.1.0",
      },
    ]);

    expect(isWorkspace).toBe(false);
  });

  test("reads an empty workspace file as no settings", () => {
    // Given - a workspace file with only a comment
    const root = makeRepo({ "pnpm-workspace.yaml": "# nothing yet\n" });

    // When - it's read

    // Then - it has no setting
    expect(loadRepo(root).workspace).toEqual({});
  });

  test("finds uses in workflows and actions, but not in a dot folder", () => {
    // Given - a step in each place, and a worktree's copy
    const action = "runs:\n  steps:\n    - uses: a/b@v1\n";

    const root = makeRepo({
      ".claude/worktrees/x/action.yml": action,
      ".github/actions/setup/action.yaml": action,
      ".github/workflows/ci.yml": action,
      "action.yml": action,
      "node_modules/x/action.yml": action,
    });

    // When - it's read

    // Then - only its own three files count
    expect(loadRepo(root).uses.map(({ file }) => file)).toEqual([
      ".github/actions/setup/action.yaml",
      ".github/workflows/ci.yml",
      "action.yml",
    ]);
  });

  test("names a workflow it can't read, and reads the rest", () => {
    // Given - a broken workflow, a dangling link and a good workflow
    const root = makeRepo({
      ".github/workflows/bad.yml": "a: [1\nb: 2",
      ".github/workflows/good.yml": "a:\n  - uses: a/b@v1\n",
    });

    symlinkSync("nowhere", path.join(root, ".github/workflows/gone.yml"));

    // When - it's read
    const { problems, uses } = loadRepo(root);

    // Then - both are named, and the good one counts
    expect(uses).toHaveLength(1);

    expect(problems).toEqual([
      expect.stringContaining("bad.yml: isn't valid YAML"),
      expect.stringContaining("gone.yml: can't be read"),
    ]);
  });

  test.each([
    {
      description: "a broken package.json",
      error: "package.json: can't be parsed",
      files: { "package.json": "{" },
    },
    {
      description: "a package.json that's a list",
      error: "package.json: doesn't hold an object",
      files: { "package.json": "[]" },
    },
    {
      description: "a package.json that's null",
      error: "package.json: doesn't hold an object",
      files: { "package.json": "null" },
    },
    {
      description: "a package.json that's text",
      error: "package.json: doesn't hold an object",
      files: { "package.json": '"x"' },
    },
    {
      description: "a broken workspace file",
      error: "pnpm-workspace.yaml: can't be parsed",
      files: { "pnpm-workspace.yaml": "a: [1\nb: 2" },
    },
  ])("fails on $description", ({ error, files }) => {
    // Given - a repo with the file

    // When - it's read

    // Then - the error names the file
    expect(() => loadRepo(makeRepo(files))).toThrow(error);
  });

  test("fails on a package.json that can't be read", () => {
    // Given - a folder where the file should be
    const root = makeRepo({});

    mkdirSync(path.join(root, "package.json"));

    // When - it's read

    // Then - the error names the file
    expect(() => loadRepo(root)).toThrow("package.json: can't be read");
  });
});
