import { describe, expect, test } from "vitest";

import * as HOOKS from "./index.ts";
import { runCommitMsg } from "./run-commit-msg.ts";
import { runPreCommit } from "./run-pre-commit.ts";
import { runPrePush } from "./run-pre-push.ts";

describe("jj-kit-git-hooks", () => {
  test("exports every command's function", () => {
    // Given - the package's entry point

    // When - its exports are read

    // Then - they're the three commands' functions
    expect({ ...HOOKS }).toEqual({ runCommitMsg, runPreCommit, runPrePush });
  });
});
