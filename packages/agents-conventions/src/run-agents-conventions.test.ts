import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { runAgentsConventions } from "./run-agents-conventions.ts";

/** What one run returned and wrote. */
type Run = {
  /** The exit code. */
  code: number;

  /** What it wrote to stderr. */
  stderr: string;

  /** What it wrote to stdout. */
  stdout: string;
};

/** The usage line printed after a bad argument. */
const USAGE = "usage: jj-kit-agents-conventions [--check | --list] [<file>]";

/** A mode with no group or other access, unlike a new file's. */
const PRIVATE_MODE = 0o600;

/** A folder's mode with no write access. */
const READ_ONLY_FOLDER = 0o500;

/** A folder's mode with the owner's full access. */
const OWNER_FOLDER = 0o700;

let folder: string;

/**
 * Reads a file in the scratch folder.
 *
 * @param file - Its name.
 * @returns Its text.
 */
function read(file = "AGENTS.md"): string {
  return readFileSync(path.join(folder, file), "utf8");
}

/**
 * Runs the command in the scratch folder.
 *
 * @param argv - The command's arguments.
 * @returns Its exit code and output.
 */
function run(...argv: string[]): Run {
  const stderr: string[] = [];
  const stdout: string[] = [];

  const code = runAgentsConventions({
    argv,
    cwd: folder,
    stderr: (line) => stderr.push(line),
    stdout: (line) => stdout.push(line),
  });

  return { code, stderr: stderr.join("\n"), stdout: stdout.join("\n") };
}

/**
 * Writes the scratch folder's AGENTS.md.
 *
 * @param text - Its text.
 */
function write(text: string): void {
  writeFileSync(path.join(folder, "AGENTS.md"), text);
}

