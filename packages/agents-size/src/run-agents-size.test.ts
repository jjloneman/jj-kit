import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { DEFAULT_BUDGET_BYTES, runAgentsSize } from "./run-agents-size.ts";

/** What one run returned and wrote. */
type Run = {
  /** The exit code. */
  code: number;

  /** Each line written to stderr. */
  stderr: string[];

  /** Each line written to stdout. */
  stdout: string[];
};

/** The usage line the command prints after a bad argument. */
const USAGE_LINE =
  "usage: jj-kit-agents-size [--budget <bytes>]" +
  " [--nested [--combined-budget <bytes>]] [<file>]";

let folder: string;

/**
 * Runs the command in the scratch folder.
 *
 * @returns its exit code and output.
 */
function run({
  argv = [],
  env = {},
}: {
  /** The command's arguments. */
  argv?: string[];

  /** The command's environment. */
  env?: NodeJS.ProcessEnv;
} = {}): Run {
  const stderr: string[] = [];
  const stdout: string[] = [];

  const code = runAgentsSize({
    argv,
    cwd: folder,
    env,
    stderr: (line) => stderr.push(line),
    stdout: (line) => stdout.push(line),
  });

  return { code, stderr, stdout };
}

/** Writes a file of a given size into the scratch folder. */
function writeBytes({
  name,
  size,
}: {
  /** Its path, relative to the scratch folder. */
  name: string;

  /** Its size in bytes. */
  size: number;
}): void {
  writeFileSync(path.join(folder, name), "a".repeat(size));
}

