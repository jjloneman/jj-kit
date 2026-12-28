import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { type RunOptions, runReadmeBadges } from "./run.ts";

vi.mock(import("./run.ts"), () => ({
  runReadmeBadges: vi.fn((options: RunOptions) => {
    options.stdout("out");
    options.stderr("err");

    return 1;
  }),
}));

/** The arguments the bin reads, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

describe("jj-kit-readme-badges", () => {
  beforeEach(() => {
    vi.resetModules();
    process.argv = ["node", "bin", "--check"];
  });

  afterEach(() => {
    process.argv = SAVED_ARGV;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  test("runs the command with its arguments, prints its output and exits with its code", async () => {
    // Given - a mocked runner that prints and returns 1, and captured output
    const stdout = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);

    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    // When - the bin loads
    await import("./bin.ts");

    // Then - it passed the arguments on, printed through, and set the code
    expect({
      argv: vi.mocked(runReadmeBadges).mock.calls[0]?.[0].argv,
      exitCode: process.exitCode,
      stderr: stderr.mock.calls[0]?.[0],
      stdout: stdout.mock.calls[0]?.[0],
    }).toEqual({
      argv: ["--check"],
      exitCode: 1,
      stderr: "err",
      stdout: "out",
    });
  });
});
