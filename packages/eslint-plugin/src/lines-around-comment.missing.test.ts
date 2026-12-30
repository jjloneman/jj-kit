import { describe, expect, test, vi } from "vitest";

/*
 * Stands in for a repo without @stylistic/eslint-plugin, the rule's optional
 * peer: every `require` through `createRequire` throws as Node does.
 */
vi.mock(import("node:module"), () => ({
  createRequire: () => {
    /**
     * Throws as Node does for a module that isn't installed.
     *
     * @param id - the module.
     */
    function missing(id: string): never {
      throw new Error(`Cannot find module '${id}'`);
    }

    return Object.assign(missing, {
      cache: {},
      extensions: {},
      main: undefined,
      resolve: missing,
    }) as unknown as NodeJS.Require;
  },
}));

const { LINES_AROUND_COMMENT } = await import("./lines-around-comment.ts");

describe("lines-around-comment without stylistic", () => {
  test("reads its schema as no validation", () => {
    // Given - a repo where stylistic can't be found

    // When - a tool reads the rule's schema, as one reads every rule's meta
    const { schema } = LINES_AROUND_COMMENT.meta;

    // Then - it's `false`, so the plugin still loads
    expect(schema).toBe(false);
  });
});
