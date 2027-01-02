import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import type { Report } from "./inspect.ts";

import { removeRepos, reportOn } from "../test/fixture.ts";
import { type GateReport, GATES } from "./gates.ts";
import { IGNORE_RULES } from "./ignore-rules.ts";
import { PIECES } from "./pieces.ts";

/** jj-kit's root, which holds every package. */
const ROOT = path.join(import.meta.dirname, "../../..");

/** The kit's commands that `check` has no need to run, each with why. */
const NOT_GATES: Record<string, string> = {
  "create-jj-kit": "it starts a new repo, before there's a check",
  "jj-kit-commit-msg": "git runs it on each commit's message",
  "jj-kit-doctor": "it's what looks for the gates",
  "jj-kit-pre-commit": "git runs it on each commit",
  "jj-kit-pre-push": "git runs it on each push",
};

/** Scripts whose `check` runs every gate, each through a script of its own. */
const FULL_SCRIPTS = {
  "agents:conventions": "jj-kit-agents-conventions",
  "agents:size": "jj-kit-agents-size",
  badges: "jj-kit-readme-badges README.md",
  check:
    "pnpm lint:fix && pnpm format && pnpm badges && " +
    "pnpm agents:conventions && pnpm agents:size && " +
    "pnpm lint:zsh && pnpm typecheck && pnpm test:coverage",
  format: "prettier --write .",
  "format:check": "prettier --check .",
  lint: "eslint . --cache",
  "lint:fix": "eslint . --fix",
  "lint:zsh": "jj-kit-zsh-lint",
  test: "vitest run",
  "test:coverage": "vitest run --coverage",
  typecheck: "tsc && tsc -p src/client",
};

/**
 * Picks the failures that name a gate.
 *
 * @param report - The report.
 * @returns Their messages.
 */
function failuresOf({ failures }: Report): string[] {
  return failures.filter((failure) => failure.includes("check/"));
}

/**
 * Picks one gate out of a report.
 *
 * @returns The gate's report.
 */
function pickGate({
  name,
  report,
}: {
  /** The gate's name. */
  name: string;

  /** The report. */
  report: Report;
}): GateReport | undefined {
  return report.gates.find((gate) => gate.name === name);
}

/**
 * Reports on a repo that uses the piece of every gate, unless told which.
 *
 * @returns The report.
 */
function reportGatesOf({
  pieces = GATES.map(({ piece }) => piece),
  scripts,
  skip = {},
}: {
  /** The pieces it uses. */
  pieces?: string[];

  /** Its `scripts`, as written. */
  scripts?: unknown;

  /** Its skip list. */
  skip?: Record<string, unknown>;
}): Report {
  return reportOn({
    files: {
      "package.json": JSON.stringify({
        devDependencies: Object.fromEntries(
          pieces.map((piece) => [piece, "0.2.0"])
        ),
        "jj-kit": { skip },
        scripts,
      }),
    },
  });
}

describe("GATES", () => {
  test("names a real piece each, and shares no name with a piece or a rule", () => {
    // Given - every other name the skip list takes
    const pieces = PIECES.map(({ name }) => name);
    const others = [...pieces, ...IGNORE_RULES.map(({ name }) => name)];

    // When - the gates that break either are listed
    const wrong = GATES.filter(
      ({ name, piece }) => !pieces.includes(piece) || others.includes(name)
    );

    // Then - there are none
    expect(wrong).toEqual([]);
  });

  test("has a gate for every command the kit's packages ship, or a reason not to", () => {
    // Given - each package's commands
    const commands = globSync("packages/*/package.json", { cwd: ROOT }).flatMap(
      (file) => {
        const { bin = {} } = JSON.parse(
          readFileSync(path.join(ROOT, file), "utf8")
        ) as { bin?: Record<string, string> };

        return Object.keys(bin);
      }
    );

    // When - the ones no gate runs are listed
    const left = commands.filter(
      (command) => !GATES.some(({ isRunBy }) => isRunBy([command]))
    );

    // Then - each has its reason, and no reason is left over
    expect(left.toSorted()).toEqual(Object.keys(NOT_GATES).toSorted());
  });

  test("is the README's table, row for row", () => {
    // Given - the table's rows, as the code each cell holds
    const rows = readFileSync(
      path.join(ROOT, "packages/doctor/README.md"),
      "utf8"
    )
      .split("\n")
      .filter((line) => line.startsWith("| `check/"))
      .map((line) => {
        const [, name, piece, runs] = line
          .split("|")
          .map((cell) => cell.trim().replaceAll("`", ""));

        return { name, piece, runs };
      });

    // When/Then - they say what each gate does
    expect(rows).toEqual(
      GATES.map(({ name, piece, runs }) => ({ name, piece, runs }))
    );
  });
});

