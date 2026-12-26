/*
 * jj-kit's Prettier config: the kit's own base, with `jj-kit-zsh-lint`'s files
 * read as zsh, as any repo with zsh on the kit builds it.
 *
 * - The base is imported from `jj-kit-prettier-config`'s source by relative
 *   path, as `.changeset/config.json` loads the changelog formatter, so
 *   formatting needs no build first.
 */

import type { BaseConfig } from "./packages/prettier-config/src/index.ts";

import { createZshConfig } from "./packages/prettier-config/src/zsh.ts";

const CONFIG: BaseConfig = createZshConfig({
  files: ["packages/zsh-lint/bin/*", "packages/zsh-lint/**/*.zsh"],
});

export default CONFIG;
