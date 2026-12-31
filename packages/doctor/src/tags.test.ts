import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { NEW_SHA, OLD_SHA } from "../test/fixture.ts";
import { PROCESS_TIMEOUT_MS } from "../test/timeouts.ts";
import { fetchTags, parseTags } from "./tags.ts";

/** The fake git's file mode, octal: written by its owner, run by all. */
const EXECUTABLE_MODE = 0o755;

/** A timeout short enough for a git that hangs, in milliseconds. */
const SHORT_TIMEOUT_MS = 300;

/**
 * The most a timed-out call may take, in milliseconds: 20 seconds, short of
 * the 30 the git that hangs sleeps, with room for a busy machine.
 */
const PATIENCE_MS = 20_000;

/** The folder that holds the fake git. */
let bin = "";

/**
 * Lists the tags with a fake `git` first on `PATH`.
 *
 * @returns What `fetchTags` returns.
 */
function fetchWith({
  script,
  timeoutMs = PROCESS_TIMEOUT_MS,
}: {
  /** The fake's shell script. */
  script: string;

  /** How long it may take, in milliseconds. */
  timeoutMs?: number;
}): ReturnType<typeof fetchTags> {
  const git = path.join(bin, "git");

  writeFileSync(git, `#!/bin/sh\n${script}\n`);
  chmodSync(git, EXECUTABLE_MODE);

  return fetchTags({
    env: {
      GIT_DIR: "/elsewhere",
      HOME: "/home/someone",
      PATH: `${bin}:/usr/bin:/bin`,
    },
    timeoutMs,
  });
}

describe("fetchTags", () => {
  beforeEach(() => {
    bin = mkdtempSync(path.join(tmpdir(), "jj-kit-doctor-git-"));
  });

  afterEach(() => {
    rmSync(bin, { force: true, recursive: true });
  });

  test("reads each release git lists", () => {
    // Given - a git that lists one tag

    // When - the tags are listed
    const result = fetchWith({
      script: String.raw`printf '${OLD_SHA}\trefs/tags/setup@0.1.0\n'`,
    });

    // Then - the release is known
    expect(result).toEqual({
      released: new Map([["setup", new Map([["0.1.0", OLD_SHA]])]]),
    });
  });

  test("runs git with its config, variables, logins and prompts off", () => {
    // Given - a git that fails with what it was run with

    // When - the tags are listed
    const result = fetchWith({
      script:
        'echo "$PWD $GIT_CONFIG_GLOBAL $GIT_CONFIG_NOSYSTEM' +
        " $GIT_TERMINAL_PROMPT $HOME [$GIT_DIR] [${GIT_ASKPASS-unset}]" +
        ' $*" >&2; exit 1',
    });

    // Then - no config, variable, login or prompt reaches it
    expect(result).toEqual({
      error:
        "git couldn't list jj-kit's tags (/ /dev/null 1 0 /dev/null [] [] " +
        "ls-remote --tags https://github.com/jjloneman/jj-kit)",
    });
  });

  test("gives up on a git that hangs", () => {
    // Given - a git whose child holds its output open
    const start = Date.now();

    // When - the list is read
    const result = fetchWith({
      script: "sleep 30",
      timeoutMs: SHORT_TIMEOUT_MS,
    });

    // Then - it's given up on, long before the child ends
    expect(result).toEqual({ error: "git didn't answer within 0.3 seconds" });
    expect(Date.now() - start).toBeLessThan(PATIENCE_MS);
  });

  test("says when git is missing", () => {
    // Given - an empty folder as the whole PATH

    // When - the tags are listed
    const result = fetchTags({ env: { PATH: bin } });

    // Then - the error names git
    expect(result).toEqual({
      error: expect.stringContaining("git didn't run") as string,
    });
  });

  test("says when no tag names a release", () => {
    // Given - a git that lists nothing

    // When - the tags are listed

    // Then - the error says so
    expect(fetchWith({ script: "exit 0" })).toEqual({
      error: "jj-kit's tags name no release",
    });
  });
});

describe("parseTags", () => {
  test("keeps exact releases, with an annotated tag's own commit", () => {
    // Given - an annotated tag, a scoped one, a prerelease and a plain tag
    const text = [
      `${OLD_SHA}\trefs/tags/setup@0.1.0`,
      `${NEW_SHA}\trefs/tags/setup@0.1.0^{}`,
      `${OLD_SHA}\trefs/tags/@jjloneman/jj-kit-tsconfig@0.1.0`,
      `${OLD_SHA}\trefs/tags/setup@0.2.0-beta.1`,
      `${OLD_SHA}\trefs/tags/v1.0.0`,
      "",
    ].join("\n");

    // When - they're read

    // Then - only the exact releases are kept
    expect(parseTags(text)).toEqual(
      new Map([
        ["@jjloneman/jj-kit-tsconfig", new Map([["0.1.0", OLD_SHA]])],
        ["setup", new Map([["0.1.0", NEW_SHA]])],
      ])
    );
  });
});
