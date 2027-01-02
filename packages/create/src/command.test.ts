import { describe, expect, test } from "vitest";

import { makeRunCommand, runOrThrow } from "./command.ts";
import { CreateError } from "./errors.ts";

/** Runs commands in the tests' own environment. */
const RUN = makeRunCommand(process.env);

/** The folder each command runs in. */
const CWD = import.meta.dirname;

/**
 * Describes a run of a short script by Node.
 *
 * @param script - The script.
 * @returns The command's options.
 */
function node(script: string): {
  /** Its arguments. */
  args: string[];

  /** Node itself. */
  command: string;

  /** The folder it runs in. */
  cwd: string;
} {
  return { args: ["-e", script], command: process.execPath, cwd: CWD };
}

describe("makeRunCommand", () => {
  test("gives what a command printed and its exit code", () => {
    // When - a command reads its input, prints to both and exits 3
    const result = RUN({
      ...node(
        "process.stdin.pipe(process.stdout);" +
          "console.error('no'); process.exitCode = 3"
      ),
      input: "yes",
    });

    // Then - all three come back
    expect(result).toEqual({ status: 3, stderr: "no\n", stdout: "yes" });
  });

  test("gives no output for a command that had the terminal", () => {
    // When - a silent command is shown
    const result = RUN({ ...node(""), isShown: true });

    // Then - its output is empty rather than missing
    expect(result).toEqual({ status: 0, stderr: "", stdout: "" });
  });

  test("names a command that isn't installed", () => {
    // When/Then - the message says which
    expect(() =>
      RUN({ args: [], command: "jj-kit-no-such-command", cwd: CWD })
    ).toThrow(
      new CreateError(
        "jj-kit-no-such-command isn't installed, or isn't on PATH"
      )
    );
  });

  test("says why a command that's there can't start", () => {
    // When/Then - a folder can't be run
    expect(() => RUN({ args: [], command: CWD, cwd: CWD })).toThrow(
      /didn't run \(spawnSync .* EACCES\)$/u
    );
  });
});

describe("runOrThrow", () => {
  test("gives the output with no space around it", () => {
    // When/Then - the last line break is gone
    expect(runOrThrow({ ...node("console.log('yes')"), run: RUN })).toBe("yes");
  });

  test.each([
    {
      description: "what it said on standard error",
      said: ":\nbad",
      script: "console.log('out'); console.error('bad'); process.exit(1)",
    },

    {
      description: "its output when that's all it said",
      said: ":\nout",
      script: "console.log('out'); process.exit(1)",
    },

    {
      description: "nothing more when it said nothing",
      said: "",
      script: "process.exit(1)",
    },
  ])("fails with $description", ({ said, script }) => {
    // When/Then - the command is named, then what it said
    expect(() => runOrThrow({ ...node(script), run: RUN })).toThrow(
      new CreateError(`${process.execPath} -e ${script} failed${said}`)
    );
  });
});
