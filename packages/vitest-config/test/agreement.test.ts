/*
 * Runs the same globs through `createConfig`'s check and through the real
 * Vitest, whose coverage reads them its own way, and compares what each says
 * is measured.
 */

import path from "node:path";
import { afterEach, beforeAll, describe, expect, test } from "vitest";
import { configDefaults } from "vitest/config";

import { findProblems } from "../src/check-globs.ts";
import { ADD_TEST, makeRepo, removeRepos, runVitest } from "./fixture.ts";

/** A module with one line, so it counts whether or not a test imports it. */
const MODULE = "export const VALUE = String(1);\n";

/** A test that covers one file of each folder a glob may name. */
const TEST = `import "./a.ts";
import "./gen/tested.ts";
${ADD_TEST}`;

/** The repo every case runs in, but its config. */
const FILES = {
  "main.ts": MODULE,
  "scripts/tool.mts": MODULE,
  "src/.hidden/dot.ts": MODULE,
  "src/(group)/page.ts": MODULE,
  "src/a.test.ts": TEST,
  "src/a.ts": MODULE,
  "src/add.ts": "export const add = (a: number, b: number) => a + b;\n",
  "src/b.spec.ts": MODULE,
  "src/gen/tested.ts": MODULE,
  "src/gen/untested.ts": MODULE,
};

/** The test files' globs, unless a case leaves them to a project. */
const TESTS = ["src/a.test.ts"];

/** Globs to measure, alone. */
const SOURCES = [
  "**/*.ts",
  "*.config.ts",
  "*.ts",
  "./src/*.ts",
  "SOURCE/*.ts",
  "empty",
  "main.ts",
  "scripts",
  "scripts/",
  "src",
  "src//a.ts",
  "src/!(a).ts",
  "src/(group)/*.ts",
  "src/*.test.ts",
  "src/**/",
  "src/.hidden/**",
  "src/\\(group\\)/*.ts",
  "src/gen/*/",
  "src/gen/../a.ts",
  "src/{a,gen/untested}.ts",
  "vitest.config.ts",
  "{scripts,src}/**/*.{mts,ts}",
];

/** Files and globs to leave out of `src/**\/*.ts`. */
const EXCLUDES = [
  "**/gen/**",
  "**/gen/**/",
  "**/untested.ts",
  "./src/gen/**",
  "gen",
  "main.ts",
  "src//gen/**",
  "src/a.test.ts",
  "src/a.ts",
  "src/ge*",
  "src/gen",
  "src/gen/",
  "src/gen/*",
  "src/gen/**",
  "src/gen/**/",
  "src/gen/*/",
  "src/gen/tested.ts",
  "tested.ts",
];

/**
 * Runs Vitest with plain options, past the check, to see what it measures.
 *
 * @returns The measured files, and the repo's root.
 */
function measure({
  exclude = [],
  hasProjects = false,
  sources,
}: {
  /** The files left out. */
  exclude?: string[];

  /** Whether a project names the test files, rather than the root. */
  hasProjects?: boolean;

  /** The globs to measure. */
  sources: string[];
}): { measured: string[]; root: string } {
  const config = {
    test: {
      coverage: {
        exclude,
        include: sources,
        provider: "v8",
        reporter: ["json-summary"],
      },
      ...(hasProjects
        ? { projects: [{ extends: false, test: { include: TESTS } }] }
        : { include: TESTS }),
    },
  };

  const root = makeRepo({
    ...FILES,
    "vitest.config.ts": `export default ${JSON.stringify(config)};\n`,
  });

  return { measured: runVitest({ root }).measured, root };
}

/**
 * Names a folder beside the repo by a glob from the repo's root.
 *
 * @param dir - The folder.
 * @returns The glob.
 */
function toSiblingGlob(dir: string): string {
  return `../${path.basename(dir)}/*.ts`;
}

describe("the check and Vitest agree", () => {
  afterEach(removeRepos);

  test.each(SOURCES.map((source) => ({ description: source })))(
    "on the source glob $description",
    ({ description: source }) => {
      // Given - what Vitest measures for it
      const { measured, root } = measure({ sources: [source] });

      // When - the check reads it
      const problems = findProblems({
        exclude: {},
        root,
        sources: [source],
        tests: TESTS,
      });

      // Then - it complains exactly when nothing was measured
      expect(problems.length === 0, measured.join()).toBe(measured.length > 0);
    }
  );

  test.each([
    { description: "src/*.spec.ts" },
    { description: "src/*.test.ts" },
    { description: "src/*.ts" },
  ])(
    "on the source glob $description, with projects",
    ({ description: source }) => {
      // Given - what Vitest measures when a project names the tests
      const { measured, root } = measure({
        hasProjects: true,
        sources: [source],
      });

      // When - the check reads it with Vitest's default test globs
      const problems = findProblems({
        exclude: {},
        root,
        sources: [source],
        tests: configDefaults.include,
      });

      // Then - it complains exactly when nothing was measured
      expect(problems.length === 0, measured.join()).toBe(measured.length > 0);
    }
  );

  test.each([
    { description: "a relative glob", toGlob: toSiblingGlob },
    { description: "an absolute glob", toGlob: (dir: string) => `${dir}/*.ts` },
  ])("on $description outside the root", ({ toGlob }) => {
    // Given - what Vitest measures for a glob of a folder beside the repo
    const source = toGlob(makeRepo({ "other.ts": MODULE }));
    const { measured, root } = measure({ sources: [source] });

    // When - the check reads it
    const problems = findProblems({
      exclude: {},
      root,
      sources: [source],
      tests: TESTS,
    });

    // Then - nothing was measured, and it complains
    expect(measured).toEqual([]);
    expect(problems).toHaveLength(1);
  });

  test("but on [!a], which Vitest reads two ways, the check refuses", () => {
    // Given - a glob for any one letter but a, which matches no file
    const source = "src/[!a].ts";

    // When - Vitest measures it, and the check reads it
    const { measured, root } = measure({ sources: [source] });

    const problems = findProblems({
      exclude: {},
      root,
      sources: [source],
      tests: TESTS,
    });

    // Then - Vitest wrongly keeps the tested `a.ts`, and the check complains
    expect(measured).toEqual(["src/a.ts"]);
    expect(problems).toHaveLength(1);
  });
});

describe("the check and Vitest agree, among src/**/*.ts,", () => {
  afterEach(removeRepos);

  /** What Vitest measures with nothing left out. */
  let all: string[] = [];

  beforeAll(() => {
    all = measure({ sources: ["src/**/*.ts"] }).measured;
  });

  test.each(EXCLUDES.map((exclude) => ({ description: exclude })))(
    "on the exclude $description",
    ({ description: exclude }) => {
      // Given - what Vitest measures without it
      const sources = ["src/**/*.ts"];
      const { measured, root } = measure({ exclude: [exclude], sources });

      // When - the check reads it
      const problems = findProblems({
        exclude: { [exclude]: "a reason" },
        root,
        sources,
        tests: TESTS,
      });

      // Then - it passes only one that takes files away, and never one that
      // hides a folder's untested file without naming it
      const isHalfHidden =
        measured.includes("src/gen/tested.ts") &&
        !measured.includes("src/gen/untested.ts") &&
        !exclude.endsWith("untested.ts");

      expect(problems.length === 0, measured.join()).toBe(
        measured.length < all.length && !isHalfHidden
      );
    }
  );
});
