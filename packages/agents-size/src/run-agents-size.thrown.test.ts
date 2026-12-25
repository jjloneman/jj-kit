import { accessSync, statSync } from "node:fs";
import { parseArgs } from "node:util";
import { describe, expect, test, vi } from "vitest";

import { runAgentsSize } from "./run-agents-size.ts";

vi.mock(import("node:fs"), async (importOriginal) => ({
  ...(await importOriginal()),
  accessSync: vi.fn(),
  statSync: vi.fn(),
}));

vi.mock(import("node:util"), async (importOriginal) => ({
  ...(await importOriginal()),
  parseArgs: vi.fn(),
}));

/** What one run returned and wrote to stderr. */
type Run = {
  /** The exit code. */
  code: number;

  /** Each line written to stderr. */
  stderr: string[];
};

/**
 * Runs the command, collecting what it wrote to stderr.
 *
 * @returns its exit code and each line it wrote to stderr.
 */
function run(): Run {
  const stderr: string[] = [];

  const code = runAgentsSize({
    argv: [],
    cwd: "/repo",
    env: {},
    stderr: (line) => stderr.push(line),
    stdout: () => undefined,
  });

  return { code, stderr };
}

describe("runAgentsSize", () => {
  test("reports a thrown value that isn't an Error while parsing", () => {
    // Given - argument parsing that throws a string
    vi.mocked(parseArgs).mockImplementationOnce(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the case under test
      throw "parse broke";
    });

    // When - it runs
    const result = run();

    // Then - it exits 2 with the thrown value as the reason
    expect(result).toStrictEqual({
      code: 2,
      stderr: [
        "jj-kit-agents-size: parse broke",
        "usage: jj-kit-agents-size [--budget <bytes>]" +
          " [--nested [--combined-budget <bytes>]] [<file>]",
      ],
    });
  });

  test("reports a thrown value that isn't an Error while reading", () => {
    // Given - arguments that parse, and a stat that throws a string
    vi.mocked(parseArgs).mockReturnValueOnce({
      positionals: [],
      values: {},
    });

    vi.mocked(statSync).mockImplementationOnce(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the case under test
      throw "stat broke";
    });

    // When - it runs
    const result = run();

    // Then - it fails closed with the thrown value as the reason
    expect(result).toStrictEqual({
      code: 1,
      stderr: ["jj-kit-agents-size: AGENTS.md can't be read: stat broke."],
    });
  });

  test("fails closed when a regular file can't be read", () => {
    // Given - a regular file whose read is refused, as for one no one may read
    vi.mocked(parseArgs).mockReturnValueOnce({
      positionals: [],
      values: {},
    });

    vi.mocked(statSync).mockReturnValueOnce({
      isFile: () => true,
    } as unknown as ReturnType<typeof statSync>);

    vi.mocked(accessSync).mockImplementationOnce(() => {
      throw Object.assign(new Error("EACCES: permission denied"), {
        code: "EACCES",
      });
    });

    // When - it runs
    const result = run();

    // Then - it fails closed with the system's reason
    expect(result).toStrictEqual({
      code: 1,
      stderr: [
        "jj-kit-agents-size: AGENTS.md can't be read: EACCES: permission" +
          " denied.",
      ],
    });
  });
});
