import { execFileSync } from "node:child_process";
import { describe, expect, test, vi } from "vitest";

import { checkNested } from "./nested.ts";

vi.mock(import("node:child_process"), async (importOriginal) => ({
  ...(await importOriginal()),
  execFileSync: vi.fn(),
}));

/**
 * Runs the combined check on a fabricated top file, whose git call is mocked.
 *
 * @returns the failure messages it gave.
 */
function messages(): string[] {
  return checkNested({
    combinedBudget: 100,
    cwd: "/repo",
    env: {},
    file: "/repo/AGENTS.md",
    hasTopFailed: false,
    label: "AGENTS.md",
    topSize: 1,
  }).failures.map(({ message }) => message);
}

describe("checkNested", () => {
  test.each([
    {
      description: "a thrown value that isn't an Error",
      reason: "git broke",
      thrown: "git broke",
    },
    {
      description: "an Error with no stderr",
      reason: "spawnSync git ENOBUFS",
      thrown: new Error("spawnSync git ENOBUFS"),
    },
    {
      description: "an Error whose stderr is blank",
      reason: "Command failed: git",
      thrown: Object.assign(new Error("Command failed: git"), {
        stderr: " \n",
      }),
    },
    {
      description: "an Error whose stderr isn't text",
      reason: "Command failed: git",
      thrown: Object.assign(new Error("Command failed: git"), {
        stderr: Buffer.from("fatal"),
      }),
    },
  ])("reports $description from git", ({ reason, thrown }) => {
    // Given - a git call that throws it
    vi.mocked(execFileSync).mockImplementationOnce(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the case under test
      throw thrown;
    });

    // When - it runs
    const result = messages();

    // Then - the failure carries the reason, with no summary
    expect(result).toStrictEqual([
      `--nested can't list the AGENTS.md files below AGENTS.md: ${reason}`,
    ]);
  });

  test("fails a nested path that isn't valid UTF-8", () => {
    // Given - a repo's top, then a listing whose one path didn't decode
    vi.mocked(execFileSync)
      .mockReturnValueOnce("\n")
      .mockReturnValueOnce("a�/AGENTS.md\0");

    // When - it runs
    const result = messages();

    // Then - it fails the path rather than skipping it as deleted
    expect(result).toStrictEqual([
      "a�/AGENTS.md can't be read: its path isn't valid UTF-8.",
    ]);
  });

  test("reports a listing that fails after the repo's top is found", () => {
    // Given - a top-level folder, then a listing that fails
    vi.mocked(execFileSync)
      .mockReturnValueOnce("\n")
      .mockImplementationOnce(() => {
        throw new Error("spawnSync git ETIMEDOUT");
      });

    // When - it runs
    const result = messages();

    // Then - the failure carries the listing's reason
    expect(result).toStrictEqual([
      "--nested can't list the AGENTS.md files below AGENTS.md: spawnSync" +
        " git ETIMEDOUT",
    ]);
  });
});
