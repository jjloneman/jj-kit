/*
 * jj-kit's Prettier config: the kit's own base, as any repo on the kit
 * re-exports it.
 *
 * - The base is imported from `jj-kit-prettier-config`'s source by relative
 *   path, as `.changeset/config.json` loads the changelog formatter, so
 *   formatting needs no build first.
 */

export { default } from "./packages/prettier-config/src/index.ts";
