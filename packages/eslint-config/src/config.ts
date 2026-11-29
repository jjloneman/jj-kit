import type { defineConfig } from "eslint/config";

/**
 * One config object `defineConfig` takes, `extends` included: the shape
 * `@eslint/config-helpers` names `ConfigWithExtends`, which `eslint/config`
 * doesn't re-export.
 *
 * - Each builder returns these, and `createConfig` flattens them once.
 */
export type ConfigWithExtends = Exclude<
  Parameters<typeof defineConfig>[number],
  readonly unknown[]
>;
