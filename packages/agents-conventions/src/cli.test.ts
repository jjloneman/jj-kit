import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  runAgentsConventions,
  type RunOptions,
} from "./run-agents-conventions.ts";

vi.mock(import("./run-agents-conventions.ts"), () => ({
  runAgentsConventions: vi.fn(() => 1),
}));

/** The arguments the bin reads, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

describe("cli", () => {
  beforeEach(() => {
    vi.resetModules();
    process.argv = ["node", "jj-kit-agents-conventions", "--check"];
  });

  afterEach(() => {
    process.argv = SAVED_ARGV;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  test("runs the check with the process's arguments and exits with its code", async () => {
    // Given - stdout and stderr that record what they're given
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

    // When - the bin loads
    await import("./cli.ts");

    // Then - it passes the arguments after its name, and keeps the exit code
    const options: RunOptions | undefined =
      vi.mocked(runAgentsConventions).mock.calls[0]?.[0];

    expect(options).toMatchObject({
      argv: ["--check"],
      cwd: process.cwd(),
    });

    expect(process.exitCode).toBe(1);

    // Then - each line it writes ends in a newline
    options?.stdout("out");
    options?.stderr("err");

    expect(stdout).toHaveBeenCalledWith("out\n");
    expect(stderr).toHaveBeenCalledWith("err\n");
  });
});
