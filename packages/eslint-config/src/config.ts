import type { defineConfig } from "eslint/config";

/**
 * One config object `defineConfig` takes, `extends` included, which
 * `eslint/config` doesn't export by name.
 *
 * - Each builder returns these, and `createConfig` flattens them once.
 */
export type KitConfig = Exclude<
  Parameters<typeof defineConfig>[number],
  readonly unknown[]
>;
