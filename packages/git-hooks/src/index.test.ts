import { describe, expect, test } from "vitest";

import * as HOOKS from "./index.ts";
import { runPreCommit } from "./run-pre-commit.ts";
import { runPrePush } from "./run-pre-push.ts";

describe("jj-kit-git-hooks", () => {
  test("exports both commands' functions", () => {
    // Given - the package's entry point

    // When - its exports are read

    // Then - they're the two commands' functions
    expect({ ...HOOKS }).toEqual({ runPreCommit, runPrePush });
  });
});
