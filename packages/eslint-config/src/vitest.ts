import vitestPlugin from "@vitest/eslint-plugin";

import type { ConfigWithExtends } from "./config.ts";

/**
 * Builds the Vitest config for test files: `@vitest/eslint-plugin`'s
 * `recommended`, plus the kit's own picks.
 *
 * @param files - the test files' globs.
 * @returns the config.
 */
export function vitestConfig(files: readonly string[]): ConfigWithExtends {
  return {
    extends: [vitestPlugin.configs.recommended],
    files: [...files],
    name: "jj-kit-eslint-config/vitest",
    rules: {
      // `$description` in every table test's name, and one in every row.
      "jj-kit/table-test-description": "error",

      // `// Given - …`, `// When - …` and `// Then - …` in every test.
      "jj-kit/test-phase-comments": "error",

      // `test`, never `it`, inside a `describe` or out of one.
      "vitest/consistent-test-it": [
        "error",
        { fn: "test", withinDescribe: "test" },
      ],

      // `vi.mock(import("./x.ts"), …)` types the factory's return against
      // the real module, which a string path can't; autofixable.
      "vitest/prefer-import-in-mock": "error",

      // Every test and hook inside a `describe`.
      "vitest/require-top-level-describe": "error",

      // Vitest's `expect(value, message)` takes a failure message second,
      // which the rule's Jest-shaped default of one argument rejects.
      "vitest/valid-expect": ["error", { maxArgs: 2 }],
    },
  };
}