describe("runAgentsConventions", () => {
  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "agents-conventions-"));
  });

  afterEach(() => {
    chmodSync(folder, OWNER_FOLDER);
    rmSync(folder, { force: true, recursive: true });
  });

  test("writes the block once, then finds nothing to do", () => {
    // Given - a file with no block
    write("# Agents\n");

    // When - the command runs twice
    const first = run();
    const text = read();
    const second = run();

    // Then - only the first run changes the file
    expect(first).toEqual({
      code: 0,
      stderr: "",
      stdout: "jj-kit-agents-conventions: updated AGENTS.md",
    });

    expect(second).toEqual({
      code: 0,
      stderr: "",
      stdout: "jj-kit-agents-conventions: AGENTS.md is up to date",
    });

    expect(text).toContain("## Shared conventions");
    expect(read()).toBe(text);
  });

  test("passes the check on a current block, and lists what's off", () => {
    // Given - a written block, and a rule the repo switches off
    write("# Agents\n\n<!-- jj-kit-conventions:off testing:\n no tests -->\n");
    run();

    // When/Then - the check passes, and says why the rule is missing
    expect(run("--check")).toEqual({
      code: 0,
      stderr: "",
      stdout:
        "jj-kit-agents-conventions: AGENTS.md is up to date\n" +
        "  off: testing (no tests)",
    });
  });

  test("fails the check on a missing block, writing nothing", () => {
    // Given - a file with no block
    write("# Agents\n");

    // When - it's checked
    const result = run("--check");

    // Then - it says how to write it
    expect(result).toEqual({
      code: 1,
      stderr:
        "jj-kit-agents-conventions: AGENTS.md: has no shared conventions " +
        "block; run jj-kit-agents-conventions to write it",
      stdout: "",
    });

    expect(read()).toBe("# Agents\n");
  });

  test.each([
    {
      change: (text: string) => text.replace("**Comment only why**", "**Why**"),
      description: "an edited line",
      now: '"- **Why**, never what',
      wanted: '"- **Comment only why**, never what',
    },
    {
      change: (text: string) =>
        text.slice(0, text.indexOf("### Issues")) +
        text.slice(text.lastIndexOf("<!--")),
      description: "an old block that ends sooner",
      now: '""',
      wanted: '"### Issues and PRs"',
    },
    {
      change: (text: string) =>
        text.replace(/(?=<!-- \S+:end)/u, "- more\n\n\n"),
      description: "an old block that ends later",
      now: '"- more"',
      wanted: '""',
    },
    {
      change: (text: string) =>
        text.replace("## Shared conventions\n", "## Shared conventions\r\n"),
      description: "a line ending",
      now: String.raw`"## Shared conventions\r"`,
      wanted: '"## Shared conventions"',
    },
  ])("fails the check on $description", ({ change, now, wanted }) => {
    // Given - a current block, then changed
    write("# Agents\n");
    run();
    write(change(read()));

    // When - it's checked
    const { code, stderr } = run("--check");

    // Then - it shows the first line that differs
    expect(code).toBe(1);
    expect(stderr).toContain("the shared conventions block is out of date");
    expect(stderr).toContain(`now:       ${now}`);
    expect(stderr).toContain(`should be: ${wanted}`);
  });

  test("shows a block with nothing left in it as missing a line", () => {
    // Given - markers on neighboring lines
    write("<!-- jj-kit-conventions:start -->\n<!-- jj-kit-conventions:end -->");

    // When/Then - the first line it lacks is the heading
    expect(run("--check").stderr).toContain(
      'now:       (no line)\n  first difference, should be: "## Shared'
    );
  });

  test("keeps the file's mode, and writes through a symlink", () => {
    // Given - a link to a private file
    mkdirSync(path.join(folder, "docs"));
    writeFileSync(path.join(folder, "docs/real.md"), "# Agents\n");
    chmodSync(path.join(folder, "docs/real.md"), PRIVATE_MODE);
    symlinkSync("docs/real.md", path.join(folder, "AGENTS.md"));

    // When - the block is written
    run();

    // Then - the link stays, and the file behind it has the block and its mode
    expect(lstatSync(path.join(folder, "AGENTS.md")).isSymbolicLink()).toBe(
      true
    );

    expect(read("docs/real.md")).toContain("## Shared conventions");

    expect(statSync(path.join(folder, "docs/real.md")).mode & 0o777).toBe(
      PRIVATE_MODE
    );

    expect(readdirSync(path.join(folder, "docs"))).toEqual(["real.md"]);
  });

  test("takes another file's name", () => {
    // Given - a file elsewhere
    writeFileSync(path.join(folder, "RULES.md"), "# Rules\n");

    // When - it's named
    const { stdout } = run("RULES.md");

    // Then - it gets the block
    expect(stdout).toBe("jj-kit-agents-conventions: updated RULES.md");
    expect(read("RULES.md")).toContain("## Shared conventions");
  });

  test("lists every rule by the name an off comment uses", () => {
    // When - the names are asked for
    const { code, stdout } = run("--list");

    // Then - each section comes with its rules
    expect(code).toBe(0);

    expect(stdout).toContain(
      "comments (all of Comments)\n  comments/only-why: **Comment only why**"
    );
  });

  test.each([
    { argv: ["--fix"], description: "an unknown flag", problem: "--fix" },
    { argv: ["a", "b"], description: "two files", problem: "takes one file" },
    {
      argv: ["--list", "a"],
      description: "a list of a file",
      problem: "--list goes alone",
    },
    {
      argv: ["--list", "--check"],
      description: "a list and a check",
      problem: "--list goes alone",
    },
  ])("refuses $description", ({ argv, problem }) => {
    // When - it's run
    const { code, stderr } = run(...argv);

    // Then - the usage follows the reason
    expect(code).toBe(2);
    expect(stderr).toContain(problem);
    expect(stderr.endsWith(`\n${USAGE}`)).toBe(true);
  });

  test("says to create a file that doesn't exist", () => {
    // When/Then - the command never makes one
    expect(run()).toEqual({
      code: 2,
      stderr:
        "jj-kit-agents-conventions: AGENTS.md: doesn't exist; create it " +
        "first, with at least a title",
      stdout: "",
    });
  });

  test("names the file with a bad comment, and leaves it alone", () => {
    // Given - an off comment with no reason
    const text = "<!-- jj-kit-conventions:off testing -->\n";

    write(text);

    // When - the command runs
    const { code, stderr } = run();

    // Then - nothing is written
    expect(code).toBe(2);
    expect(stderr).toMatch(/: AGENTS\.md: has an off comment for testing/u);
    expect(read()).toBe(text);
  });

  test("refuses a file that isn't UTF-8, and leaves its bytes alone", () => {
    // Given - Latin-1's é, which isn't valid UTF-8
    const bytes = Buffer.from([0x23, 0x20, 0xe9, 0x0a]);

    writeFileSync(path.join(folder, "AGENTS.md"), bytes);

    // When - the command runs
    const { code } = run();

    // Then - nothing is written
    expect(code).toBe(2);
    expect(readFileSync(path.join(folder, "AGENTS.md"))).toEqual(bytes);
  });

  test("leaves no temporary file when it can't write", () => {
    // Given - a folder nothing can be added to
    write("# Agents\n");
    chmodSync(folder, READ_ONLY_FOLDER);

    // When - the command runs
    const { code, stderr } = run();

    // Then - the file is as it was
    expect(code).toBe(2);
    expect(stderr).toContain("AGENTS.md: ");
    expect(readdirSync(folder)).toEqual(["AGENTS.md"]);
    expect(read()).toBe("# Agents\n");
  });
});
