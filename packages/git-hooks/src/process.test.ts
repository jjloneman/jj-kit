import { describe, expect, test } from "vitest";

import { describeError } from "./errors.ts";
import { chunkPaths, runCommand, splitNul, zipLines } from "./process.ts";

describe("chunkPaths", () => {
  test.each([
    { description: "no paths", expected: [], maxBytes: 10, paths: [] },
    {
      description: "paths that fit in one run",
      expected: [["a", "b"]],
      maxBytes: 10,
      paths: ["a", "b"],
    },
    {
      description: "paths that need two runs",
      expected: [["aaaa", "bbbb"], ["cccc"]],
      maxBytes: 10,
      paths: ["aaaa", "bbbb", "cccc"],
    },
    {
      description: "a path longer than a run",
      expected: [["a"], ["bbbbbbbbbbbb"], ["c"]],
      maxBytes: 10,
      paths: ["a", "bbbbbbbbbbbb", "c"],
    },
    {
      description: "multibyte paths, counted in bytes",
      expected: [["éé"], ["éé"]],
      maxBytes: 6,
      paths: ["éé", "éé"],
    },
  ])("splits $description", ({ expected, maxBytes, paths }) => {
    // Given - paths and a run size

    // When - they're split
    const chunks = chunkPaths({ maxBytes, paths });

    // Then - each run fits
    expect(chunks).toEqual(expected);
  });

  test("defaults to runs of 256 KiB", () => {
    // Given - paths of 1 KiB each, newline included
    const paths = Array.from({ length: 300 }, () => "a".repeat(1023));

    // When - they're split with the default size
    const chunks = chunkPaths({ paths });

    // Then - the first run holds 256 of them
    expect(chunks.map((chunk) => chunk.length)).toEqual([256, 44]);
  });
});

describe("runCommand", () => {
  test("captures stdout and the exit code", () => {
    // Given - a command that prints its stdin and exits 3

    // When - it runs
    const { status, stdout } = runCommand({
      args: ["-c", "cat; exit 3"],
      command: "sh",
      cwd: "/",
      env: process.env,
      input: "hi",
    });

    // Then - both come back
    expect({ status, stdout: stdout.toString() }).toEqual({
      status: 3,
      stdout: "hi",
    });
  });

  test.each([
    {
      description: "in full when it's piped",
      expected: "oops",
      stderr: "pipe",
    },
    { description: "empty when it's ignored", expected: "", stderr: "ignore" },
  ] as const)("returns stderr $description", (row) => {
    // Given - a command that writes to stderr

    // When - it runs
    const { stderr } = runCommand({
      args: ["-c", "printf oops >&2"],
      command: "sh",
      cwd: "/",
      env: process.env,
      stderr: row.stderr,
    });

    // Then - it comes back when piped, and is empty otherwise
    expect(stderr.toString()).toBe(row.expected);
  });

  test("throws when the command can't start", () => {
    // Given - a command that doesn't exist

    // When - it runs

    // Then - it throws, naming the command
    expect(() =>
      runCommand({
        args: [],
        command: "jj-kit-no-such-command",
        cwd: "/",
        env: process.env,
      })
    ).toThrow(
      "couldn't run jj-kit-no-such-command: spawnSync jj-kit-no-such-command ENOENT"
    );
  });

  test("throws when a signal stops the command", () => {
    // Given - a command that kills itself

    // When - it runs

    // Then - it throws, naming the signal
    expect(() =>
      runCommand({
        args: ["-c", "kill -9 $$"],
        command: "sh",
        cwd: "/",
        env: process.env,
      })
    ).toThrow("sh was stopped by SIGKILL");
  });
});

describe("splitNul", () => {
  test.each([
    { description: "no output", expected: [], output: "" },
    { description: "two fields", expected: ["a b", "c"], output: "a b\0c\0" },
  ])("splits $description", ({ expected, output }) => {
    // Given - git's `-z` output

    // When - it's split
    const fields = splitNul(Buffer.from(output));

    // Then - each field comes back
    expect(fields).toEqual(expected);
  });
});

describe("describeError", () => {
  test.each([
    { description: "an Error", error: new Error("boom"), expected: "boom" },
    { description: "a string", error: "boom", expected: "boom" },
  ])("describes $description", ({ error, expected }) => {
    // Given - a caught value

    // When - it's described

    // Then - its message comes back
    expect(describeError(error)).toBe(expected);
  });
});

describe("zipLines", () => {
  test.each([
    {
      description: "one line per key",
      expected: [
        ["a", "1"],
        ["b", "2"],
      ],
      output: "1\n2\n",
    },
    {
      description: "fewer lines than keys",
      expected: [
        ["a", "1"],
        ["b", ""],
      ],
      output: "1\n",
    },
  ])("pairs $description", ({ expected, output }) => {
    // Given - two keys and a command's output

    // When - they're paired
    const pairs = zipLines({ keys: ["a", "b"], output: Buffer.from(output) });

    // Then - each key gets its line, or an empty string
    expect(pairs).toEqual(expected);
  });
});
