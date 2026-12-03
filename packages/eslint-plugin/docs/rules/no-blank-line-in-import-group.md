# jj-kit/no-blank-line-in-import-group

- One of [`jj-kit-eslint-plugin`](../../README.md#-rules)'s rules.
- Its config example imports `kitPlugin` and `defineConfig` as the README's
  [Setup](../../README.md#-setup) does, and `perfectionist` from
  eslint-plugin-perfectionist.

- **Reports a blank line between two imports of one `perfectionist/sort-imports`
  group**, unless a comment follows it, and deletes it.
  - A blank line there reads like a group boundary that isn't one, and a re-sort
    by `eslint --fix` can leave one behind.
  - A blank line above a comment, an ESLint directive included, passes, as
    `@stylistic/lines-around-comment` asks for one there.
  - It checks only the groups whose `newlinesInside` is `"ignore"`, so a comment
    can sit inside them: the global option, from the options or
    `settings.perfectionist`, or a group's own, in a group object or a custom
    group.
  - Every other group, on a number or perfectionist's default `0`, is left to
    `sort-imports`, which already checks it.
- **It groups imports exactly as `sort-imports` does**, by running it inside, so
  give both rules the same options; it takes `sort-imports`' own options schema.
  - `jj-kit-eslint-config`'s `sortImports` option gives both one object, and its
    `sortImportsRules` does the same for a later config object.
  - On different options the two disagree on where a group ends, and
    `eslint --fix` loops between them, deleting and re-adding the blank line
    between two of your groups.
  - `partitionByNewLine`, in the options or in `settings.perfectionist`, turns
    it off, since a blank line is then a boundary by design.
  - With `partitionByComment`, a comment starts a new partition, so a blank line
    under it is left alone.
  - A `require()` declaration counts as an import, as `sort-imports` counts it,
    a function body's included.
  - So does a side-effect import, which `sort-imports` groups but never moves; a
    blank line meant to set one apart needs a comment under it saying why.
  - It runs `sort-imports` a second time on each file, which costs some lint
    time.
  - The blank line between groups is left to `sort-imports`.
- **Fixable**: the fix deletes only the blank lines it reports, so
  `sort-imports`' order fix and its own settle in ESLint's next `--fix` pass.

```ts
const SORT_IMPORTS = { newlinesInside: "ignore", type: "alphabetical" };

export default defineConfig({
  extends: [perfectionist.configs["recommended-alphabetical"]],
  files: ["**/*.ts"],
  plugins: { "jj-kit": kitPlugin },
  rules: {
    "jj-kit/no-blank-line-in-import-group": ["error", SORT_IMPORTS],
    "perfectionist/sort-imports": ["error", SORT_IMPORTS],
  },
});
```

- ❌ Fails:

```ts
import { a } from "alpha";

import { b } from "bravo";
```

- ✅ Passes:

```ts
import { a } from "alpha";

// Why bravo.
import { b } from "bravo";
```
