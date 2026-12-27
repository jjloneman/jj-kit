import { text } from "node:stream/consumers";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { runCommitMsg } from "./run-commit-msg.ts";
import { runPreCommit } from "./run-pre-commit.ts";
import { runPrePush } from "./run-pre-push.ts";

vi.mock(import("./run-commit-msg.ts"), () => ({
  runCommitMsg: vi.fn(() => 5),
}));

vi.mock(import("./run-pre-commit.ts"), () => ({
  runPreCommit: vi.fn(() => 3),
}));

vi.mock(import("./run-pre-push.ts"), () => ({
  runPrePush: vi.fn(() => Promise.resolve(4)),
}));

vi.mock(import("node:stream/consumers"), async (importOriginal) => ({
  ...(await importOriginal()),
  text: vi.fn(),
}));

/** The arguments the bins read, saved to restore after each test. */
const SAVED_ARGV: string[] = process.argv;

beforeEach(() => {
  vi.resetModules();
  process.argv = ["node", "bin", "--flag"];
  vi.mocked(text).mockResolvedValue("refs from git\n");
});

afterEach(() => {
  process.argv = SAVED_ARGV;
  process.exitCode = undefined;
  vi.clearAllMocks();
});

describe("jj-kit-commit-msg", () => {
  test("runs the hook with the command's arguments and exits with its code", async () => {
    // Given - a mocked runCommitMsg that returns 5

    // When - the bin loads
    await import("./commit-msg.ts");

    // Then - it passed the arguments on and set the exit code
    expect({
      call: vi.mocked(runCommitMsg).mock.calls[0]?.[0],
      exitCode: process.exitCode,
    }).toEqual({
      call: { argv: ["--flag"], cwd: process.cwd(), env: process.env },
      exitCode: 5,
    });
  });
});

describe("jj-kit-pre-commit", () => {
  test("runs the hook with the command's arguments and exits with its code", async () => {
    // Given - a mocked runPreCommit that returns 3

    // When - the bin loads
    await import("./pre-commit.ts");

    // Then - it passed the arguments on and set the exit code
    expect({
      call: vi.mocked(runPreCommit).mock.calls[0]?.[0],
      exitCode: process.exitCode,
    }).toEqual({
      call: { argv: ["--flag"], cwd: process.cwd(), env: process.env },
      exitCode: 3,
    });
  });
});

describe("jj-kit-pre-push", () => {
  test("runs the hook, reading the refs from stdin, and exits with its code", async () => {
    // Given - a mocked runPrePush that returns 4

    // When - the bin loads
    await import("./pre-push.ts");

    // Then - it passed the arguments on, its readRefs reads stdin, and it
    // set the exit code
    const call = vi.mocked(runPrePush).mock.calls[0]?.[0];

    expect({
      argv: call?.argv,
      exitCode: process.exitCode,
      refs: await call?.readRefs(),
    }).toEqual({ argv: ["--flag"], exitCode: 4, refs: "refs from git\n" });
  });
});