describe("the gates", () => {
  afterEach(removeRepos);

  test("are in place when check runs each through its scripts", () => {
    // Given - a repo whose check calls one script for each
    const report = reportGatesOf({ scripts: FULL_SCRIPTS });

    // When - the gates' states are listed
    const states = new Set(report.gates.map(({ state }) => state));

    // Then - all are in place and nothing fails
    expect(states).toEqual(new Set(["in-place"]));
    expect(failuresOf(report)).toEqual([]);
  });

  test("don't apply where the repo doesn't use the piece", () => {
    // Given - a repo that uses none of them
    const report = reportGatesOf({ pieces: [] });

    // When - the lint gate is picked out
    const gate = pickGate({ name: "check/lint", report });

    // Then - it says why, and no gate fails
    expect(gate).toEqual({
      name: "check/lint",
      next: [],
      reason: "the repo doesn't use @jjloneman/jj-kit-eslint-config",
      state: "not-applicable",
    });

    expect(failuresOf(report)).toEqual([]);
  });

  test("still apply where the piece is outdated", () => {
    // Given - a repo with an old version, and a check that doesn't run it
    const report = reportOn({
      files: {
        "package.json": JSON.stringify({
          devDependencies: { "@jjloneman/jj-kit-tsconfig": "0.1.0" },
          scripts: { check: "true" },
        }),
      },
    });

    // When/Then - the gate is one to fix
    expect(pickGate({ name: "check/typecheck", report })?.state).toBe("to-fix");
  });

  test.each(
    GATES.flatMap(({ name }) => [
      { description: `${name} through a script`, name, own: false },
      { description: `${name} by its own command`, name, own: true },
    ])
  )("fail with a step that fixes $description", ({ name, own }) => {
    // Given - a repo whose check runs nothing, with or without other scripts
    const scripts: Record<string, string> = {
      ...(own ? {} : FULL_SCRIPTS),
      check: "true",
    };

    const before = reportGatesOf({ scripts });
    const [step = ""] = pickGate({ name, report: before })?.next ?? [];

    // When - the command the step names is added to the end of check
    const added = /^add (?<added>&& .+) to package\.json's check script$/u.exec(
      step
    )?.groups?.added;

    const after = reportGatesOf({
      scripts: { ...scripts, check: `true ${String(added)}` },
    });

    // Then - the check failed for it before, by name, and passes it now
    expect(failuresOf(before)).toContainEqual(
      expect.stringMatching(`^${name}: .*${String(added)}`)
    );

    expect(pickGate({ name, report: after })?.state).toBe("in-place");
  });

  test("name the plainest script that runs the gate, and never one that runs check", () => {
    // Given - scripts that run each tool, some beside other commands
    const report = reportGatesOf({
      scripts: {
        "a b": "tsc",
        all: "pnpm check && tsc && eslint .",
        build: "tsc && vite build",
        check: "true",
        "dev:lint": "nodemon -w src && eslint .",
        "dev:types": "tsc --watch",
        fmt: "prettier -w .",
        types: "tsc",
        "z:types": "tsc",
      },
    });

    // When - three gates' steps are listed
    const steps = ["check/typecheck", "check/lint", "check/format"].map(
      (name) => pickGate({ name, report })?.next
    );

    // Then - none watches, and a script's name needs no quotes
    expect(steps).toEqual([
      ["add && pnpm run types to package.json's check script"],
      ["add && eslint . to package.json's check script"],
      ["add && pnpm run fmt to package.json's check script"],
    ]);
  });

  test.each([
    { description: "one run", isNamed: true, script: "vitest run --coverage" },
    {
      description: "--run after the flag",
      isNamed: true,
      script: "vitest --coverage --run",
    },
    {
      description: "neither run nor --run",
      isNamed: false,
      script: "vitest --coverage",
    },
    {
      description: "a watch",
      isNamed: false,
      script: "vitest watch --coverage",
    },
    {
      description: "vitest dev",
      isNamed: false,
      script: "vitest dev --coverage",
    },
    {
      description: "a run with --watch",
      isNamed: false,
      script: "vitest run --coverage --watch=true",
    },
    {
      description: "a run, then a watch",
      isNamed: false,
      script: "vitest run --coverage && pnpm --filter web dev --watch",
    },
  ])("name a script with $description: $isNamed", ({ isNamed, script }) => {
    // Given - a repo whose only coverage script may not end
    const report = reportGatesOf({ scripts: { check: "true", cover: script } });

    // When - the coverage gate's step is picked out
    const next = pickGate({ name: "check/coverage", report })?.next;

    // Then - it names the script only when it's sure to end
    expect(next).toEqual([
      `add && ${isNamed ? "pnpm run cover" : "vitest run --coverage"} to ` +
        "package.json's check script",
    ]);
  });

  test("offer no skip where there's no root package.json to hold one", () => {
    // Given - a workspace whose only package.json is a member's
    const report = reportOn({
      files: {
        "a/package.json": JSON.stringify({
          devDependencies: { "@jjloneman/jj-kit-tsconfig": "0.2.0" },
        }),
        "pnpm-workspace.yaml": "packages:\n  - a\n",
      },
    });

    // When/Then - the message says what to add, and stops there
    expect(failuresOf(report)).toEqual([
      "check/typecheck: there's no check script to run tsc; add a check " +
        "script to the root package.json, running tsc",
    ]);
  });

  test.each([
    { description: "no scripts", scripts: undefined },
    { description: "scripts that aren't an object", scripts: "check" },
    { description: "no check", scripts: { lint: "eslint ." } },
  ])("ask for a check script with $description", ({ scripts }) => {
    // Given - a repo with no check script to read
    const report = reportGatesOf({
      pieces: ["@jjloneman/jj-kit-eslint-config"],
      scripts,
    });

    // When - what fails is listed
    const failures = failuresOf(report);

    // Then - the message says what to add
    expect(failures).toEqual([
      "check/lint: there's no check script to run eslint; add a check script " +
        "to the root package.json, running " +
        (typeof scripts === "object" ? "pnpm run lint" : "eslint .") +
        ", or list check/lint in package.json's jj-kit.skip with a reason",
    ]);
  });

  test.each([
    {
      check: "pnpm lint; pnpm test",
      description: "check itself",
      expected:
        "the check script isn't seen to run eslint, and part of it can't be " +
        "followed: check; write package.json's check script as plain commands " +
        "joined by &&, with no cd or other shell command, pnpm run lint " +
        "among them",
    },
    {
      check: "pnpm all && pnpm all && pnpm -r lint",
      description: "a script check calls",
      expected:
        "the check script isn't seen to run eslint, and part of it can't be " +
        "followed: all, pnpm -r lint; add && pnpm run lint to package.json's " +
        "check script",
    },
  ])("say what can't be followed in $description", ({ check, expected }) => {
    // Given - a check that may run the linter where the doctor can't see
    const report = reportGatesOf({
      pieces: ["@jjloneman/jj-kit-eslint-config"],
      scripts: { all: "eslint . || true", check, lint: "eslint ." },
    });

    // When/Then - the message names each part once
    expect(failuresOf(report)).toEqual([
      `check/lint: ${expected}, or list check/lint in package.json's ` +
        "jj-kit.skip with a reason",
    ]);
  });

  test.each([
    {
      command: "vitest run",
      description: "no coverage flag",
      isInPlace: false,
    },
    {
      command: "vitest run --coverage",
      description: "the flag",
      isInPlace: true,
    },
    {
      command: "vitest --coverage.enabled --run",
      description: "--coverage.enabled",
      isInPlace: true,
    },
    {
      command: "vitest run --coverage=false",
      description: "--coverage=false",
      isInPlace: false,
    },
    {
      command: "vitest run --coverage --no-coverage",
      description: "--no-coverage last",
      isInPlace: false,
    },
    {
      command: "vitest run --coverage false",
      description: "--coverage false",
      isInPlace: false,
    },
    {
      command: "vitest run --coverage.enabled false",
      description: "--coverage.enabled false",
      isInPlace: false,
    },
    {
      command: "vitest run --coverage -- src",
      description: "the flag before --",
      isInPlace: true,
    },
    {
      command: "vitest run -- --coverage",
      description: "the flag after --",
      isInPlace: false,
    },
    {
      command: "echo vitest --coverage",
      description: "another program's argument",
      isInPlace: false,
    },
  ])("take $description as the coverage gate: $isInPlace", (row) => {
    // Given - a check that runs only the command
    const report = reportGatesOf({ scripts: { check: row.command } });

    // When/Then - the gate is in place only when coverage is on
    expect(pickGate({ name: "check/coverage", report })?.state).toBe(
      row.isInPlace ? "in-place" : "to-fix"
    );
  });

  test("pass once skipped with a reason, which the report shows", () => {
    // Given - a check that runs nothing, and one gate skipped
    const report = reportGatesOf({
      pieces: ["@jjloneman/jj-kit-eslint-config"],
      scripts: { check: "zsh scripts/lint.zsh" },
      skip: { "check/lint": "scripts/lint.zsh\nruns it" },
    });

    // When - it's picked out
    const gate = pickGate({ name: "check/lint", report });

    // Then - it's skipped with its reason on one line
    expect(gate).toEqual({
      name: "check/lint",
      next: [],
      reason: "scripts/lint.zsh runs it",
      state: "skipped",
    });

    expect(failuresOf(report)).toEqual([]);
  });

  test.each([
    {
      description: "with no reason",
      expected:
        "package.json's jj-kit.skip gives check/lint no reason; say why the " +
        "repo leaves it out",
      skip: { "check/lint": " " },
    },
    {
      check: "eslint .",
      description: "of a gate that's in place",
      expected:
        "package.json's jj-kit.skip lists check/lint, which the check script " +
        "already runs; remove the skip",
      skip: { "check/lint": "why" },
    },
    {
      check: "eslint .",
      description: "of a gate that doesn't apply",
      expected:
        "package.json's jj-kit.skip lists check/badges, which is already not " +
        "applicable (the repo doesn't use @jjloneman/jj-kit-readme-badges); " +
        "remove the skip",
      skip: { "check/badges": "why" },
    },
    {
      check: "eslint .",
      description: "under a gate's short name",
      expected:
        `package.json's jj-kit.skip lists "lint", which isn't a piece, ` +
        `ignore rule, gate or hook this version knows; did you mean ` +
        `"check/lint"?`,
      skip: { lint: "why" },
    },
  ])("fail a skip $description", ({ check = "true", expected, skip }) => {
    // Given - a repo with the skip
    const report = reportGatesOf({
      pieces: ["@jjloneman/jj-kit-eslint-config"],
      scripts: { check },
      skip,
    });

    // When/Then - only the skip fails
    expect(failuresOf(report)).toEqual([expected]);
  });
});
