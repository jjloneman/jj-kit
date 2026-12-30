import { describe, expect, test, vi } from "vitest";

/*
 * Stands in for a repo without eslint-plugin-perfectionist, the rule's
 * optional peer: every `require` through `createRequire` throws as Node does.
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

const { NO_BLANK_LINE_IN_IMPORT_GROUP } =
  await import("./no-blank-line-in-import-group.ts");

describe("no-blank-line-in-import-group without perfectionist", () => {
  test("reads its schema as no validation", () => {
    // Given - a repo where perfectionist can't be found

    // When - a tool reads the rule's schema, as one reads every rule's meta
    const { schema } = NO_BLANK_LINE_IN_IMPORT_GROUP.meta;

    // Then - it's `false`, so the plugin still loads
    expect(schema).toBe(false);
  });
});
