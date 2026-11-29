import { describe, expect, test } from "vitest";

import { lintProject, source } from "./lint.ts";

/*
 * typescript-eslint keeps one project service per process, built with the
 * first lint's `allowDefaultProject`, so this case runs in its own file, which
 * Vitest gives its own module graph.
 */
describe("createConfig's allowDefaultProject", { timeout: 60_000 }, () => {
  test("lints a file no tsconfig.json includes when named", async () => {
    // Given - a `.ts` file outside the tsconfig's `src/`
    const files = { "loose.ts": source("export const ONE = 1;") };

    // When - it's linted with that file in `allowDefaultProject`
    const reports = await lintProject({
      files,
      options: { allowDefaultProject: ["loose.ts"] },
    });

    // Then - it's linted in a default project, with nothing to report
    expect(reports).toStrictEqual([]);
  });
});
