import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { type AgentsSizeOptions, runAgentsSize } from "./run-agents-size.ts";

vi.mock(import("./run-agents-size.ts"), () => ({
  runAgentsSize: vi.fn(() => 1),
}));

/** The arguments the bin reads, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

describe("cli", () => {
  beforeEach(() => {
    vi.resetModules();
    process.argv = ["node", "jj-kit-agents-size", "--budget", "10"];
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
    const options: AgentsSizeOptions | undefined =
      vi.mocked(runAgentsSize).mock.calls[0]?.[0];

    expect(options).toMatchObject({
      argv: ["--budget", "10"],
      cwd: process.cwd(),
      env: process.env,
    });

    expect(process.exitCode).toBe(1);

    // Then - each line it writes ends in a newline
    options?.stdout("out");
    options?.stderr("err");

    expect(stdout).toHaveBeenCalledWith("out\n");
    expect(stderr).toHaveBeenCalledWith("err\n");
  });
});
