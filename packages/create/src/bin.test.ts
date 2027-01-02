import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { type CreateOptions, runCreate } from "./run-create.ts";

vi.mock(import("@jjloneman/jj-kit-doctor"), async (importOriginal) => ({
  ...(await importOriginal()),
  fetchTags: vi.fn(() => ({ error: "offline" })),
}));

vi.mock(import("./run-create.ts"), () => ({
  runCreate: vi.fn(({ stderr, stdout }: CreateOptions) => {
    stdout("out");
    stderr("err");

    return Promise.resolve(1);
  }),
}));

/** The arguments the bin reads, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

describe("create-jj-kit", () => {
  beforeEach(() => {
    process.argv = ["node", "bin", "demo"];
  });

  afterEach(() => {
    process.argv = SAVED_ARGV;
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  test("runs the command with its arguments, prints its output and exits with its code", async () => {
    // Given - captured output
    const stdout = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);

    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    // When - the bin loads
    await import("./bin.ts");

    // Then - it passed everything on
    const [options] = vi.mocked(runCreate).mock.calls[0] ?? [];

    expect({
      argv: options?.argv,
      exitCode: process.exitCode,
      stderr: stderr.mock.calls[0]?.[0],
      stdout: stdout.mock.calls[0]?.[0],
      tags: options?.readTags(),
      year: options?.year,
    }).toEqual({
      argv: ["demo"],
      exitCode: 1,
      stderr: "err",
      stdout: "out",
      tags: { error: "offline" },
      year: new Date().getFullYear(),
    });
  });
});
