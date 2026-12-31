import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, onTestFinished, test, vi } from "vitest";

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
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each([
    {
      description: "a file already removed for an input",
      expected: { isDevice: false, isFile: true, links: 0 },
      input: "hi",
    },
    {
      description: "a file already removed for an empty input",
      expected: { isDevice: false, isFile: true, links: 0 },
      input: "",
    },
    {
      description: "`/dev/null` for no input",
      expected: { isDevice: true, isFile: false, links: 1 },
      input: undefined,
    },
  ])("gives the command $description", ({ expected, input }) => {
    // Given - a command that describes its stdin
    const script = `
      const stdin = require("node:fs").fstatSync(0);

      console.log(JSON.stringify({
        isDevice: stdin.isCharacterDevice(),
        isFile: stdin.isFile(),
        links: stdin.nlink,
      }));
    `;

    // When - it runs
    const { stdout } = runCommand({
      args: ["-e", script],
      command: process.execPath,
      cwd: "/",
      env: process.env,
      ...(input === undefined ? {} : { input }),
    });

    // Then - its stdin isn't a pipe, whose end it could wait for
    expect(JSON.parse(stdout.toString())).toEqual(expected);
  });

  test.each([
    { description: "no bytes", input: Buffer.alloc(0) },
    { description: "a few bytes", input: Buffer.from("a\0b\xff", "latin1") },
    { description: "3 MiB", input: Buffer.alloc(3 * 1024 * 1024, "a\r\n") },
  ])("hashes $description in git as a pipe would", ({ input }) => {
    // Given - the hash git's own format gives those bytes
    const expected = createHash("sha1")
      .update(`blob ${String(input.length)}\0`)
      .update(input)
      .digest("hex");

    // When - git hashes them from its stdin, in a repo with no settings
    const { stdout } = runCommand({
      args: ["hash-object", "--stdin", "--no-filters"],
      command: "git",
      cwd: "/",
      env: process.env,
      input,
    });

    // Then - it read each one
    expect(stdout.toString().trim()).toBe(expected);
  });

  test("uses a pipe when the temp folder can't be written", () => {
    // Given - a temp folder that doesn't exist
    vi.stubEnv("TMPDIR", "/jj-kit-no-such-folder");

    // When - a command that prints its stdin runs
    const { stdout } = runCommand({
      args: [],
      command: "cat",
      cwd: "/",
      env: process.env,
      input: "hi",
    });

    // Then - it still gets the input
    expect(stdout.toString()).toBe("hi");
  });

  test("leaves no temp folder when the command can't start", () => {
    // Given - a temp folder of the test's own
    const temp = mkdtempSync(path.join(tmpdir(), "jj-kit-process-"));

    vi.stubEnv("TMPDIR", temp);

    // Cleanup - the test's own folder, even when it fails
    onTestFinished(() => {
      rmSync(temp, { recursive: true });
    });

    // When/Then - a command that doesn't exist throws, with nothing left
    expect(() =>
      runCommand({
        args: [],
        command: "jj-kit-no-such-command",
        cwd: "/",
        env: process.env,
        input: "hi",
      })
    ).toThrow("couldn't run jj-kit-no-such-command");

    expect(readdirSync(temp)).toEqual([]);
  });

  test("closes the input's file once the command ends", () => {
    // Given - the files this process has open
    const before = readdirSync("/dev/fd").length;

    // When - a command with an input runs
    runCommand({
      args: [],
      command: "cat",
      cwd: "/",
      env: process.env,
      input: "hi",
    });

    // Then - it has no more open than before
    expect(readdirSync("/dev/fd")).toHaveLength(before);
  });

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
