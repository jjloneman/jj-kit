import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { runDoctor, type RunOptions } from "./run.ts";

vi.mock(import("./run.ts"), () => ({
  runDoctor: vi.fn((options: RunOptions) => {
    options.stdout("out");
    options.stderr("err");

    return 1;
  }),
}));

/** The arguments the bin reads, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

describe("jj-kit-doctor", () => {
  beforeEach(() => {
    vi.resetModules();
    process.argv = ["node", "bin", "--json"];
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
      argv: vi.mocked(runDoctor).mock.calls[0]?.[0].argv,
      exitCode: process.exitCode,
      stderr: stderr.mock.calls[0]?.[0],
      stdout: stdout.mock.calls[0]?.[0],
    }).toEqual({
      argv: ["--json"],
      exitCode: 1,
      stderr: "err",
      stdout: "out",
    });
  });

  test("exits 2 on a crash, never the 1 a failed check exits with", async () => {
    // Given - a runner that throws, and captured output
    vi.mocked(runDoctor).mockImplementationOnce(() => {
      throw new TypeError("a bug");
    });

    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    // When - the bin loads
    await import("./bin.ts");

    // Then - it printed the error and set the code
    expect({
      exitCode: process.exitCode,
      stderr: stderr.mock.calls[0]?.[0],
    }).toEqual({
      exitCode: 2,
      stderr: expect.stringContaining("TypeError: a bug") as string,
    });
  });
});
