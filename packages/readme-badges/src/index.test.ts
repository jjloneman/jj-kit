import { describe, expect, test } from "vitest";

import * as BADGES from "./index.ts";
import { runReadmeBadges } from "./run.ts";

describe("jj-kit-readme-badges", () => {
  test("exports the command's function", () => {
    // Given - the package's entry point

    // When - its exports are read

    // Then - it's the command's runner
    expect({ ...BADGES }).toEqual({ runReadmeBadges });
  });
});
