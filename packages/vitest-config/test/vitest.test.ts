import { afterEach, describe, expect, test } from "vitest";

import {
  ADD,
  ADD_TEST,
  makeRepo,
  removeRepos,
  runVitest,
  STRAY_TEST,
  toConfig,
  UNTESTED,
} from "./fixture.ts";

/** The usual options, with tests beside the source. */
const ONE_PROJECT = toConfig(
  'sources: ["src/**/*.ts"], tests: ["src/**/*.test.ts"]'
);

/** Two packages, each a project with its own root. */
const TWO_PROJECTS = toConfig(`
  projects: ["a", "b"].map((name) => ({
    extends: false,
    root: \`packages/\${name}\`,
    test: { include: ["src/**/*.test.ts"], name },
  })),
  sources: ["packages/*/src/**/*.ts"]`);

/** What the kit's reporter says of a run that measured nothing. */
const MEASURED_NOTHING = "coverage measured no file";

describe("the gate, in the real Vitest", () => {
  afterEach(removeRepos);

  test("passes a covered repo, and never runs a stray test", () => {
    // Given - a covered module, and a failing test in a data folder
    const root = makeRepo({
      "data/stray.test.ts": STRAY_TEST,
      "src/add.test.ts": ADD_TEST,
      "src/add.ts": ADD,
      "vitest.config.ts": ONE_PROJECT,
    });

    // When - Vitest runs from a folder inside the repo
    const { code, measured, output } = runVitest({ cwd: "src", root });

    // Then - it passes, having measured the module alone
    expect(code, output).toBe(0);
    expect(measured).toEqual(["src/add.ts"]);
  });

  test("fails one uncovered line", () => {
    // Given - a module whose test leaves one function out
    const root = makeRepo({
      "src/add.test.ts": ADD_TEST,
      "src/add.ts": ADD + UNTESTED,
      "vitest.config.ts": ONE_PROJECT,
    });

    // When - Vitest runs
    const { code, output } = runVitest({ root });

    // Then - the threshold fails it
    expect(code, output).toBe(1);
    expect(output).toContain("does not meet global threshold (100%)");
  });

  test("counts a file no test imports as 0%", () => {
    // Given - a covered module beside an untested one
    const root = makeRepo({
      "src/add.test.ts": ADD_TEST,
      "src/add.ts": ADD,
      "src/untested.ts": UNTESTED,
      "vitest.config.ts": ONE_PROJECT,
    });

    // When - Vitest runs
    const { code, measured, output } = runVitest({ root });

    // Then - the untested file is in the report, and fails it
    expect(code, output).toBe(1);
    expect(measured).toEqual(["src/add.ts", "src/untested.ts"]);
    expect(output).toMatch(/untested\.ts +\| +0 \|/u);
  });

  test("fails to start when a glob matches nothing", () => {
    // Given - a config that measures a folder the repo doesn't have
    const root = makeRepo({
      "src/add.test.ts": ADD_TEST,
      "src/add.ts": ADD,
      "vitest.config.ts": toConfig(
        'sources: ["lib/**/*.ts"], tests: ["src/**/*.test.ts"]'
      ),
    });

    // When - Vitest runs
    const { code, output } = runVitest({ root });

    // Then - it names the glob
    expect(code, output).toBe(1);

    expect(output).toContain(
      '`sources` has "lib/**/*.ts", which matches no file to measure'
    );
  });

  test("covers every project of a workspace", () => {
    // Given - two packages, one with an untested file
    const root = makeRepo({
      "packages/a/src/add.test.ts": ADD_TEST,
      "packages/a/src/add.ts": ADD,
      "packages/b/src/add.test.ts": ADD_TEST,
      "packages/b/src/add.ts": ADD,
      "packages/b/src/untested.ts": UNTESTED,
      "vitest.config.ts": TWO_PROJECTS,
    });

    // When - Vitest runs
    const { code, measured, output } = runVitest({ root });

    // Then - one report holds both, and fails
    expect(code, output).toBe(1);

    expect(measured).toEqual([
      "packages/a/src/add.ts",
      "packages/b/src/add.ts",
      "packages/b/src/untested.ts",
    ]);
  });

  test("fails a run of one project, which measures nothing", () => {
    // Given - two covered packages
    const root = makeRepo({
      "packages/a/src/add.test.ts": ADD_TEST,
      "packages/a/src/add.ts": ADD,
      "packages/b/src/add.test.ts": ADD_TEST,
      "packages/b/src/add.ts": ADD,
      "vitest.config.ts": TWO_PROJECTS,
    });

    // When - Vitest runs all of them, then only one
    const whole = runVitest({ root });
    const one = runVitest({ args: ["--project", "b"], root });

    // Then - only the whole run passes
    expect(whole.code, whole.output).toBe(0);
    expect(one.code, one.output).toBe(1);
    expect(one.output).toContain(MEASURED_NOTHING);
  });
});