describe("runAgentsSize", () => {
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "agents-size-"));
  });

  afterEach(() => {
    rmSync(folder, { force: true, recursive: true });
  });

  test("passes AGENTS.md under the default budget", () => {
    // Given - an AGENTS.md one byte under 24 KiB
    writeBytes({ name: "AGENTS.md", size: DEFAULT_BUDGET_BYTES - 1 });

    // When - it runs with no arguments
    const result = run();

    // Then - it passes and says how much room is left
    expect(result).toStrictEqual({
      code: 0,
      stderr: [],
      stdout: ["AGENTS.md is 24575 bytes, 1 under its budget."],
    });
  });

  test.each([
    { description: "at the budget", size: DEFAULT_BUDGET_BYTES },
    { description: "over the budget", size: DEFAULT_BUDGET_BYTES + 10 },
  ])("fails AGENTS.md $description", ({ size }) => {
    // Given - an AGENTS.md at or over 24 KiB
    writeBytes({ name: "AGENTS.md", size });

    // When - it runs with no arguments
    const result = run();

    // Then - it fails on stderr, naming the size and the budget
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        `jj-kit-agents-size: AGENTS.md is ${size} bytes, at or over its` +
          " 24576-byte budget: keep each rule to one line, and move" +
          " procedures and reasoning to other docs.",
      ],
      stdout: [],
    });
  });

  test("counts bytes, not characters", () => {
    // Given - a file of three four-byte emoji, twelve bytes
    writeFileSync(path.join(folder, "AGENTS.md"), "🤖🤖🤖");

    // When - it runs with a twelve-byte budget
    const result = run({ argv: ["--budget", "12"] });

    // Then - it fails, since the file is twelve bytes
    expect(result.code).toBe(1);
  });

  test.each([
    { argv: ["--budget", "100"], description: "a space", size: 99 },
    { argv: ["--budget=100"], description: "an equals sign", size: 99 },
  ])("takes --budget with $description", ({ argv, size }) => {
    // Given - a file one byte under a budget of 100
    writeBytes({ name: "AGENTS.md", size });

    // When - it runs with that budget
    const result = run({ argv });

    // Then - it passes against the budget given
    expect(result.stdout).toStrictEqual([
      "AGENTS.md is 99 bytes, 1 under its budget.",
    ]);
  });

  test("checks the file given, naming it as given", () => {
    // Given - a nested file with a space in its path, over a small budget
    mkdirSync(path.join(folder, "my docs"));
    writeBytes({ name: "my docs/AGENTS.md", size: 20 });

    // When - it runs on that path
    const result = run({ argv: ["--budget", "10", "my docs/AGENTS.md"] });

    // Then - it fails, naming the path as it was given
    expect(result.stderr).toStrictEqual([
      "jj-kit-agents-size: my docs/AGENTS.md is 20 bytes, at or over its" +
        " 10-byte budget: keep each rule to one line, and move procedures" +
        " and reasoning to other docs.",
    ]);
  });

  test("takes an absolute path", () => {
    // Given - a file named by its absolute path, not a relative one
    const file = path.join(folder, "CLAUDE.md");

    writeBytes({ name: "CLAUDE.md", size: 5 });

    // When - it runs on its absolute path
    const result = run({ argv: [file] });

    // Then - it passes, naming that path
    expect(result.stdout).toStrictEqual([
      `${file} is 5 bytes, 24571 under its budget.`,
    ]);
  });

  test.each([
    {
      argv: [],
      description: "a missing default file",
      message: "AGENTS.md doesn't exist.",
    },
    {
      argv: ["missing.md"],
      description: "a missing file given",
      message: "missing.md doesn't exist.",
    },
    {
      argv: ["."],
      description: "a folder",
      message: ". isn't a file.",
    },
  ])("fails $description", ({ argv, message }) => {
    // Given - no AGENTS.md in the scratch folder

    // When - it runs
    const result = run({ argv });

    // Then - it fails closed, naming the path
    expect(result).toStrictEqual({
      code: 1,
      stderr: [`jj-kit-agents-size: ${message}`],
      stdout: [],
    });
  });

  test.skipIf(process.getuid?.() === 0)("fails a file it can't read", () => {
    // Given - an AGENTS.md no one may read
    writeBytes({ name: "AGENTS.md", size: 5 });
    chmodSync(path.join(folder, "AGENTS.md"), 0o000);

    // When - it runs
    const result = run();

    // Then - it fails closed with the system's reason
    expect(result.code).toBe(1);

    expect(result.stderr).toStrictEqual([
      expect.stringMatching(
        /^jj-kit-agents-size: AGENTS\.md can't be read: EACCES/u
      ),
    ]);
  });

  test("annotates a failure under GitHub Actions, escaping it", () => {
    // Given - a file over its budget whose path holds every escaped character
    const name = "a%b:c,d.md";

    writeBytes({ name, size: 20 });

    // When - it runs under GitHub Actions
    const result = run({
      argv: ["--budget", "10", name],
      env: { GITHUB_ACTIONS: "true" },
    });

    // Then - it writes one escaped error annotation to stdout
    expect(result).toStrictEqual({
      code: 1,
      stderr: [],
      stdout: [
        "::error file=a%25b%3Ac%2Cd.md::a%25b:c,d.md is 20 bytes, at or over" +
          " its 10-byte budget: keep each rule to one line, and move" +
          " procedures and reasoning to other docs.",
      ],
    });
  });

  test("escapes a line break in an annotated path", () => {
    // When - it runs under GitHub Actions on a missing path with CR and LF
    const result = run({
      argv: ["a\r\nb.md"],
      env: { GITHUB_ACTIONS: "true" },
    });

    // Then - the annotation stays on one line
    expect(result.stdout).toStrictEqual([
      "::error file=a%0D%0Ab.md::a%0D%0Ab.md doesn't exist.",
    ]);
  });

  test("passes under GitHub Actions on stdout, unannotated", () => {
    // Given - a small AGENTS.md
    writeBytes({ name: "AGENTS.md", size: 1 });

    // When - it runs under GitHub Actions
    const result = run({ env: { GITHUB_ACTIONS: "true" } });

    // Then - it prints the plain summary
    expect(result.stdout).toStrictEqual([
      "AGENTS.md is 1 bytes, 24575 under its budget.",
    ]);
  });

  test.each([
    {
      argv: ["--budget", "0"],
      description: "a zero budget",
      message: '--budget takes a positive whole number of bytes, not "0"',
    },
    {
      argv: ["--budget", "-5"],
      description: "a negative budget",
      message: "Option '--budget' argument is ambiguous.",
    },
    {
      argv: ["--budget=-5"],
      description: "a negative budget after an equals sign",
      message: '--budget takes a positive whole number of bytes, not "-5"',
    },
    {
      argv: ["--budget", "1.5"],
      description: "a fractional budget",
      message: '--budget takes a positive whole number of bytes, not "1.5"',
    },
    {
      argv: ["--budget", "1e3"],
      description: "an exponent",
      message: '--budget takes a positive whole number of bytes, not "1e3"',
    },
    {
      argv: ["--budget="],
      description: "an empty budget",
      message: '--budget takes a positive whole number of bytes, not ""',
    },
    {
      argv: ["--budget", "99999999999999999999"],
      description: "a budget past the safe integers",
      message:
        "--budget takes a positive whole number of bytes," +
        ' not "99999999999999999999"',
    },
    {
      argv: ["a.md", "b.md"],
      description: "two files",
      message: "takes one file, not 2",
    },
    {
      argv: [""],
      description: "an empty path",
      message: "the file's path is empty",
    },
    {
      argv: ["--budget"],
      description: "a budget with no value",
      message: "Option '--budget <value>' argument missing",
    },
    {
      argv: ["--budget", "010"],
      description: "a budget with a leading zero",
      message: '--budget takes a positive whole number of bytes, not "010"',
    },
    {
      argv: ["--budget", "+5"],
      description: "a budget with a sign",
      message: '--budget takes a positive whole number of bytes, not "+5"',
    },
    {
      argv: ["--budget", "0x10"],
      description: "a hexadecimal budget",
      message: '--budget takes a positive whole number of bytes, not "0x10"',
    },
    {
      argv: ["--budget", " 5"],
      description: "a budget with a space",
      message: '--budget takes a positive whole number of bytes, not " 5"',
    },
    {
      argv: ["--combined-budget", "100"],
      description: "a combined budget without --nested",
      message: "--combined-budget needs --nested",
    },
    {
      argv: ["--nested", "CLAUDE.md"],
      description: "--nested on a file not named AGENTS.md",
      message:
        '--nested measures AGENTS.md files, so the file can\'t be "CLAUDE.md"',
    },
    {
      argv: ["--nested", "--combined-budget", "0"],
      description: "a zero combined budget",
      message:
        '--combined-budget takes a positive whole number of bytes, not "0"',
    },
  ])("refuses $description", ({ argv, message }) => {
    // When - it runs with bad arguments
    const result = run({ argv });

    // Then - it exits 2 with the reason and the usage line
    expect(result).toStrictEqual({
      code: 2,
      stderr: [
        expect.stringContaining(`jj-kit-agents-size: ${message}`),
        USAGE_LINE,
      ],
      stdout: [],
    });
  });

  test("refuses an unknown option", () => {
    // When - it runs with an option it doesn't take
    const result = run({ argv: ["--max", "5"] });

    // Then - it exits 2, naming the option
    expect(result.code).toBe(2);

    expect(result.stderr[0]).toMatch(
      /^jj-kit-agents-size: Unknown option '--max'/u
    );
  });

  test("takes a path that starts with a hyphen after --", () => {
    // Given - a file whose name starts with a hyphen
    writeBytes({ name: "-AGENTS.md", size: 3 });

    // When - it runs on it after --
    const result = run({ argv: ["--", "-AGENTS.md"] });

    // Then - it passes, naming it
    expect(result.stdout).toStrictEqual([
      "-AGENTS.md is 3 bytes, 24573 under its budget.",
    ]);
  });
});
